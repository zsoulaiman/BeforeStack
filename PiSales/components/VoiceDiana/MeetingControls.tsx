"use client";

import { useState } from 'react';
import { Phone, PhoneOff, Loader2 } from 'lucide-react';

interface MeetingControlsProps {
  isInMeeting: boolean;
  isConnecting: boolean;
  onJoinMeeting: (url: string) => Promise<void>;
  onLeaveMeeting: () => Promise<void>;
  projects?: Array<{ id: string; name: string }>;
  selectedProjectId?: string;
  onProjectChange?: (projectId: string) => void;
}

export function MeetingControls({
  isInMeeting,
  isConnecting,
  onJoinMeeting,
  onLeaveMeeting,
  projects = [],
  selectedProjectId,
  onProjectChange,
}: MeetingControlsProps) {
  const [meetingUrl, setMeetingUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleJoin = async () => {
    if (!meetingUrl.trim()) {
      setError('Please enter a meeting URL');
      return;
    }

    // Validate URL format
    const validPatterns = [
      /zoom\.us\/j\//,
      /teams\.microsoft\.com\/l\/meetup-join/,
      /meet\.google\.com\//,
    ];

    const isValidUrl = validPatterns.some(pattern => pattern.test(meetingUrl));
    if (!isValidUrl) {
      setError('Please enter a valid Zoom, Teams, or Google Meet URL');
      return;
    }

    setError(null);
    try {
      await onJoinMeeting(meetingUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to join meeting');
    }
  };

  const handleLeave = async () => {
    try {
      await onLeaveMeeting();
      setMeetingUrl('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to leave meeting');
    }
  };

  return (
    <div className="space-y-4">
      {/* Project Selector */}
      {projects.length > 0 && (
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Project Context
          </label>
          <select
            value={selectedProjectId || ''}
            onChange={(e) => onProjectChange?.(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            disabled={isInMeeting}
          >
            <option value="">Select a project...</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Meeting URL Input */}
      {!isInMeeting && (
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Meeting URL
          </label>
          <input
            type="text"
            value={meetingUrl}
            onChange={(e) => setMeetingUrl(e.target.value)}
            placeholder="Paste Zoom, Teams, or Google Meet link..."
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            disabled={isConnecting}
          />
          <p className="mt-1 text-xs text-slate-500">
            Supports Zoom, Microsoft Teams, and Google Meet
          </p>
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex gap-2">
        {!isInMeeting ? (
          <button
            onClick={handleJoin}
            disabled={isConnecting || !meetingUrl.trim()}
            className={`flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors ${
              isConnecting || !meetingUrl.trim()
                ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                : 'bg-green-600 text-white hover:bg-green-700'
            }`}
          >
            {isConnecting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Connecting...
              </>
            ) : (
              <>
                <Phone className="w-4 h-4" />
                Join Meeting
              </>
            )}
          </button>
        ) : (
          <button
            onClick={handleLeave}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700 transition-colors"
          >
            <PhoneOff className="w-4 h-4" />
            Leave Meeting
          </button>
        )}
      </div>
    </div>
  );
}
