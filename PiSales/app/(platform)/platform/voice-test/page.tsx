"use client";

import { useState, useEffect } from 'react';
import { 
  Mic, 
  Play, 
  Square, 
  RefreshCw, 
  Clock,
  AlertCircle,
  CheckCircle,
  Info
} from 'lucide-react';
import { VoiceDianaPanel } from '@/components/VoiceDiana';

type DianaState = 'IDLE' | 'LISTENING' | 'THINKING' | 'SPEAKING' | 'INTERRUPTED';

interface LogEntry {
  timestamp: number;
  type: 'info' | 'transcript' | 'diana' | 'error' | 'latency';
  message: string;
}

export default function VoiceTestPage() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [dianaState, setDianaState] = useState<DianaState>('IDLE');
  const [testInput, setTestInput] = useState('Diana, what is the estimated cost for this architecture?');
  const [isSimulating, setIsSimulating] = useState(false);
  const [latencyStart, setLatencyStart] = useState<number | null>(null);
  const [lastLatency, setLastLatency] = useState<number | null>(null);

  const addLog = (type: LogEntry['type'], message: string) => {
    setLogs(prev => [...prev, {
      timestamp: Date.now(),
      type,
      message,
    }]);
  };

  const clearLogs = () => {
    setLogs([]);
    setLastLatency(null);
  };

  const simulateTranscript = async () => {
    if (!testInput.trim()) return;
    
    setIsSimulating(true);
    addLog('info', 'Starting simulation...');
    
    // Simulate speech detection
    addLog('transcript', `[Speaker 1]: ${testInput}`);
    setDianaState('LISTENING');
    
    // Check if Diana should respond
    const shouldRespond = /diana/i.test(testInput);
    
    if (shouldRespond) {
      // Start latency measurement
      const startTime = Date.now();
      setLatencyStart(startTime);
      
      // Simulate thinking
      setDianaState('THINKING');
      addLog('info', 'Diana is processing the question...');
      
      // Simulate API call delay
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      // Simulate speaking
      setDianaState('SPEAKING');
      const latency = Date.now() - startTime;
      setLastLatency(latency);
      addLog('latency', `Response latency: ${latency}ms`);
      
      // Simulate Diana's response
      const responses = [
        "Based on the current architecture, the estimated monthly cost is around $2,500. This includes compute, storage, and networking services.",
        "The architecture you've designed uses 3 Compute Engine instances, Cloud SQL, and Cloud Storage. Total estimated cost is $3,200 per month.",
        "Looking at your setup, I'd estimate around $1,800 monthly. Would you like me to break down the costs by service?",
      ];
      const response = responses[Math.floor(Math.random() * responses.length)];
      
      addLog('diana', `[Diana]: ${response}`);
      
      // Simulate speaking duration
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      setDianaState('LISTENING');
      addLog('info', 'Diana finished speaking');
    } else {
      addLog('info', 'Diana did not detect a question for her');
    }
    
    setIsSimulating(false);
  };

  const simulateInterruption = () => {
    if (dianaState === 'SPEAKING') {
      setDianaState('INTERRUPTED');
      addLog('info', 'Diana was interrupted!');
      
      setTimeout(() => {
        setDianaState('LISTENING');
        addLog('info', 'Diana is now listening again');
      }, 500);
    }
  };

  const formatTime = (timestamp: number) => {
    return new Date(timestamp).toLocaleTimeString([], { 
      hour: '2-digit', 
      minute: '2-digit', 
      second: '2-digit',
      fractionalSecondDigits: 3
    });
  };

  const getLogIcon = (type: LogEntry['type']) => {
    switch (type) {
      case 'info': return <Info className="w-4 h-4 text-blue-500" />;
      case 'transcript': return <Mic className="w-4 h-4 text-slate-500" />;
      case 'diana': return <CheckCircle className="w-4 h-4 text-green-500" />;
      case 'error': return <AlertCircle className="w-4 h-4 text-red-500" />;
      case 'latency': return <Clock className="w-4 h-4 text-amber-500" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-purple-100 rounded-xl flex items-center justify-center">
            <Mic className="w-6 h-6 text-purple-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Voice Diana Test</h1>
            <p className="text-slate-500">Test the Voice Diana pipeline without a real meeting</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-6">
        {/* Test Controls */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">Test Controls</h2>
          
          {/* Current State */}
          <div className="p-4 bg-slate-50 rounded-lg">
            <div className="text-sm text-slate-500 mb-1">Current State</div>
            <div className={`text-lg font-semibold ${
              dianaState === 'IDLE' ? 'text-slate-600' :
              dianaState === 'LISTENING' ? 'text-blue-600' :
              dianaState === 'THINKING' ? 'text-amber-600' :
              dianaState === 'SPEAKING' ? 'text-green-600' :
              'text-red-600'
            }`}>
              {dianaState}
            </div>
          </div>

          {/* Latency Display */}
          {lastLatency !== null && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
              <div className="text-sm text-amber-700 mb-1">Last Response Latency</div>
              <div className="text-2xl font-bold text-amber-600">{lastLatency}ms</div>
            </div>
          )}

          {/* Test Input */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Simulate Speech Input
            </label>
            <textarea
              value={testInput}
              onChange={(e) => setTestInput(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              rows={3}
              placeholder="Enter text to simulate someone speaking..."
            />
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2">
            <button
              onClick={simulateTranscript}
              disabled={isSimulating || !testInput.trim()}
              className={`flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors ${
                isSimulating || !testInput.trim()
                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  : 'bg-purple-600 text-white hover:bg-purple-700'
              }`}
            >
              <Play className="w-4 h-4" />
              Simulate Speech
            </button>
            
            <button
              onClick={simulateInterruption}
              disabled={dianaState !== 'SPEAKING'}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                dianaState !== 'SPEAKING'
                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  : 'bg-red-600 text-white hover:bg-red-700'
              }`}
            >
              <Square className="w-4 h-4" />
            </button>
          </div>

          {/* Quick Test Phrases */}
          <div>
            <div className="text-sm font-medium text-slate-700 mb-2">Quick Test Phrases</div>
            <div className="flex flex-wrap gap-2">
              {[
                'Diana, what is the cost?',
                'Hey Diana, can you explain the architecture?',
                'What services are we using?',
                'Diana, any recommendations?',
              ].map((phrase, i) => (
                <button
                  key={i}
                  onClick={() => setTestInput(phrase)}
                  className="px-3 py-1 text-xs bg-slate-100 text-slate-600 rounded-full hover:bg-slate-200 transition-colors"
                >
                  {phrase}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Event Logs */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-slate-900">Event Logs</h2>
            <button
              onClick={clearLogs}
              className="flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"
            >
              <RefreshCw className="w-4 h-4" />
              Clear
            </button>
          </div>

          <div className="h-96 overflow-y-auto space-y-2 bg-slate-50 rounded-lg p-4 font-mono text-sm">
            {logs.length === 0 ? (
              <div className="text-center text-slate-400 py-8">
                No events yet. Run a simulation to see logs.
              </div>
            ) : (
              logs.map((log, i) => (
                <div key={i} className="flex items-start gap-2">
                  {getLogIcon(log.type)}
                  <span className="text-slate-400 text-xs">
                    {formatTime(log.timestamp)}
                  </span>
                  <span className={`flex-1 ${
                    log.type === 'diana' ? 'text-green-700' :
                    log.type === 'error' ? 'text-red-700' :
                    log.type === 'latency' ? 'text-amber-700' :
                    'text-slate-700'
                  }`}>
                    {log.message}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Voice Diana Panel */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
        <h2 className="text-lg font-semibold text-slate-900 mb-4">Voice Diana Panel Preview</h2>
        <div className="relative h-[500px] bg-slate-100 rounded-lg overflow-hidden">
          <VoiceDianaPanel />
        </div>
      </div>
    </div>
  );
}
