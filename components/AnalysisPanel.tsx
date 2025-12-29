
import React, { useState } from 'react';
import { AnalysisResult, AgentState, Anomaly, TrackedSubject, InvestigatorNote } from '../types';
import { ShieldAlert, User, Clock, FileText, BrainCircuit, Search, ArrowRight, Loader2, Fingerprint, PenTool, Hash, Plus } from 'lucide-react';

interface AnalysisPanelProps {
  analysis: AnalysisResult | null;
  agents: AgentState[];
  isAnalyzing: boolean;
  currentTime: number;
  onSeek: (time: number) => void;
  videoMetadata?: { name: string; size: number; type: string };
}

export const AnalysisPanel: React.FC<AnalysisPanelProps> = ({ 
  analysis, 
  agents, 
  isAnalyzing,
  onSeek,
  currentTime,
  videoMetadata
}) => {
  const [activeTab, setActiveTab] = useState<'INTELLIGENCE' | 'SUBJECTS' | 'TIMELINE' | 'FORENSICS'>('INTELLIGENCE');
  const [notes, setNotes] = useState<InvestigatorNote[]>([]);
  const [currentNote, setCurrentNote] = useState('');

  const addNote = () => {
    if (!currentNote.trim()) return;
    const newNote: InvestigatorNote = {
      id: Date.now().toString(),
      timestamp: currentTime,
      text: currentNote,
      author: 'Investigator',
      createdAt: Date.now()
    };
    setNotes([newNote, ...notes]);
    setCurrentNote('');
  };

  const generatePseudoHash = (str: string) => {
    // Simple visual simulation of a SHA-256 hash
    let hash = '';
    const chars = '0123456789abcdef';
    for (let i = 0; i < 64; i++) {
      hash += chars[Math.floor(Math.random() * chars.length)];
    }
    return hash;
  };

  if (isAnalyzing) {
    return (
      <div className="h-full flex flex-col p-6 space-y-6">
        <h2 className="text-xl font-bold font-mono tracking-wider text-primary animate-pulse">
          SURVEILLANCEINTEL AI
        </h2>
        <div className="space-y-4">
          {agents.map(agent => (
            <div key={agent.id} className="bg-surface border border-border rounded p-4">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center">
                  {agent.status === 'ANALYZING' && <Loader2 className="w-4 h-4 mr-2 animate-spin text-primary" />}
                  {agent.status === 'COMPLETE' && <div className="w-2 h-2 mr-2 rounded-full bg-success" />}
                  {agent.status === 'IDLE' && <div className="w-2 h-2 mr-2 rounded-full bg-muted" />}
                  <span className="font-mono text-sm">{agent.name}</span>
                </div>
                <span className="text-xs text-muted font-mono">{agent.status}</span>
              </div>
              <div className="h-1 bg-border rounded-full overflow-hidden">
                <div 
                  className="h-full bg-primary transition-all duration-500" 
                  style={{ width: `${agent.progress}%` }}
                />
              </div>
              <p className="text-xs text-muted mt-2 font-mono h-4 overflow-hidden text-ellipsis whitespace-nowrap">
                {agent.message}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!analysis) {
    return (
      <div className="h-full flex items-center justify-center p-6 text-muted text-center border-l border-border bg-surface/30">
        <div>
          <BrainCircuit className="w-16 h-16 mx-auto mb-4 opacity-20" />
          <p>Upload video to begin analysis</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-surface/50 border-l border-border">
      {/* Tabs */}
      <div className="flex border-b border-border">
        {[
          { id: 'INTELLIGENCE', icon: ShieldAlert, label: 'INTEL' },
          { id: 'SUBJECTS', icon: User, label: 'SUBJECTS' },
          { id: 'TIMELINE', icon: Clock, label: 'TIMELINE' },
          { id: 'FORENSICS', icon: Fingerprint, label: 'FORENSICS' },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`flex-1 flex flex-col items-center justify-center py-3 text-xs font-medium transition-colors ${
              activeTab === tab.id 
                ? 'text-primary border-b-2 border-primary bg-primary/5' 
                : 'text-muted hover:text-text hover:bg-white/5'
            }`}
          >
            <tab.icon className="w-4 h-4 mb-1" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
        
        {/* Intelligence / Anomalies */}
        {activeTab === 'INTELLIGENCE' && (
          <div className="space-y-6">
            <div className="bg-background border border-border rounded-lg p-4">
              <h3 className="text-sm font-mono text-muted uppercase mb-2">Executive Summary</h3>
              <p className="text-sm leading-relaxed">{analysis.summary}</p>
            </div>

            <div>
              <h3 className="text-sm font-mono text-muted uppercase mb-3 flex items-center">
                <ShieldAlert className="w-4 h-4 mr-2" />
                Detected Anomalies ({analysis.anomalies.length})
              </h3>
              <div className="space-y-3">
                {analysis.anomalies.map(anomaly => (
                  <div 
                    key={anomaly.id} 
                    className={`border-l-4 rounded bg-background p-3 cursor-pointer hover:bg-white/5 transition-colors ${
                      anomaly.severity === 'CRITICAL' ? 'border-alert' :
                      anomaly.severity === 'HIGH' ? 'border-warning' : 'border-primary'
                    }`}
                    onClick={() => onSeek(anomaly.timestamp)}
                  >
                    <div className="flex justify-between items-start mb-1">
                      <span className="font-bold text-sm">{anomaly.title}</span>
                      <span className="font-mono text-xs bg-white/10 px-1.5 py-0.5 rounded">
                        {new Date(anomaly.timestamp * 1000).toISOString().substr(14, 5)}
                      </span>
                    </div>
                    <p className="text-xs text-muted mb-2">{anomaly.description}</p>
                    <div className="flex gap-2">
                       <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-muted">
                         {anomaly.category}
                       </span>
                       <span className={`text-[10px] uppercase font-bold px-1.5 py-0.5 rounded ${
                         anomaly.severity === 'CRITICAL' ? 'text-alert bg-alert/10' :
                         anomaly.severity === 'HIGH' ? 'text-warning bg-warning/10' : 'text-primary bg-primary/10'
                       }`}>
                         {anomaly.severity} Priority
                       </span>
                    </div>
                  </div>
                ))}
                {analysis.anomalies.length === 0 && (
                  <p className="text-sm text-muted italic">No anomalies detected.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Subjects */}
        {activeTab === 'SUBJECTS' && (
          <div className="space-y-4">
            {analysis.subjects.map(subject => (
              <div key={subject.id} className="bg-background border border-border rounded-lg p-4">
                <div className="flex items-center justify-between mb-3">
                   <div className="flex items-center">
                     <div className="w-8 h-8 rounded bg-primary/20 flex items-center justify-center mr-3 text-primary font-mono font-bold">
                       {subject.id}
                     </div>
                     <div>
                       <div className="font-medium text-sm">{subject.type}</div>
                       <div className="text-xs text-muted font-mono">
                         {new Date(subject.firstSeen * 1000).toISOString().substr(14, 5)} - {new Date(subject.lastSeen * 1000).toISOString().substr(14, 5)}
                       </div>
                     </div>
                   </div>
                   <div className={`text-xs font-bold px-2 py-1 rounded border ${
                     subject.behaviorRisk === 'CRITICAL' ? 'border-alert text-alert' :
                     subject.behaviorRisk === 'HIGH' ? 'border-warning text-warning' : 
                     subject.behaviorRisk === 'MODERATE' ? 'border-warning text-warning' :
                     'border-success text-success'
                   }`}>
                     {subject.behaviorRisk} RISK
                   </div>
                </div>
                <div className="text-sm text-muted mb-2">
                  <span className="text-text block mb-1">Appearance:</span>
                  {subject.description}
                </div>
                {subject.clothing && (
                  <div className="text-sm text-muted mb-3">
                    <span className="text-text block mb-1">Clothing:</span>
                    {subject.clothing}
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  {subject.tags.map(tag => (
                    <span key={tag} className="text-[10px] bg-white/5 border border-border px-2 py-1 rounded-full text-muted">
                      #{tag}
                    </span>
                  ))}
                </div>
                <button 
                  onClick={() => onSeek(subject.firstSeen)}
                  className="w-full mt-3 flex items-center justify-center text-xs font-medium text-primary hover:text-primary/80 py-2 border border-border rounded hover:bg-white/5 transition-colors"
                >
                  <Search className="w-3 h-3 mr-2" />
                  Find in Video
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Timeline */}
        {activeTab === 'TIMELINE' && (
          <div className="relative border-l border-border ml-3 space-y-6 py-2">
            {analysis.timeline.map((event, idx) => (
              <div key={idx} className="ml-6 relative group">
                <div 
                  className={`absolute -left-[31px] top-1 w-4 h-4 rounded-full border-2 cursor-pointer transition-transform group-hover:scale-125 ${
                    event.type === 'ANOMALY' ? 'bg-background border-alert' :
                    event.type === 'PERSON' ? 'bg-background border-success' : 'bg-background border-primary'
                  }`}
                  onClick={() => onSeek(event.seconds)}
                />
                <div 
                  className="cursor-pointer hover:bg-white/5 p-2 -ml-2 rounded transition-colors"
                  onClick={() => onSeek(event.seconds)}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-xs text-primary">{event.timestamp}</span>
                    <span className="text-[10px] text-muted uppercase border border-border px-1 rounded">
                      {event.type}
                    </span>
                  </div>
                  <p className="text-sm text-text">{event.description}</p>
                  <div className="flex items-center mt-1">
                    <span className="text-[10px] text-muted flex items-center">
                      <BrainCircuit className="w-3 h-3 mr-1" />
                      {event.agentSource}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Forensics / Chain of Custody / Notes */}
        {activeTab === 'FORENSICS' && (
          <div className="space-y-6">
            
            {/* Metadata Section */}
            <div className="bg-background border border-border rounded-lg p-4">
              <h3 className="text-xs font-mono text-muted uppercase mb-3 flex items-center border-b border-border pb-2">
                <Hash className="w-3 h-3 mr-2" />
                Chain of Custody & Metadata
              </h3>
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-xs text-muted">File Name:</span>
                  <span className="text-xs font-mono">{videoMetadata?.name || 'Unknown'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-xs text-muted">File Size:</span>
                  <span className="text-xs font-mono">{videoMetadata ? (videoMetadata.size / (1024*1024)).toFixed(2) + ' MB' : 'N/A'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-xs text-muted">Format:</span>
                  <span className="text-xs font-mono">{videoMetadata?.type || 'N/A'}</span>
                </div>
                <div className="mt-2 pt-2 border-t border-border/50">
                  <span className="text-xs text-muted block mb-1">Digital Signature (SHA-256 Simulated):</span>
                  <div className="font-mono text-[10px] text-success bg-success/5 p-2 rounded break-all border border-success/20">
                    {videoMetadata ? generatePseudoHash(videoMetadata.name) : 'Waiting for file...'}
                  </div>
                </div>
              </div>
            </div>

            {/* Investigator Notes */}
            <div>
              <h3 className="text-xs font-mono text-muted uppercase mb-3 flex items-center">
                <PenTool className="w-3 h-3 mr-2" />
                Investigator Notes
              </h3>
              
              <div className="flex gap-2 mb-4">
                <div className="relative flex-1">
                  <div className="absolute left-2 top-2.5 text-xs font-mono text-primary">
                    {new Date(currentTime * 1000).toISOString().substr(14, 5)}
                  </div>
                  <input
                    type="text"
                    value={currentNote}
                    onChange={(e) => setCurrentNote(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && addNote()}
                    placeholder="Add observation at current time..."
                    className="w-full bg-black border border-border rounded pl-14 pr-3 py-2 text-sm focus:border-primary focus:outline-none"
                  />
                </div>
                <button 
                  onClick={addNote}
                  className="bg-primary hover:bg-primary/90 text-white rounded px-3"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                {notes.length === 0 ? (
                   <p className="text-xs text-muted italic text-center py-4">No manual notes added.</p>
                ) : (
                  notes.map(note => (
                    <div key={note.id} className="bg-white/5 border border-border rounded p-3 group">
                      <div className="flex justify-between items-center mb-1">
                         <button 
                           onClick={() => onSeek(note.timestamp)}
                           className="text-xs font-mono text-primary hover:underline cursor-pointer"
                         >
                           {new Date(note.timestamp * 1000).toISOString().substr(14, 5)}
                         </button>
                         <span className="text-[10px] text-muted">
                           {new Date(note.createdAt).toLocaleTimeString()}
                         </span>
                      </div>
                      <p className="text-sm">{note.text}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

          </div>
        )}

      </div>
    </div>
  );
};
