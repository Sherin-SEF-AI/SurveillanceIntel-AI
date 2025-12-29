import React, { useState, useRef } from 'react';
import { TimelineEvent, Anomaly } from '../types';

interface TimelineProps {
  duration: number;
  currentTime: number;
  events: TimelineEvent[];
  anomalies: Anomaly[];
  onSeek: (time: number) => void;
  className?: string;
}

export const Timeline: React.FC<TimelineProps> = ({ 
  duration, 
  currentTime, 
  events, 
  anomalies, 
  onSeek,
  className = ""
}) => {
  const safeDuration = duration > 0 ? duration : 1;
  const [hoverState, setHoverState] = useState<{ time: number; left: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const percentage = Math.max(0, Math.min(1, x / rect.width));
    onSeek(percentage * safeDuration);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const percentage = Math.max(0, Math.min(1, x / rect.width));
    setHoverState({
      time: percentage * safeDuration,
      left: percentage * 100
    });
  };

  const handleMouseLeave = () => {
    setHoverState(null);
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  // Generate ticks (every 10%)
  const ticks = Array.from({ length: 11 }).map((_, i) => {
    const percent = i * 10;
    const time = (percent / 100) * safeDuration;
    const isMajor = i % 2 === 0; // Label every 20%
    return { percent, time, isMajor };
  });

  const getEventColor = (type: string) => {
    switch (type) {
      case 'PERSON': return 'bg-success border-success/50';
      case 'VEHICLE': return 'bg-primary border-primary/50';
      case 'ANOMALY': return 'bg-alert border-alert/50';
      case 'INTERACTION': return 'bg-warning border-warning/50';
      default: return 'bg-white border-white/50';
    }
  };

  return (
    <div 
      ref={containerRef}
      className={`h-16 relative cursor-pointer select-none group/timeline ${className}`}
      onClick={handleClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      {/* Visual Track (Clipped for rounded corners) */}
      <div className="absolute inset-0 rounded-lg overflow-hidden bg-surface/90 backdrop-blur-md border border-white/10">
         {/* Time Grid / Rulers */}
         <div className="absolute inset-0 pointer-events-none">
            {ticks.map((tick, i) => (
              <React.Fragment key={i}>
                <div 
                  className={`absolute bottom-0 w-px bg-white/30 ${tick.isMajor ? 'h-3' : 'h-1.5'}`} 
                  style={{ left: `${tick.percent}%` }} 
                />
                {tick.isMajor && (
                  <div 
                    className="absolute bottom-4 text-[10px] font-mono text-white/50"
                    style={
                      tick.percent === 0 ? { left: '4px' } :
                      tick.percent === 100 ? { right: '4px' } :
                      { left: `${tick.percent}%`, transform: 'translateX(-50%)' }
                    }
                  >
                    {formatTime(tick.time)}
                  </div>
                )}
              </React.Fragment>
            ))}
         </div>

         {/* Anomalies (Visual Layer) */}
         {anomalies.map((ano) => {
            let colorClass = 'bg-primary';
            if (ano.severity === 'CRITICAL') colorClass = 'bg-alert';
            else if (ano.severity === 'HIGH') colorClass = 'bg-warning';
            else if (ano.severity === 'MODERATE') colorClass = 'bg-yellow-500';

            return (
              <div
                key={ano.id}
                className={`absolute top-0 bottom-0 w-0.5 opacity-60 ${colorClass}`}
                style={{ left: `${(ano.timestamp / safeDuration) * 100}%` }}
              />
            );
         })}

         {/* Progress Fill */}
         <div 
           className="absolute inset-y-0 left-0 bg-primary/10 pointer-events-none transition-all duration-100 ease-linear"
           style={{ width: `${(currentTime / safeDuration) * 100}%` }}
         />
      </div>

      {/* --- Interactive Layer (Outside clipping) --- */}

      {/* Anomaly Triggers & Tooltips */}
      {anomalies.map((ano) => {
         let colorClass = 'bg-primary';
         if (ano.severity === 'CRITICAL') colorClass = 'bg-alert';
         else if (ano.severity === 'HIGH') colorClass = 'bg-warning';
         else if (ano.severity === 'MODERATE') colorClass = 'bg-yellow-500';

         return (
           <div
             key={ano.id}
             className="absolute top-0 bottom-0 w-1.5 -ml-[3px] z-10 group/anomaly hover:bg-white/10"
             style={{ left: `${(ano.timestamp / safeDuration) * 100}%` }}
           >
              {/* Highlight line on hover */}
              <div className={`absolute top-0 bottom-0 left-1/2 w-0.5 -ml-px ${colorClass} opacity-0 group-hover/anomaly:opacity-100 transition-opacity`} />
              
              {/* Tooltip */}
              <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 w-max max-w-[200px] bg-black/90 border border-white/20 rounded px-2 py-1.5 text-xs text-white opacity-0 group-hover/anomaly:opacity-100 transition-opacity pointer-events-none z-50 shadow-xl">
                 <div className="font-bold text-[10px] uppercase text-white/90">{ano.title}</div>
                 <div className="flex items-center gap-2 mt-1">
                   <span className={`w-1.5 h-1.5 rounded-full ${colorClass}`} />
                   <span className="text-muted font-mono">{formatTime(ano.timestamp)}</span>
                   <span className="text-muted">• {ano.severity}</span>
                 </div>
              </div>
           </div>
         );
      })}

      {/* Event Dots & Tooltips */}
      {events.map((evt, idx) => (
        <div
          key={idx}
          className={`absolute top-1/2 -translate-y-1/2 w-3 h-3 -ml-1.5 rounded-full border z-20 group/event transform hover:scale-125 transition-all shadow-sm ${getEventColor(evt.type)}`}
          style={{ left: `${(evt.seconds / safeDuration) * 100}%` }}
        >
          {/* Tooltip */}
          <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 w-max max-w-[240px] bg-black/90 border border-white/20 rounded px-3 py-2 text-xs text-white opacity-0 group-hover/event:opacity-100 transition-opacity pointer-events-none z-50 shadow-xl">
             <div className="flex items-center justify-between gap-4 mb-1 border-b border-white/10 pb-1">
                <span className="font-bold text-[10px] uppercase text-primary">{evt.type}</span>
                <span className="font-mono text-muted">{evt.timestamp}</span>
             </div>
             <div className="text-white/80 leading-tight">{evt.description}</div>
             <div className="text-[9px] text-muted mt-1.5 text-right">
                Confidence: {(evt.confidence * 100).toFixed(0)}%
             </div>
          </div>
        </div>
      ))}

      {/* Playhead (Current Time) */}
      <div 
        className="absolute -top-1 bottom-0 w-0.5 bg-primary z-20 pointer-events-none transition-all duration-100 ease-linear shadow-[0_0_10px_rgba(59,130,246,0.6)]"
        style={{ left: `${(currentTime / safeDuration) * 100}%` }}
      >
        <div className="absolute -top-1 -left-[5px] w-3 h-3 bg-primary rounded-full shadow-sm scale-75 group-hover/timeline:scale-100 transition-transform" />
      </div>

      {/* Hover Time Indicator (Ghost Playhead) */}
      {hoverState && (
        <div 
          className="absolute top-0 bottom-0 w-px bg-white/50 z-30 pointer-events-none border-r border-dashed border-black/20"
          style={{ left: `${hoverState.left}%` }}
        >
           <div className="absolute bottom-full mb-1 left-1/2 -translate-x-1/2 bg-surface text-white text-[10px] font-mono px-1.5 py-0.5 rounded border border-white/20 shadow-lg whitespace-nowrap">
             {formatTime(hoverState.time)}
           </div>
        </div>
      )}
    </div>
  );
};