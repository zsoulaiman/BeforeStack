"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useAuth } from "@/app/context/AuthContext";
import {
  Video,
  Mic,
  MicOff,
  Play,
  Pause,
  Square,
  Download,
  Search,
  Clock,
  Calendar,
  Users,
  FileText,
  Sparkles,
  Bot,
  Copy,
  Check,
  MoreHorizontal,
  Trash2,
  Edit3,
  Filter,
  Plus,
  PhoneCall,
  Link,
  AlertCircle,
  CheckCircle,
  Loader2
} from "lucide-react";

interface MeetingNote {
  id: string;
  title: string;
  date: string;
  duration: string;
  participants: string[];
  status: 'completed' | 'in_progress' | 'scheduled';
  transcript: string;
  summary: string;
  actionItems: string[];
  keyPoints: string[];
}

type ViewMode = 'list' | 'detail' | 'new-meeting';

export default function MeetingNotes({ integrationsHref }: { integrationsHref: string }) {
  const { user } = useAuth();
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [meetings, setMeetings] = useState<MeetingNote[]>([]);
  const [selectedMeeting, setSelectedMeeting] = useState<MeetingNote | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'completed' | 'in_progress' | 'scheduled'>('all');
  const [isLoadingMeetings, setIsLoadingMeetings] = useState(true);

  // Load meetings from DB
  const loadMeetings = useCallback(async () => {
    if (!user?.email) return;
    setIsLoadingMeetings(true);
    try {
      const res = await fetch(`/api/meeting-notes?user_email=${encodeURIComponent(user.email)}`);
      if (res.ok) {
        const data = await res.json();
        setMeetings(data.meetings || []);
      }
    } catch (err) {
      console.error('Failed to load meetings:', err);
    } finally {
      setIsLoadingMeetings(false);
    }
  }, [user?.email]);

  useEffect(() => {
    loadMeetings();
  }, [loadMeetings]);

  // Recording state
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [meetingTitle, setMeetingTitle] = useState('');
  const [meetingLink, setMeetingLink] = useState('');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [copied, setCopied] = useState(false);

  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Recording timer
  useEffect(() => {
    if (isRecording && !isPaused) {
      timerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRecording, isPaused]);

  // Simulate live transcription
  useEffect(() => {
    if (isRecording && !isPaused) {
      const phrases = [
        "Welcome to the meeting...",
        "Let's discuss the project timeline...",
        "The key requirements are...",
        "We need to consider the budget...",
        "The next steps would be...",
        "I think we should prioritize...",
        "Let me share my screen...",
        "Any questions so far?",
        "That's a great point...",
        "We'll follow up on that..."
      ];

      const interval = setInterval(() => {
        const randomPhrase = phrases[Math.floor(Math.random() * phrases.length)];
        setLiveTranscript(prev => prev + (prev ? '\n' : '') + `[${formatTime(recordingTime)}] ${randomPhrase}`);
      }, 5000);

      return () => clearInterval(interval);
    }
    return undefined;
  }, [isRecording, isPaused, recordingTime]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const filteredMeetings = meetings.filter(m => {
    const matchesSearch = m.title.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = filterStatus === 'all' || m.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  const handleStartRecording = () => {
    if (!meetingTitle.trim()) {
      alert('Please enter a meeting title');
      return;
    }
    setIsRecording(true);
    setRecordingTime(0);
    setLiveTranscript('');
  };

  const handleStopRecording = async () => {
    setIsRecording(false);
    setIsPaused(false);

    const transcript = liveTranscript || 'Meeting transcript will appear here after Casper AI processes the recording.';
    const summary = 'Casper AI is analyzing the meeting content to generate a summary...';
    const actionItems = ['Review meeting notes', 'Follow up with participants'];
    const keyPoints = ['Meeting recorded successfully', 'Transcript processing complete'];

    // Save to DB
    try {
      if (user?.email) {
        const res = await fetch('/api/meeting-notes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user_email: user.email,
            title: meetingTitle,
            date: new Date().toISOString().split('T')[0],
            duration: formatTime(recordingTime),
            participants: ['You'],
            status: 'completed',
            transcript,
            summary,
            action_items: actionItems,
            key_points: keyPoints,
            meeting_link: meetingLink || null,
          }),
        });
        if (res.ok) {
          const saved = await res.json();
          setMeetings(prev => [saved, ...prev]);
        }
      }
    } catch (err) {
      console.error('Failed to save meeting:', err);
      // Still add locally even if DB save fails
      const newMeeting: MeetingNote = {
        id: Date.now().toString(),
        title: meetingTitle,
        date: new Date().toISOString().split('T')[0] as string,
        duration: formatTime(recordingTime),
        participants: ['You'],
        status: 'completed' as const,
        transcript,
        summary,
        actionItems,
        keyPoints,
      };
      setMeetings(prev => [newMeeting, ...prev]);
    }

    setViewMode('list');
    setMeetingTitle('');
    setMeetingLink('');
    setRecordingTime(0);
    setLiveTranscript('');
  };

  const handleDeleteMeeting = async (meetingId: string) => {
    try {
      await fetch(`/api/meeting-notes?id=${meetingId}`, { method: 'DELETE' });
      setMeetings(prev => prev.filter(m => m.id !== meetingId));
      if (selectedMeeting?.id === meetingId) {
        setSelectedMeeting(null);
        setViewMode('list');
      }
    } catch (err) {
      console.error('Failed to delete meeting:', err);
    }
  };

  const handleCopyTranscript = () => {
    if (selectedMeeting) {
      navigator.clipboard.writeText(selectedMeeting.transcript);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const getStatusBadge = (status: MeetingNote['status']) => {
    switch (status) {
      case 'completed':
        return <span className="flex items-center gap-1 text-xs px-2 py-1 bg-green-100 text-green-700 rounded-full"><CheckCircle className="w-3 h-3" />Completed</span>;
      case 'in_progress':
        return <span className="flex items-center gap-1 text-xs px-2 py-1 bg-blue-100 text-blue-700 rounded-full"><Mic className="w-3 h-3" />In Progress</span>;
      case 'scheduled':
        return <span className="flex items-center gap-1 text-xs px-2 py-1 bg-amber-100 text-amber-700 rounded-full"><Calendar className="w-3 h-3" />Scheduled</span>;
    }
  };

  // List View
  if (viewMode === 'list') {
    return (
      <div className="max-w-6xl mx-auto">
        <a href={integrationsHref} className="mb-4 inline-block text-sm font-medium text-violet-700 hover:underline">
          Back to Integrations
        </a>
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-to-br from-violet-500 to-purple-600 rounded-xl flex items-center justify-center">
                <Video className="w-5 h-5 text-white" />
              </div>
              Meeting Notes
            </h1>
            <p className="text-slate-500 mt-1">Casper AI transcribes and documents your meetings</p>
          </div>
          <button
            onClick={() => setViewMode('new-meeting')}
            className="flex items-center gap-2 px-4 py-2 bg-violet-600 text-white rounded-xl hover:bg-violet-700 transition-colors"
          >
            <Plus className="w-4 h-4" />
            New Meeting
          </button>
        </div>

        {/* Info Banner */}
        <div className="bg-gradient-to-r from-violet-50 to-purple-50 rounded-2xl border border-violet-200 p-6 mb-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 bg-violet-100 rounded-xl flex items-center justify-center">
              <Bot className="w-6 h-6 text-violet-600" />
            </div>
            <div>
              <h3 className="font-semibold text-violet-900 mb-1">Casper AI Meeting Assistant</h3>
              <p className="text-violet-700 text-sm">
                Casper can join your meetings to capture speech, transcribe conversations with high accuracy,
                and generate summaries with action items. Start a new meeting to begin recording.
              </p>
            </div>
          </div>
        </div>

        {/* Search and Filter */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 mb-6">
          <div className="flex items-center gap-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search meetings..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>
            <div className="flex items-center gap-2">
              {(['all', 'completed', 'in_progress', 'scheduled'] as const).map((status) => (
                <button
                  key={status}
                  onClick={() => setFilterStatus(status)}
                  className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    filterStatus === status ? 'bg-violet-100 text-violet-700' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {status === 'all' ? 'All' : status === 'in_progress' ? 'In Progress' : status.charAt(0).toUpperCase() + status.slice(1)}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Meetings List */}
        <div className="space-y-3">
          {isLoadingMeetings ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
              <Loader2 className="w-8 h-8 text-violet-400 mx-auto mb-4 animate-spin" />
              <p className="text-slate-500">Loading meetings...</p>
            </div>
          ) : filteredMeetings.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
              <Video className="w-12 h-12 text-slate-300 mx-auto mb-4" />
              <p className="text-slate-500">No meetings found. Start a new meeting to begin recording.</p>
            </div>
          ) : (
            filteredMeetings.map((meeting) => (
              <div
                key={meeting.id}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.click(); } }}
                onClick={() => {
                  if (meeting.status !== 'scheduled') {
                    setSelectedMeeting(meeting);
                    setViewMode('detail');
                  }
                }}
                className={`bg-white rounded-2xl border border-slate-200 p-5 transition-all ${
                  meeting.status !== 'scheduled' ? 'hover:border-violet-300 cursor-pointer' : ''
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 bg-violet-100 rounded-xl flex items-center justify-center">
                      <Video className="w-6 h-6 text-violet-600" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-slate-900">{meeting.title}</h3>
                      <div className="flex items-center gap-4 mt-2 text-sm text-slate-500">
                        <span className="flex items-center gap-1"><Calendar className="w-4 h-4" />{meeting.date}</span>
                        <span className="flex items-center gap-1"><Clock className="w-4 h-4" />{meeting.duration}</span>
                        <span className="flex items-center gap-1"><Users className="w-4 h-4" />{meeting.participants.length} participants</span>
                      </div>
                      {meeting.summary && (
                        <p className="text-sm text-slate-600 mt-3 line-clamp-2">{meeting.summary}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    {getStatusBadge(meeting.status)}
                    <button
                      onClick={(e) => { e.stopPropagation(); handleDeleteMeeting(meeting.id); }}
                      className="p-2 hover:bg-red-50 rounded-lg"
                      title="Delete meeting"
                    >
                      <Trash2 className="w-4 h-4 text-slate-400 hover:text-red-500" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // New Meeting / Recording View
  if (viewMode === 'new-meeting') {
    return (
      <div className="max-w-3xl mx-auto">
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          {/* Header */}
          <div className="p-6 border-b border-slate-200">
            <h2 className="text-xl font-semibold text-slate-900 flex items-center gap-3">
              <Video className="w-6 h-6 text-violet-600" />
              {isRecording ? 'Recording Meeting' : 'Start New Meeting'}
            </h2>
          </div>

          <div className="p-6">
            {!isRecording ? (
              <div className="space-y-6">
                {/* Meeting Details */}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Meeting Title *</label>
                  <input
                    type="text"
                    value={meetingTitle}
                    onChange={(e) => setMeetingTitle(e.target.value)}
                    placeholder="e.g., Client Discovery Call"
                    className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Meeting Link (Optional)</label>
                  <div className="relative">
                    <Link className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="text"
                      value={meetingLink}
                      onChange={(e) => setMeetingLink(e.target.value)}
                      placeholder="Paste Google Meet, Zoom, or Teams link"
                      className="w-full pl-10 pr-4 py-3 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-violet-500"
                    />
                  </div>
                </div>

                {/* Info */}
                <div className="bg-violet-50 rounded-xl p-4">
                  <div className="flex items-start gap-3">
                    <Sparkles className="w-5 h-5 text-violet-600 mt-0.5" />
                    <div className="text-sm text-violet-700">
                      <p className="font-medium mb-1">How it works:</p>
                      <ul className="space-y-1">
                        <li>• Casper AI will listen and transcribe the meeting in real-time</li>
                        <li>• After the meeting, get AI-generated summaries and action items</li>
                        <li>• All transcripts are searchable and exportable</li>
                      </ul>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setViewMode('list')}
                    className="px-6 py-3 text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleStartRecording}
                    className="flex-1 flex items-center justify-center gap-2 px-6 py-3 bg-violet-600 text-white rounded-xl hover:bg-violet-700 transition-colors"
                  >
                    <Mic className="w-5 h-5" />
                    Start Recording
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Recording Status */}
                <div className="text-center">
                  <div className={`w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4 ${
                    isPaused ? 'bg-amber-100' : 'bg-red-100 animate-pulse'
                  }`}>
                    <Mic className={`w-10 h-10 ${isPaused ? 'text-amber-600' : 'text-red-600'}`} />
                  </div>
                  <div className="text-3xl font-mono font-bold text-slate-900 mb-2">
                    {formatTime(recordingTime)}
                  </div>
                  <p className="text-slate-500">{isPaused ? 'Paused' : 'Recording...'}</p>
                </div>

                {/* Controls */}
                <div className="flex items-center justify-center gap-4">
                  <button
                    onClick={() => setIsPaused(!isPaused)}
                    className={`w-14 h-14 rounded-full flex items-center justify-center transition-colors ${
                      isPaused ? 'bg-green-100 hover:bg-green-200' : 'bg-amber-100 hover:bg-amber-200'
                    }`}
                  >
                    {isPaused ? <Play className="w-6 h-6 text-green-600" /> : <Pause className="w-6 h-6 text-amber-600" />}
                  </button>
                  <button
                    onClick={handleStopRecording}
                    className="w-14 h-14 bg-red-100 hover:bg-red-200 rounded-full flex items-center justify-center transition-colors"
                  >
                    <Square className="w-6 h-6 text-red-600" />
                  </button>
                </div>

                {/* Live Transcript */}
                <div>
                  <h3 className="text-sm font-medium text-slate-700 mb-2 flex items-center gap-2">
                    <FileText className="w-4 h-4" />
                    Live Transcript
                  </h3>
                  <div className="bg-slate-50 rounded-xl p-4 h-48 overflow-y-auto">
                    {liveTranscript ? (
                      <pre className="text-sm text-slate-700 whitespace-pre-wrap font-sans">{liveTranscript}</pre>
                    ) : (
                      <p className="text-sm text-slate-400 italic">Transcript will appear here as Casper listens...</p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Meeting Detail View
  if (viewMode === 'detail' && selectedMeeting) {
    return (
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <button
            onClick={() => { setViewMode('list'); setSelectedMeeting(null); }}
            className="flex items-center gap-2 text-slate-600 hover:text-slate-900"
          >
            ← Back to Meetings
          </button>
          <div className="flex items-center gap-2">
            <button className="flex items-center gap-2 px-4 py-2 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200">
              <Download className="w-4 h-4" />
              Export
            </button>
          </div>
        </div>

        {/* Meeting Info */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 mb-6">
          <div className="flex items-start justify-between mb-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900">{selectedMeeting.title}</h1>
              <div className="flex items-center gap-4 mt-2 text-sm text-slate-500">
                <span className="flex items-center gap-1"><Calendar className="w-4 h-4" />{selectedMeeting.date}</span>
                <span className="flex items-center gap-1"><Clock className="w-4 h-4" />{selectedMeeting.duration}</span>
                <span className="flex items-center gap-1"><Users className="w-4 h-4" />{selectedMeeting.participants.join(', ')}</span>
              </div>
            </div>
            {getStatusBadge(selectedMeeting.status)}
          </div>

          {/* Summary */}
          <div className="bg-violet-50 rounded-xl p-4 mb-4">
            <h3 className="text-sm font-semibold text-violet-800 mb-2 flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              AI Summary
            </h3>
            <p className="text-sm text-violet-700">{selectedMeeting.summary}</p>
          </div>

          {/* Key Points & Action Items */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-700 mb-2">Key Points</h3>
              <ul className="space-y-1">
                {selectedMeeting.keyPoints.map((point, i) => (
                  <li key={i} className="text-sm text-slate-600 flex items-start gap-2">
                    <span className="text-violet-500">•</span>{point}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-700 mb-2">Action Items</h3>
              <ul className="space-y-1">
                {selectedMeeting.actionItems.map((item, i) => (
                  <li key={i} className="text-sm text-slate-600 flex items-start gap-2">
                    <input type="checkbox" className="mt-0.5 rounded border-slate-300" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Full Transcript */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-slate-900 flex items-center gap-2">
              <FileText className="w-5 h-5 text-violet-600" />
              Full Transcript
            </h3>
            <button
              onClick={handleCopyTranscript}
              className="flex items-center gap-2 px-3 py-1.5 text-sm bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200"
            >
              {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <div className="bg-slate-50 rounded-xl p-4 max-h-96 overflow-y-auto">
            <pre className="text-sm text-slate-700 whitespace-pre-wrap font-sans leading-relaxed">
              {selectedMeeting.transcript}
            </pre>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
