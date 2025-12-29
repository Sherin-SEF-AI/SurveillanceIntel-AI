
export interface TimelineEvent {
  timestamp: string; // "MM:SS"
  seconds: number;
  description: string;
  type: 'PERSON' | 'VEHICLE' | 'ANOMALY' | 'INTERACTION';
  confidence: number;
  agentSource: string;
}

export interface TrackedSubject {
  id: string;
  type: 'PERSON' | 'VEHICLE';
  firstSeen: number;
  lastSeen: number;
  description: string;
  clothing?: string;
  behaviorRisk: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
  tags: string[];
}

export interface Anomaly {
  id: string;
  title: string;
  description: string;
  timestamp: number;
  severity: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
  category: 'THEFT' | 'VIOLENCE' | 'ACCESS' | 'BEHAVIOR' | 'OBJECT';
}

export interface AnalysisResult {
  summary: string;
  subjects: TrackedSubject[];
  timeline: TimelineEvent[];
  anomalies: Anomaly[];
  rawOutput: string;
}

export interface AgentState {
  id: string;
  name: string;
  status: 'IDLE' | 'ANALYZING' | 'COMPLETE' | 'ERROR';
  message: string;
  progress: number;
}

export interface InvestigatorNote {
  id: string;
  timestamp: number;
  text: string;
  author: string;
  createdAt: number;
}

export type ColorChannel = 'RGB' | 'RED' | 'GREEN' | 'BLUE' | 'LUMA';

export interface ForensicFilters {
  // Basic
  brightness: number; // 0-200%
  contrast: number;   // 0-200%
  saturation: number; // 0-200%
  invert: number;     // 0 or 100
  
  // Advanced Geometry
  zoom: number;
  panX: number;
  panY: number;
  rotation: number;   // 0, 90, 180, 270 (degrees)
  flipH: boolean;     // Horizontal flip
  
  // Advanced Processing
  gamma: number;      // 0.1 - 3.0 (Non-linear brightness)
  sharpness: number;  // 0 - 5 (Convolution)
  blur: number;       // 0 - 10px (Smoothing)
  edgeDetect: boolean; // Sobel operator
  channel: ColorChannel; // Channel isolation
  posterize: number;  // 0 (off) to 20 (levels)
}

export type DrawingTool = 'select' | 'pan' | 'pen' | 'rect' | 'circle' | 'ruler';

export interface Annotation {
  id: string;
  type: DrawingTool;
  color: string;
  lineWidth: number;
  points: {x: number, y: number}[]; // For pen
  start?: {x: number, y: number};   // For shapes/ruler
  end?: {x: number, y: number};     // For shapes/ruler
  
  // Measurement Specific
  measureValue?: number; // The user-defined real world length
  measureUnit?: string;  // 'm', 'ft', etc.
  isCalibration?: boolean;
}

export interface CalibrationData {
  pixels: number;
  realWorld: number;
  unit: string;
  ratio: number; // pixels per unit
}

export enum AgentType {
  PERCEPTION = 'PERCEPTION_AGENT',
  BEHAVIOR = 'BEHAVIOR_AGENT',
  EVIDENCE = 'EVIDENCE_AGENT',
  ORCHESTRATOR = 'ORCHESTRATOR_AGENT'
}
