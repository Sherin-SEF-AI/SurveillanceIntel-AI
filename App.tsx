
import React, { useState, useEffect } from 'react';
import { Upload, Camera, AlertCircle, PlayCircle, Loader, FileText } from 'lucide-react';
import { VideoPlayer } from './components/VideoPlayer';
import { AnalysisPanel } from './components/AnalysisPanel';
import { analyzeVideo } from './services/geminiService';
import { AnalysisResult, AgentState, Anomaly, TimelineEvent } from './types';
import { AGENTS } from './constants';

const App: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [apiKey, setApiKey] = useState<string>(process.env.API_KEY || '');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [agents, setAgents] = useState<AgentState[]>(
    AGENTS.map(a => ({ id: a.id, name: a.name, status: 'IDLE', message: a.description, progress: 0 }))
  );
  
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
      setAnalysisResult(null); // Reset previous analysis
    }
  };

  const updateAgent = (id: string, updates: Partial<AgentState>) => {
    setAgents(prev => prev.map(a => a.id === id ? { ...a, ...updates } : a));
  };

  const runAnalysis = async () => {
    if (!file) return;

    setIsAnalyzing(true);
    
    // Reset Agents
    setAgents(prev => prev.map(a => ({ ...a, status: 'IDLE', progress: 0 })));

    try {
      // 1. Perception Agent
      updateAgent('PERCEPTION', { status: 'ANALYZING', message: 'Scanning frame data for entities...', progress: 20 });
      await new Promise(r => setTimeout(r, 800)); // UI pacing
      updateAgent('PERCEPTION', { progress: 60, message: 'Identifying persons and vehicles...' });
      
      const result = await analyzeVideo(file, apiKey);
      
      updateAgent('PERCEPTION', { status: 'COMPLETE', progress: 100, message: 'Entities identified.' });
      
      // 2. Behavior Agent (Simulated progression based on result availability)
      updateAgent('BEHAVIOR', { status: 'ANALYZING', message: 'Analyzing movement patterns...', progress: 10 });
      await new Promise(r => setTimeout(r, 600)); 
      updateAgent('BEHAVIOR', { progress: 50, message: 'Detecting anomalies against baseline...' });
      await new Promise(r => setTimeout(r, 600)); 
      updateAgent('BEHAVIOR', { status: 'COMPLETE', progress: 100, message: 'Behavioral risk assessment complete.' });

      // 3. Evidence Agent
      updateAgent('EVIDENCE', { status: 'ANALYZING', message: 'Compiling findings...', progress: 30 });
      await new Promise(r => setTimeout(r, 400));
      updateAgent('EVIDENCE', { status: 'COMPLETE', progress: 100, message: 'Report generated.' });

      setAnalysisResult(result);

    } catch (error) {
      console.error(error);
      const errMessage = error instanceof Error ? error.message : "Unknown error";
      updateAgent('PERCEPTION', { status: 'ERROR', message: `Failed: ${errMessage}` });
      alert(`Analysis Failed: ${errMessage}. Ensure API Key is valid and video size is reasonable.`);
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="h-screen w-full bg-background text-text flex flex-col overflow-hidden">
      {/* Header */}
      <header className="h-14 border-b border-border bg-surface flex items-center justify-between px-6 shrink-0">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 bg-primary rounded flex items-center justify-center">
            <Camera className="w-5 h-5 text-white" />
          </div>
          <h1 className="text-lg font-bold font-mono tracking-tight">SurveillanceIntel<span className="text-primary">AI</span></h1>
        </div>
        <div className="flex items-center space-x-4">
           {/* API Key Status Indicator */}
           <div className={`flex items-center space-x-2 text-xs font-mono px-3 py-1 rounded border ${apiKey ? 'border-success/30 bg-success/10 text-success' : 'border-alert/30 bg-alert/10 text-alert'}`}>
             <div className={`w-2 h-2 rounded-full ${apiKey ? 'bg-success' : 'bg-alert animate-pulse'}`} />
             <span>{apiKey ? 'SYSTEM ONLINE' : 'NO API KEY'}</span>
           </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex overflow-hidden">
        {/* Left: Video Workspace */}
        <div className="flex-1 flex flex-col p-6 overflow-hidden">
          
          {/* Toolbar */}
          <div className="mb-6 flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <label className="relative cursor-pointer bg-primary hover:bg-primary/90 transition-colors text-white font-medium py-2 px-4 rounded flex items-center">
                <Upload className="w-4 h-4 mr-2" />
                <span>Upload Footage</span>
                <input 
                  type="file" 
                  accept="video/*" 
                  className="hidden" 
                  onChange={handleFileChange}
                />
              </label>
              {file && (
                <span className="text-sm font-mono text-muted flex items-center">
                  <FileText className="w-4 h-4 mr-2" />
                  {file.name} ({(file.size / (1024 * 1024)).toFixed(2)} MB)
                </span>
              )}
            </div>
            
            {file && !analysisResult && !isAnalyzing && (
               <button 
                 onClick={runAnalysis}
                 className="bg-white text-black hover:bg-gray-200 transition-colors font-bold py-2 px-6 rounded flex items-center"
               >
                 <PlayCircle className="w-5 h-5 mr-2" />
                 INITIATE ANALYSIS
               </button>
            )}
          </div>

          {/* Player Container */}
          <div className="flex-1 bg-black rounded-xl border border-border overflow-hidden relative shadow-2xl">
             <VideoPlayer 
               videoFile={file} 
               currentTime={currentTime}
               onTimeUpdate={setCurrentTime}
               anomalies={analysisResult?.anomalies || []}
               events={analysisResult?.timeline || []}
             />
          </div>
        </div>

        {/* Right: Analysis Panel */}
        <div className="w-[400px] shrink-0 bg-surface border-l border-border h-full">
           <AnalysisPanel 
             analysis={analysisResult} 
             agents={agents} 
             isAnalyzing={isAnalyzing}
             onSeek={(t) => setCurrentTime(t)}
             currentTime={currentTime}
             videoMetadata={file ? { name: file.name, size: file.size, type: file.type } : undefined}
           />
        </div>
      </main>
    </div>
  );
};

export default App;
