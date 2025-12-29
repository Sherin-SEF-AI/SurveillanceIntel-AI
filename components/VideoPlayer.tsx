
import React, { useRef, useEffect, useState, useMemo } from 'react';
import { Play, Pause, Maximize, AlertTriangle, ZoomIn, ZoomOut, Sun, Contrast, Eye, Hand, MousePointer2, RotateCcw, Camera as CameraIcon, PenTool, Square, Circle, Eraser, Droplet, Activity, Aperture, Ruler, Component, Layers, BarChart3, ScanLine, Grid3X3, RotateCw, ArrowLeftRight, PaintBucket } from 'lucide-react';
import { Anomaly, TimelineEvent, ForensicFilters, DrawingTool, Annotation, CalibrationData, ColorChannel } from '../types';
import { Timeline } from './Timeline';

interface VideoPlayerProps {
  videoFile: File | null;
  currentTime: number;
  onTimeUpdate: (time: number) => void;
  anomalies: Anomaly[];
  events: TimelineEvent[];
}

const DEFAULT_FILTERS: ForensicFilters = {
  brightness: 100,
  contrast: 100,
  invert: 0,
  zoom: 1,
  panX: 0,
  panY: 0,
  rotation: 0,
  flipH: false,
  saturation: 100,
  sharpness: 0,
  blur: 0,
  gamma: 1.0,
  edgeDetect: false,
  channel: 'RGB',
  posterize: 0
};

const COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#ffffff'];

export const VideoPlayer: React.FC<VideoPlayerProps> = ({ 
  videoFile, 
  currentTime, 
  onTimeUpdate,
  anomalies,
  events
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const histogramRef = useRef<HTMLCanvasElement>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [showForensics, setShowForensics] = useState(false);
  const [showHistogram, setShowHistogram] = useState(false);
  const [showGrid, setShowGrid] = useState(false);
  const [filters, setFilters] = useState<ForensicFilters>(DEFAULT_FILTERS);
  
  // Interaction State
  const [activeTool, setActiveTool] = useState<DrawingTool>('select');
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  
  // Annotation & Measurement State
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [currentAnnotation, setCurrentAnnotation] = useState<Annotation | null>(null);
  const [activeColor, setActiveColor] = useState(COLORS[0]);
  const [lineWidth, setLineWidth] = useState(2);
  const [calibration, setCalibration] = useState<CalibrationData | null>(null);
  
  // Select/Move State
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);
  const [lastCanvasPos, setLastCanvasPos] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (videoFile) {
      const url = URL.createObjectURL(videoFile);
      setVideoUrl(url);
      setFilters(DEFAULT_FILTERS);
      setAnnotations([]);
      setCalibration(null);
      return () => URL.revokeObjectURL(url);
    }
  }, [videoFile]);

  useEffect(() => {
    if (videoRef.current && Math.abs(videoRef.current.currentTime - currentTime) > 0.5) {
      videoRef.current.currentTime = currentTime;
    }
  }, [currentTime]);

  // Animation Loop for Histogram & Annotations
  useEffect(() => {
    let animationFrameId: number;
    
    const renderLoop = () => {
      drawAnnotations();
      if (showHistogram && isPlaying) {
        updateHistogram();
      }
      animationFrameId = requestAnimationFrame(renderLoop);
    };
    
    renderLoop();
    return () => cancelAnimationFrame(animationFrameId);
  }, [annotations, currentAnnotation, filters, selectedAnnotationId, showHistogram, isPlaying]);

  // Update histogram when paused, sought, or filters change
  useEffect(() => {
    if (showHistogram) updateHistogram();
  }, [currentTime, showHistogram, videoFile, filters]);

  const togglePlay = () => {
    if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
      } else {
        videoRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const handleTimeUpdate = () => {
    if (videoRef.current) {
      onTimeUpdate(videoRef.current.currentTime);
    }
  };

  const handleLoadedMetadata = () => {
    if (videoRef.current) {
      setDuration(videoRef.current.duration);
      if (overlayRef.current) {
        overlayRef.current.width = videoRef.current.videoWidth;
        overlayRef.current.height = videoRef.current.videoHeight;
      }
    }
  };

  // --- Measurement Logic ---

  const calculateDistance = (p1: {x: number, y: number}, p2: {x: number, y: number}) => {
    return Math.sqrt(Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2));
  };

  const handleRulerComplete = (ann: Annotation) => {
    if (!ann.start || !ann.end) return;
    
    const pxDistance = calculateDistance(ann.start, ann.end);
    
    if (!calibration) {
      // First ruler sets calibration
      const realWorld = prompt("CALIBRATION REQUIRED\nEnter the real-world length of this line (e.g. 2.5):", "1.0");
      if (realWorld && !isNaN(parseFloat(realWorld))) {
        const unit = prompt("Enter unit (m, ft, cm):", "m") || "m";
        setCalibration({
          pixels: pxDistance,
          realWorld: parseFloat(realWorld),
          unit: unit,
          ratio: pxDistance / parseFloat(realWorld)
        });
        
        // Update the annotation to be the calibration reference
        const updatedAnn = {
          ...ann,
          isCalibration: true,
          measureValue: parseFloat(realWorld),
          measureUnit: unit
        };
        setAnnotations([...annotations, updatedAnn]);
      }
    } else {
      // Subsequent rulers use calibration
      const realDist = pxDistance / calibration.ratio;
      const updatedAnn = {
        ...ann,
        measureValue: parseFloat(realDist.toFixed(2)),
        measureUnit: calibration.unit
      };
      setAnnotations([...annotations, updatedAnn]);
    }
    setCurrentAnnotation(null);
  };

  // --- Interaction Logic ---

  const getCanvasCoordinates = (e: React.MouseEvent) => {
    if (!videoRef.current || !containerRef.current) return { x: 0, y: 0 };
    const videoRect = videoRef.current.getBoundingClientRect();
    const relativeX = e.clientX - videoRect.left;
    const relativeY = e.clientY - videoRect.top;
    
    // Adjust for Zoom/Pan to get true video coordinates
    const zoom = filters.zoom;
    const panX = filters.panX;
    const panY = filters.panY;
    
    // Current display size
    const displayWidth = videoRect.width;
    const displayHeight = videoRect.height;

    // Scale factors
    const scaleX = videoRef.current.videoWidth / displayWidth;
    const scaleY = videoRef.current.videoHeight / displayHeight;

    // IMPORTANT: Annotations are drawn on the original video size canvas
    // But the click is on the zoomed/panned element.
    // We need to map click -> transformed element -> original pixels
    
    // (RelativeClick - Pan) / Zoom * OriginalScale
    // Note: This logic assumes annotations stick to the video "surface" (pan/zoom with it)
    // The current drawing implementation renders to a canvas that is overlaid 
    // and transformed via CSS matching the video. So we just need coords relative to the element 0,0 unzoomed.
    
    // Actually, simpler: The overlay canvas has the same CSS transform as the video.
    // So the click event on the *container* gives us coords relative to the visual viewport.
    // We need coords relative to the un-transformed element top-left.
    
    // Since we are applying CSS transforms to the WRAPPER of video+canvas,
    // getting coordinates is tricky without `inverseDOMMatrix` or simpler approximation.
    // For this demo, let's approximate: 
    // transform-origin is center. 
    
    // Simplified approach: Calculate offset relative to the zoomed rect
    // Since video and canvas share the same transform parent, we treat coordinates 
    // as 0..W, 0..H on the source video.
    
    // The previous implementation was simple:
    // return { x: relativeX * scaleX, y: relativeY * scaleY };
    // This works perfectly if the click target is the `video` element itself and it fills the rect.
    // But with Zoom, the element size changes visually.
    
    // Let's rely on standard scaling:
    // With CSS scale, clientWidth/Height of the element don't change, only visual.
    // getBoundingClientRect returns visual size.
    
    return { x: relativeX * scaleX, y: relativeY * scaleY };
  };

  const isPointInAnnotation = (p: {x: number, y: number}, ann: Annotation): boolean => {
    const threshold = 15;
    if (ann.type === 'pen') {
       const xs = ann.points.map(pt => pt.x);
       const ys = ann.points.map(pt => pt.y);
       return p.x >= Math.min(...xs) - threshold && p.x <= Math.max(...xs) + threshold &&
              p.y >= Math.min(...ys) - threshold && p.y <= Math.max(...ys) + threshold;
    }
    if (ann.start && ann.end) {
      const minX = Math.min(ann.start.x, ann.end.x) - threshold;
      const maxX = Math.max(ann.start.x, ann.end.x) + threshold;
      const minY = Math.min(ann.start.y, ann.end.y) - threshold;
      const maxY = Math.max(ann.start.y, ann.end.y) + threshold;
      return p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY;
    }
    return false;
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (activeTool === 'pan') {
      if (filters.zoom > 1) {
        setIsDragging(true);
        setDragStart({ x: e.clientX - filters.panX, y: e.clientY - filters.panY });
      }
      return;
    }

    const coords = getCanvasCoordinates(e);

    if (activeTool === 'select') {
      for (let i = annotations.length - 1; i >= 0; i--) {
        if (isPointInAnnotation(coords, annotations[i])) {
          setSelectedAnnotationId(annotations[i].id);
          setIsDragging(true);
          setLastCanvasPos(coords);
          return;
        }
      }
      setSelectedAnnotationId(null);
      return;
    }

    // Start Drawing
    const newId = Date.now().toString();
    const newAnn: Annotation = {
      id: newId,
      type: activeTool,
      color: activeColor,
      lineWidth: activeTool === 'ruler' ? 2 : lineWidth,
      points: activeTool === 'pen' ? [coords] : [],
      start: coords,
      end: coords
    };
    setCurrentAnnotation(newAnn);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (activeTool === 'pan') {
      if (isDragging && filters.zoom > 1) {
        setFilters(prev => ({
          ...prev,
          panX: e.clientX - dragStart.x,
          panY: e.clientY - dragStart.y
        }));
      }
      return;
    }

    const coords = getCanvasCoordinates(e);

    if (activeTool === 'select' && isDragging && selectedAnnotationId) {
      const dx = coords.x - lastCanvasPos.x;
      const dy = coords.y - lastCanvasPos.y;
      setAnnotations(prev => prev.map(ann => {
        if (ann.id !== selectedAnnotationId) return ann;
        const newAnn = { ...ann };
        if (newAnn.type === 'pen') {
          newAnn.points = newAnn.points.map(p => ({ x: p.x + dx, y: p.y + dy }));
        } else {
          if (newAnn.start) newAnn.start = { x: newAnn.start.x + dx, y: newAnn.start.y + dy };
          if (newAnn.end) newAnn.end = { x: newAnn.end.x + dx, y: newAnn.end.y + dy };
        }
        return newAnn;
      }));
      setLastCanvasPos(coords);
      return;
    }

    if (currentAnnotation) {
      if (currentAnnotation.type === 'pen') {
        setCurrentAnnotation(prev => ({ ...prev!, points: [...prev!.points, coords] }));
      } else {
        setCurrentAnnotation(prev => ({ ...prev!, end: coords }));
      }
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    if (currentAnnotation) {
      if (currentAnnotation.type === 'ruler') {
        handleRulerComplete(currentAnnotation);
      } else {
        setAnnotations([...annotations, currentAnnotation]);
        setCurrentAnnotation(null);
        setSelectedAnnotationId(currentAnnotation.id);
        if (activeTool !== 'pen') setActiveTool('select');
      }
    }
  };

  // --- Rendering & Processing ---

  const drawAnnotations = () => {
    const canvas = overlayRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const drawItem = (ann: Annotation) => {
      ctx.beginPath();
      ctx.strokeStyle = ann.color;
      ctx.lineWidth = ann.lineWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      
      // Shadow for visibility
      ctx.shadowColor = ann.id === selectedAnnotationId ? 'white' : 'black';
      ctx.shadowBlur = ann.id === selectedAnnotationId ? 15 : 2;

      if (ann.type === 'pen') {
        if (ann.points.length > 0) {
          ctx.moveTo(ann.points[0].x, ann.points[0].y);
          ann.points.forEach(p => ctx.lineTo(p.x, p.y));
        }
      } else if (ann.type === 'rect' && ann.start && ann.end) {
        ctx.rect(ann.start.x, ann.start.y, ann.end.x - ann.start.x, ann.end.y - ann.start.y);
      } else if (ann.type === 'circle' && ann.start && ann.end) {
        const radius = Math.sqrt(Math.pow(ann.end.x - ann.start.x, 2) + Math.pow(ann.end.y - ann.start.y, 2));
        ctx.arc(ann.start.x, ann.start.y, radius, 0, 2 * Math.PI);
      } else if (ann.type === 'ruler' && ann.start && ann.end) {
        // Draw Line
        ctx.moveTo(ann.start.x, ann.start.y);
        ctx.lineTo(ann.end.x, ann.end.y);
        
        // Draw Endcaps
        const angle = Math.atan2(ann.end.y - ann.start.y, ann.end.x - ann.start.x);
        const capLen = 10;
        ctx.moveTo(ann.start.x - capLen * Math.sin(angle), ann.start.y + capLen * Math.cos(angle));
        ctx.lineTo(ann.start.x + capLen * Math.sin(angle), ann.start.y - capLen * Math.cos(angle));
        ctx.moveTo(ann.end.x - capLen * Math.sin(angle), ann.end.y + capLen * Math.cos(angle));
        ctx.lineTo(ann.end.x + capLen * Math.sin(angle), ann.end.y - capLen * Math.cos(angle));
      }
      ctx.stroke();

      // Draw Labels for Ruler
      if (ann.type === 'ruler' && ann.start && ann.end && ann.measureValue) {
        ctx.shadowBlur = 0;
        const midX = (ann.start.x + ann.end.x) / 2;
        const midY = (ann.start.y + ann.end.y) / 2;
        
        ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
        ctx.fillRect(midX - 30, midY - 12, 60, 24);
        
        ctx.fillStyle = ann.isCalibration ? '#eab308' : 'white';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${ann.measureValue} ${ann.measureUnit}`, midX, midY);
      }
      
      ctx.shadowBlur = 0;
    };

    annotations.forEach(drawItem);
    if (currentAnnotation) drawItem(currentAnnotation);
  };

  const updateHistogram = () => {
    if (!videoRef.current || !histogramRef.current) return;
    const canvas = histogramRef.current;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    // Draw small video frame (raw)
    ctx.drawImage(videoRef.current, 0, 0, 100, 60);
    const frame = ctx.getImageData(0, 0, 100, 60);
    const data = frame.data;
    
    const luma = new Array(256).fill(0);
    let maxCount = 0;

    const brightnessMult = filters.brightness / 100;
    const contrastMult = filters.contrast / 100;
    const invertVal = filters.invert / 100; 
    const gammaInv = 1 / filters.gamma;
    const posterizeLevel = filters.posterize;

    for (let i = 0; i < data.length; i += 4) {
      let r = data[i] / 255;
      let g = data[i + 1] / 255;
      let b = data[i + 2] / 255;

      // 1. Channel Isolation
      if (filters.channel === 'RED') { g = 0; b = 0; }
      else if (filters.channel === 'GREEN') { r = 0; b = 0; }
      else if (filters.channel === 'BLUE') { r = 0; g = 0; }
      else if (filters.channel === 'LUMA') {
        const val = 0.299 * r + 0.587 * g + 0.114 * b;
        r = val; g = val; b = val;
      }
      
      // 2. Gamma
      if (filters.gamma !== 1) {
        r = Math.pow(r, gammaInv);
        g = Math.pow(g, gammaInv);
        b = Math.pow(b, gammaInv);
      }

      // 3. Posterize
      if (posterizeLevel > 0) {
        r = Math.floor(r * posterizeLevel) / posterizeLevel;
        g = Math.floor(g * posterizeLevel) / posterizeLevel;
        b = Math.floor(b * posterizeLevel) / posterizeLevel;
      }

      // 4. Contrast
      if (filters.contrast !== 100) {
        r = (r - 0.5) * contrastMult + 0.5;
        g = (g - 0.5) * contrastMult + 0.5;
        b = (b - 0.5) * contrastMult + 0.5;
      }

      // 5. Brightness
      if (filters.brightness !== 100) {
        r *= brightnessMult;
        g *= brightnessMult;
        b *= brightnessMult;
      }

      // 6. Invert
      if (filters.invert > 0) {
        if (invertVal > 0.5) {
            r = 1 - r;
            g = 1 - g;
            b = 1 - b;
        }
      }
      
      // Clamp
      r = Math.max(0, Math.min(1, r));
      g = Math.max(0, Math.min(1, g));
      b = Math.max(0, Math.min(1, b));

      // Calculate Luma
      const y = Math.round(0.299 * r * 255 + 0.587 * g * 255 + 0.114 * b * 255);
      luma[Math.max(0, Math.min(255, y))]++;
    }

    // Find max
    for(let i=0; i<256; i++) {
        if(luma[i] > maxCount) maxCount = luma[i];
    }

    // Draw Graph
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    ctx.beginPath();
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 1.5;
    ctx.fillStyle = 'rgba(59, 130, 246, 0.2)';

    const width = canvas.width;
    const height = canvas.height;
    
    ctx.moveTo(0, height);
    for (let i = 0; i < 256; i++) {
      const pct = maxCount > 0 ? luma[i] / maxCount : 0;
      const x = (i / 255) * width;
      const y = height - (pct * height);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };

  // --- SVG Filter Generation ---
  
  const generateForensicSVG = useMemo(() => {
    return (
      <svg className="hidden">
        <defs>
          <filter id="forensicEngine">
            {/* Component Transfer (Gamma, Posterize) */}
            <feComponentTransfer>
              <feFuncR type="gamma" amplitude="1" exponent={1/filters.gamma} />
              <feFuncG type="gamma" amplitude="1" exponent={1/filters.gamma} />
              <feFuncB type="gamma" amplitude="1" exponent={1/filters.gamma} />
              {filters.posterize > 0 && (
                 <>
                   <feFuncR type="discrete" tableValues={Array.from({length: filters.posterize}, (_, i) => i/filters.posterize).join(' ')} />
                   <feFuncG type="discrete" tableValues={Array.from({length: filters.posterize}, (_, i) => i/filters.posterize).join(' ')} />
                   <feFuncB type="discrete" tableValues={Array.from({length: filters.posterize}, (_, i) => i/filters.posterize).join(' ')} />
                 </>
              )}
            </feComponentTransfer>

            {/* Channel Isolation */}
            {filters.channel !== 'RGB' && (
              <feColorMatrix type="matrix" values={
                filters.channel === 'RED'   ? "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" :
                filters.channel === 'GREEN' ? "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" :
                filters.channel === 'BLUE'  ? "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" :
                "0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0 0 0 1 0" // Luma
              } />
            )}

            {/* Convolution */}
            {filters.edgeDetect ? (
              <feConvolveMatrix order="3" kernelMatrix="-1 -1 -1 -1 8 -1 -1 -1 -1" preserveAlpha="true" />
            ) : filters.sharpness > 0 ? (
               <feConvolveMatrix order="3" kernelMatrix={`0 -${filters.sharpness} 0 -${filters.sharpness} ${1 + 4 * filters.sharpness} -${filters.sharpness} 0 -${filters.sharpness} 0`} preserveAlpha="true" />
            ) : null}

            {/* Smoothing */}
            {filters.blur > 0 && <feGaussianBlur stdDeviation={filters.blur} />}
          </filter>
        </defs>
      </svg>
    );
  }, [filters]);

  const resetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setCalibration(null);
  };

  const takeSnapshot = () => {
    if (!videoRef.current) return;
    
    // Determine Canvas Size based on Rotation (Swap W/H for 90/270)
    const isPortrait = filters.rotation % 180 !== 0;
    const canvas = document.createElement('canvas');
    canvas.width = isPortrait ? videoRef.current.videoHeight : videoRef.current.videoWidth;
    canvas.height = isPortrait ? videoRef.current.videoWidth : videoRef.current.videoHeight;
    
    const ctx = canvas.getContext('2d');
    
    if (ctx) {
      // 1. Apply Filter String
      const filterString = `
        brightness(${filters.brightness}%) 
        contrast(${filters.contrast}%) 
        saturate(${filters.saturation}%)
        invert(${filters.invert}%)
        blur(${filters.blur}px)
        url(#forensicEngine)
      `;
      ctx.filter = filterString.trim();

      // 2. Apply Geometry Transforms
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((filters.rotation * Math.PI) / 180);
      ctx.scale(filters.flipH ? -1 : 1, 1);
      
      // Draw Video centered relative to the transformed origin
      // Note: We always draw video using its original dimensions, centered on origin
      // because we already rotated the context to match the desired output orientation.
      ctx.drawImage(
        videoRef.current, 
        -videoRef.current.videoWidth / 2, 
        -videoRef.current.videoHeight / 2
      );

      // Restore for overlays
      ctx.setTransform(1, 0, 0, 1, 0, 0); // Reset transform
      ctx.filter = 'none';

      // 3. Draw Annotations (which are stored in original video coordinate space)
      // To draw them correctly on a rotated canvas, we need to apply the same transform
      if (overlayRef.current) {
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((filters.rotation * Math.PI) / 180);
        ctx.scale(filters.flipH ? -1 : 1, 1);
        ctx.drawImage(
           overlayRef.current, 
           -overlayRef.current.width / 2, 
           -overlayRef.current.height / 2
        );
      }

      // Metadata Watermark (drawn on final un-rotated bottom)
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.font = '24px monospace';
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fillRect(0, canvas.height - 50, canvas.width, 50);
      ctx.fillStyle = 'black';
      const meta = `FRAME: ${currentTime.toFixed(3)}s | ROT:${filters.rotation}° | ${filters.channel} | ${calibration ? 'CALIBRATED' : 'RAW'}`;
      ctx.fillText(meta, 20, canvas.height - 18);

      const link = document.createElement('a');
      link.download = `forensic_export_${Math.floor(currentTime)}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    }
  };

  const formatTime = (time: number) => {
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  const activeAnomalies = anomalies.filter(a => Math.abs(a.timestamp - currentTime) < 5);

  return (
    <div className="relative group bg-black rounded-lg overflow-hidden border border-border shadow-2xl h-full flex flex-col">
      {generateForensicSVG}

      {/* Main Video Area */}
      <div 
        ref={containerRef}
        className="flex-1 relative bg-black flex items-center justify-center overflow-hidden bg-[url('https://assets.codepen.io/123/transparent-grid.png')] bg-repeat"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        {videoUrl ? (
          <div 
             className="relative shadow-2xl transition-transform duration-200"
             style={{
               transform: `scale(${filters.zoom}) translate(${filters.panX / filters.zoom}px, ${filters.panY / filters.zoom}px) rotate(${filters.rotation}deg) scaleX(${filters.flipH ? -1 : 1})`,
               transformOrigin: 'center center',
               cursor: activeTool === 'pan' ? (isDragging ? 'grabbing' : 'grab') : 'crosshair'
             }}
          >
            <div className="relative">
                <video
                  ref={videoRef}
                  src={videoUrl}
                  className="max-w-none max-h-none block"
                  style={{
                    filter: `
                      brightness(${filters.brightness}%) 
                      contrast(${filters.contrast}%) 
                      saturate(${filters.saturation}%)
                      invert(${filters.invert}%)
                      url(#forensicEngine)
                    `
                  }}
                  onTimeUpdate={handleTimeUpdate}
                  onLoadedMetadata={handleLoadedMetadata}
                />
                <canvas ref={overlayRef} className="absolute top-0 left-0 w-full h-full pointer-events-none" />
                
                {/* Grid Overlay */}
                {showGrid && (
                  <div className="absolute inset-0 pointer-events-none opacity-40 border border-primary/50" 
                       style={{ 
                         backgroundImage: `linear-gradient(to right, rgba(59, 130, 246, 0.5) 1px, transparent 1px), linear-gradient(to bottom, rgba(59, 130, 246, 0.5) 1px, transparent 1px)`,
                         backgroundSize: '10% 10%'
                       }} 
                  />
                )}
            </div>
          </div>
        ) : (
          <div className="text-center text-muted">
            <Maximize className="w-12 h-12 mx-auto mb-4 opacity-50" />
            <p>No video selected</p>
          </div>
        )}

        {/* HUD Elements */}
        {showHistogram && (
          <div className="absolute top-4 right-4 z-40 bg-black/80 border border-white/20 p-2 rounded backdrop-blur">
            <canvas ref={histogramRef} width={200} height={100} className="w-[200px] h-[100px]" />
            <div className="text-[10px] text-center text-muted mt-1 font-mono">LUMA HISTOGRAM</div>
          </div>
        )}
        
        {activeAnomalies.length > 0 && (
          <div className="absolute top-4 right-4 mt-28 animate-pulse z-40 pointer-events-none">
            {activeAnomalies.map(anomaly => (
              <div key={anomaly.id} className="bg-alert/90 text-white px-4 py-2 rounded shadow-lg flex items-center mb-2 border border-alert/50">
                <AlertTriangle className="w-5 h-5 mr-2" />
                <span className="font-mono text-sm font-bold uppercase">{anomaly.title}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Forensic Lab Panel */}
      {showForensics && (
        <div className="absolute top-4 left-4 z-50 bg-surface/95 backdrop-blur-md border border-border p-4 rounded-lg shadow-2xl w-80 text-xs flex flex-col max-h-[85%] overflow-y-auto custom-scrollbar">
          <div className="flex justify-between items-center mb-4 border-b border-border pb-2 sticky top-0 bg-surface/95 z-10 pt-1">
            <h3 className="font-bold text-primary flex items-center"><Eye className="w-3 h-3 mr-2" />FORENSIC LAB</h3>
            <div className="flex gap-2">
               <button onClick={() => setShowGrid(!showGrid)} className={`text-muted hover:text-white ${showGrid ? 'text-primary' : ''}`} title="Grid"><Grid3X3 className="w-3 h-3"/></button>
               <button onClick={() => setShowHistogram(!showHistogram)} className={`text-muted hover:text-white ${showHistogram ? 'text-primary' : ''}`} title="Histogram"><BarChart3 className="w-3 h-3"/></button>
               <button onClick={resetFilters} className="text-muted hover:text-white" title="Reset All"><RotateCcw className="w-3 h-3"/></button>
            </div>
          </div>

          <div className="space-y-6">
            {/* Tools */}
            <div className="space-y-2">
              <h4 className="font-mono text-[10px] text-muted uppercase tracking-wider">Analysis Tools</h4>
              <div className="grid grid-cols-6 gap-1 bg-black/40 p-1 rounded border border-white/10">
                {[
                   { id: 'select', icon: MousePointer2, label: 'Select' },
                   { id: 'pan', icon: Hand, label: 'Pan' },
                   { id: 'ruler', icon: Ruler, label: 'Measure' },
                   { id: 'pen', icon: PenTool, label: 'Draw' },
                   { id: 'rect', icon: Square, label: 'Box' },
                   { id: 'circle', icon: Circle, label: 'Circle' }
                ].map(tool => (
                  <button key={tool.id} onClick={() => setActiveTool(tool.id as DrawingTool)}
                    className={`p-2 rounded flex justify-center items-center ${activeTool === tool.id ? 'bg-primary text-white' : 'text-muted hover:bg-white/10'}`} title={tool.label}>
                    <tool.icon className="w-4 h-4" />
                  </button>
                ))}
              </div>
              {/* Properties */}
              {activeTool !== 'pan' && activeTool !== 'select' && (
                <div className="flex justify-between items-center mt-2 p-2 bg-white/5 rounded">
                   <div className="flex gap-1">{COLORS.map(c => <button key={c} onClick={() => setActiveColor(c)} className={`w-4 h-4 rounded-full ${activeColor===c ? 'ring-2 ring-white' : ''}`} style={{backgroundColor:c}}/>)}</div>
                   <input type="range" min="1" max="10" value={lineWidth} onChange={(e) => setLineWidth(parseInt(e.target.value))} className="w-16 h-1 bg-black rounded appearance-none cursor-pointer accent-primary"/>
                </div>
              )}
            </div>

            {/* Geometry */}
            <div className="space-y-3 pt-2 border-t border-white/5">
              <h4 className="font-mono text-[10px] text-muted uppercase tracking-wider">Geometry</h4>
              <div className="flex gap-2 mb-2">
                <button 
                  onClick={() => setFilters(f => ({...f, rotation: (f.rotation + 90) % 360}))}
                  className="flex-1 flex items-center justify-center py-1.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded" title="Rotate 90°">
                  <RotateCw className="w-3 h-3 mr-2" /> Rotate
                </button>
                <button 
                  onClick={() => setFilters(f => ({...f, flipH: !f.flipH}))}
                  className={`flex-1 flex items-center justify-center py-1.5 border border-white/10 rounded ${filters.flipH ? 'bg-primary/20 text-primary border-primary/50' : 'bg-white/5 hover:bg-white/10'}`} title="Flip Horizontal">
                  <ArrowLeftRight className="w-3 h-3 mr-2" /> Flip
                </button>
              </div>
              <div className="flex items-center justify-between text-muted"><span>Zoom {filters.zoom.toFixed(1)}x</span><ZoomIn className="w-3 h-3"/></div>
              <input type="range" min="1" max="5" step="0.1" value={filters.zoom} onChange={(e) => setFilters({...filters, zoom: parseFloat(e.target.value)})} className="w-full h-1 bg-black rounded accent-primary"/>
            </div>

            {/* Signal Processing */}
            <div className="space-y-3 pt-2 border-t border-white/5">
              <h4 className="font-mono text-[10px] text-muted uppercase tracking-wider">Signal Processing</h4>
              
              <div className="space-y-4">
                {/* Gamma */}
                <div className="space-y-1">
                   <div className="flex justify-between text-muted"><span className="flex items-center"><ScanLine className="w-3 h-3 mr-1"/> Gamma</span><span>{filters.gamma.toFixed(2)}</span></div>
                   <input type="range" min="0.1" max="3.0" step="0.1" value={filters.gamma} onChange={(e) => setFilters({...filters, gamma: parseFloat(e.target.value)})} className="w-full h-1 bg-black rounded accent-primary"/>
                </div>

                {/* Posterize */}
                <div className="space-y-1">
                   <div className="flex justify-between text-muted"><span className="flex items-center"><PaintBucket className="w-3 h-3 mr-1"/> Posterize</span><span>{filters.posterize === 0 ? 'Off' : filters.posterize}</span></div>
                   <input type="range" min="0" max="20" step="1" value={filters.posterize} onChange={(e) => setFilters({...filters, posterize: parseInt(e.target.value)})} className="w-full h-1 bg-black rounded accent-primary"/>
                </div>

                {/* Channels */}
                <div className="grid grid-cols-5 gap-1">
                  {['RGB', 'RED', 'GREEN', 'BLUE', 'LUMA'].map(ch => (
                    <button key={ch} onClick={() => setFilters({...filters, channel: ch as ColorChannel})}
                      className={`text-[9px] py-1 border rounded ${filters.channel === ch ? 'bg-white text-black font-bold' : 'border-white/20 text-muted'}`}>
                      {ch}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {/* Edge Detect Toggle */}
                  <button onClick={() => setFilters({...filters, edgeDetect: !filters.edgeDetect})}
                    className={`flex items-center justify-center py-1.5 text-xs border rounded transition-colors ${filters.edgeDetect ? 'bg-primary border-primary text-white shadow-lg' : 'border-white/20 text-muted hover:bg-white/5'}`}>
                    <Component className="w-3 h-3 mr-1" /> Edges
                  </button>
                  {/* Invert Toggle */}
                  <button onClick={() => setFilters({...filters, invert: filters.invert === 0 ? 100 : 0})}
                    className={`flex items-center justify-center py-1.5 text-xs border rounded transition-colors ${filters.invert > 0 ? 'bg-white text-black border-white' : 'border-white/20 text-muted hover:bg-white/5'}`}>
                    <Contrast className="w-3 h-3 mr-1" /> Invert
                  </button>
                </div>

                {/* Standard Sliders Grid */}
                <div className="grid grid-cols-2 gap-3 mt-2">
                   <div>
                     <label className="text-[9px] text-muted">Brightness</label>
                     <input type="range" min="0" max="200" value={filters.brightness} onChange={(e) => setFilters({...filters, brightness: parseInt(e.target.value)})} className="w-full h-1 bg-black rounded accent-primary"/>
                   </div>
                   <div>
                     <label className="text-[9px] text-muted">Contrast</label>
                     <input type="range" min="0" max="200" value={filters.contrast} onChange={(e) => setFilters({...filters, contrast: parseInt(e.target.value)})} className="w-full h-1 bg-black rounded accent-primary"/>
                   </div>
                   <div>
                     <label className="text-[9px] text-muted">Sharpness</label>
                     <input type="range" min="0" max="5" step="0.5" value={filters.sharpness} onChange={(e) => setFilters({...filters, sharpness: parseFloat(e.target.value)})} className="w-full h-1 bg-black rounded accent-primary"/>
                   </div>
                   <div>
                     <label className="text-[9px] text-muted">Smoothing</label>
                     <input type="range" min="0" max="5" step="0.5" value={filters.blur} onChange={(e) => setFilters({...filters, blur: parseFloat(e.target.value)})} className="w-full h-1 bg-black rounded accent-primary"/>
                   </div>
                </div>
              </div>
            </div>

            <button onClick={takeSnapshot} className="w-full mt-4 bg-primary hover:bg-primary/90 text-white py-2 rounded flex items-center justify-center transition-colors shadow-lg font-bold">
              <CameraIcon className="w-4 h-4 mr-2" /> EXPORT FRAME
            </button>
          </div>
        </div>
      )}

      {/* Main Controls */}
      <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black via-black/90 to-transparent pt-12 pb-4 px-6 z-50 transition-opacity opacity-0 group-hover:opacity-100">
        <Timeline duration={duration} currentTime={currentTime} events={events} anomalies={anomalies} onSeek={(t) => { if (videoRef.current) { videoRef.current.currentTime = t; onTimeUpdate(t); } }} className="mb-4 shadow-lg" />
        <div className="flex items-center justify-between text-white">
          <div className="flex items-center space-x-4">
            <button onClick={togglePlay} className="hover:text-primary transition-colors p-2 rounded-full hover:bg-white/10">
              {isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6" />}
            </button>
            <div className="flex items-center space-x-2 text-sm font-mono bg-black/40 px-3 py-1 rounded border border-white/10">
              <span className="text-white">{formatTime(currentTime)}</span>
              <span className="text-white/40">/</span>
              <span className="text-white/70">{formatTime(duration)}</span>
            </div>
          </div>
          <div className="flex items-center space-x-3">
             <button onClick={() => setShowForensics(!showForensics)} className={`flex items-center space-x-2 text-xs font-bold px-3 py-1.5 rounded transition-all ${showForensics ? 'bg-primary text-white shadow-[0_0_10px_rgba(59,130,246,0.5)]' : 'bg-white/10 text-muted hover:bg-white/20'}`}>
               <Eye className="w-4 h-4 mr-1" /><span>FORENSICS</span>
             </button>
             <span className="text-xs font-mono text-primary/80 bg-primary/10 border border-primary/20 px-2 py-1 rounded animate-pulse">LIVE ANALYSIS</span>
          </div>
        </div>
      </div>
    </div>
  );
};
