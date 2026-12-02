"use client";

import { useState } from 'react';
import { Mic, MicOff, ChevronDown, ChevronUp, X } from 'lucide-react';
import { MeetingControls } from './MeetingControls';
import { DianaStatus } from './DianaStatus';
import { TranscriptionView } from './TranscriptionView';

type DianaState = 'IDLE' | 'LISTENING' | 'THINKING' | 'SPEAKING' | 'INTERRUPTED';

interface TranscriptEntry {
  speaker: string;
  text: string;
  timestamp: number;
  isDiana: boolean;
}

interface VoiceDianaPanelProps {
  projects?: Array<{ id: string; name: string }>;
  selectedProjectId?: string;
  onProjectChange?: (projectId: string) => void;
}

export function VoiceDianaPanel({
  projects = [],
  selectedProjectId,
  onProjectChange,
}: VoiceDianaPanelProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isInMeeting, setIsInMeeting] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [dianaState, setDianaState] = useState<DianaState>('IDLE');
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [currentDianaText, setCurrentDianaText] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const handleJoinMeeting = async (meetingUrl: string) => {
    setIsConnecting(true);
    setError(null);

    try {
      const response = await fetch('/api/voice/join-meeting', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          meetingUrl,
          projectId: selectedProjectId,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to join meeting');
      }

      setIsInMeeting(true);
      setDianaState('LISTENING');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to join meeting');
      throw err;
    } finally {
      setIsConnecting(false);
    }
  };

  const handleLeaveMeeting = async () => {
    try {
      await fetch('/api/voice/leave-meeting', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });

      setIsInMeeting(false);
      setDianaState('IDLE');
      setTranscript([]);
      setCurrentDianaText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to leave meeting');
      throw err;
    }
  };

  // Minimized view
  if (isMinimized) {
    return (
      <div className="fixed bottom-4 right-4 z-50">
        <button
          onClick={() => setIsMinimized(false)}
          className={`flex items-center gap-2 px-4 py-2 rounded-full shadow-lg transition-colors ${
            isInMeeting 
              ? 'bg-green-600 text-white hover:bg-green-700' 
              : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200'
          }`}
        >
          {isInMeeting ? (
            <Mic className="w-4 h-4" />
          ) : (
            <MicOff className="w-4 h-4" />
          )}
          <span className="text-sm font-medium">Diana</span>
          {isInMeeting && (
            <span className="w-2 h-2 bg-white rounded-full animate-pulse" />
          )}
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 w-96 bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 text-white">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-white/20 rounded-full flex items-center justify-center">
            <Mic className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-semibold text-sm">Voice Diana</h3>
            <p className="text-xs text-white/70">AI Meeting Assistant</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-1.5 hover:bg-white/20 rounded-lg transition-colors"
          >
            {isExpanded ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronUp className="w-4 h-4" />
            )}
          </button>
          <button
            onClick={() => setIsMinimized(true)}
            className="p-1.5 hover:bg-white/20 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Status Bar */}
      <div className="px-4 py-2 border-b border-slate-200">
        <DianaStatus state={dianaState} />
      </div>

      {/* Expanded Content */}
      {isExpanded && (
        <div className="p-4 space-y-4">
          {/* Error Message */}
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-sm text-red-600">{error}</p>
            </div>
          )}

          {/* Meeting Controls */}
          <MeetingControls
            isInMeeting={isInMeeting}
            isConnecting={isConnecting}
            onJoinMeeting={handleJoinMeeting}
            onLeaveMeeting={handleLeaveMeeting}
            projects={projects}
            {...(selectedProjectId !== undefined ? { selectedProjectId } : {})}
            {...(onProjectChange ? { onProjectChange } : {})}
          />

          {/* Transcript */}
          {isInMeeting && (
            <div>
              <h4 className="text-sm font-medium text-slate-700 mb-2">
                Meeting Transcript
              </h4>
              <TranscriptionView
                transcript={transcript}
                currentDianaText={currentDianaText}
              />
            </div>
          )}
        </div>
      )}

      {/* Collapsed Quick View */}
      {!isExpanded && isInMeeting && (
        <div className="px-4 py-3">
          <p className="text-xs text-slate-500 truncate">
            {transcript.length > 0 
              ? `${transcript[transcript.length - 1]?.speaker}: ${transcript[transcript.length - 1]?.text}`
              : 'Listening to meeting...'}
          </p>
        </div>
      )}
    </div>
  );
}

export default VoiceDianaPanel;
