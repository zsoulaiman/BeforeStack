"use client";

import { useState, useRef, useEffect } from 'react';
import { Mic, MicOff, Volume2, VolumeX, Loader2, Square, Send, Video, VideoOff, Users, Phone, PhoneOff, MessageSquare, Sparkles, Bot } from 'lucide-react';

type DianaState = 'IDLE' | 'RECORDING' | 'PROCESSING' | 'THINKING' | 'SPEAKING';

interface Message {
  role: 'user' | 'diana';
  text: string;
  timestamp: number;
}

export default function VoiceChatPage() {
  const [dianaState, setDianaState] = useState<DianaState>('IDLE');
  const [isMuted, setIsMuted] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [currentDianaText, setCurrentDianaText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [textInput, setTextInput] = useState('');
  
  // Google Meet integration
  const [meetUrl, setMeetUrl] = useState('');
  const [meetBotId, setMeetBotId] = useState<string | null>(null);
  const [meetStatus, setMeetStatus] = useState<'idle' | 'joining' | 'joined' | 'error'>('idle');
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioQueueRef = useRef<AudioBuffer[]>([]);
  const isPlayingRef = useRef(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  
  // Audio buffer settings to prevent micro-gaps
  const BUFFER_THRESHOLD = 2;
  const bufferedChunksRef = useRef(0);
  const playbackStartedRef = useRef(false);
  
  // PCM byte buffer for handling unaligned chunks
  const pcmByteBufferRef = useRef<number[]>([]);
  
  // MP3 audio queue for sentence-by-sentence playback
  const mp3QueueRef = useRef<string[]>([]);
  const mp3PlayingRef = useRef(false);

  // Initialize AudioContext
  useEffect(() => {
    return () => {
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, []);

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, currentDianaText]);

  // Play audio queue
  const playNextInQueue = async () => {
    if (isPlayingRef.current || audioQueueRef.current.length === 0) return;
    
    isPlayingRef.current = true;
    const buffer = audioQueueRef.current.shift();
    
    if (buffer && audioContextRef.current) {
      const source = audioContextRef.current.createBufferSource();
      source.buffer = buffer;
      source.connect(audioContextRef.current.destination);
      
      source.onended = () => {
        isPlayingRef.current = false;
        if (audioQueueRef.current.length > 0) {
          playNextInQueue();
        } else if (dianaState === 'SPEAKING') {
          // Check if we're done
          setTimeout(() => {
            if (audioQueueRef.current.length === 0) {
              setDianaState('IDLE');
            }
          }, 100);
        }
      };
      
      source.start();
    } else {
      isPlayingRef.current = false;
    }
  };

  // Play MP3 audio queue sequentially
  const playNextMp3 = () => {
    if (mp3PlayingRef.current || mp3QueueRef.current.length === 0) return;
    
    mp3PlayingRef.current = true;
    const audioData = mp3QueueRef.current.shift();
    
    if (audioData) {
      const audio = new Audio(audioData);
      audio.onended = () => {
        mp3PlayingRef.current = false;
        if (mp3QueueRef.current.length > 0) {
          playNextMp3();
        } else {
          // All audio finished
          setDianaState('IDLE');
        }
      };
      audio.onerror = () => {
        mp3PlayingRef.current = false;
        playNextMp3(); // Try next one
      };
      audio.play().catch(() => {
        mp3PlayingRef.current = false;
        playNextMp3();
      });
    } else {
      mp3PlayingRef.current = false;
    }
  };

  // Decode and queue audio chunk (PCM data)
  const queueAudioChunk = async (base64Data: string) => {
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new AudioContext({ sampleRate: 24000 });
      }
      
      // Decode base64 to bytes and add to buffer
      const binaryString = atob(base64Data);
      for (let i = 0; i < binaryString.length; i++) {
        pcmByteBufferRef.current.push(binaryString.charCodeAt(i));
      }
      
      // Process only complete Int16 samples (2 bytes each)
      const completeBytes = Math.floor(pcmByteBufferRef.current.length / 2) * 2;
      if (completeBytes < 2) return; // Need at least one sample
      
      // Extract complete samples
      const bytesToProcess = pcmByteBufferRef.current.splice(0, completeBytes);
      const bytes = new Uint8Array(bytesToProcess);
      
      // Convert PCM S16LE to AudioBuffer
      const pcmData = new Int16Array(bytes.buffer);
      const floatData = new Float32Array(pcmData.length);
      for (let i = 0; i < pcmData.length; i++) {
        floatData[i] = pcmData[i] / 32768.0;
      }
      
      const audioBuffer = audioContextRef.current.createBuffer(1, floatData.length, 24000);
      audioBuffer.getChannelData(0).set(floatData);
      
      audioQueueRef.current.push(audioBuffer);
      
      // Only auto-start if playback has already been initiated (after buffer threshold)
      if (playbackStartedRef.current && !isPlayingRef.current) {
        playNextInQueue();
      }
    } catch (e) {
      console.error('Error decoding audio:', e);
    }
  };

  // Start recording
  const startRecording = async () => {
    try {
      setError(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm;codecs=opus'
      });
      
      audioChunksRef.current = [];
      
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };
      
      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach(track => track.stop());
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        await processRecording(audioBlob);
      };
      
      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.start(100);
      setDianaState('RECORDING');
    } catch (err) {
      console.error('Error starting recording:', err);
      setError('Could not access microphone. Please allow microphone access.');
    }
  };

  // Stop recording
  const stopRecording = () => {
    if (mediaRecorderRef.current && dianaState === 'RECORDING') {
      mediaRecorderRef.current.stop();
      setDianaState('PROCESSING');
    }
  };

  // Process the recorded audio
  const processRecording = async (audioBlob: Blob) => {
    try {
      const formData = new FormData();
      formData.append('audio', audioBlob, 'recording.webm');
      
      const response = await fetch('/api/voice/transcribe', {
        method: 'POST',
        body: formData,
      });
      
      if (!response.ok) {
        throw new Error('Failed to transcribe audio');
      }
      
      const data = await response.json();
      const transcript = data.transcript;
      
      if (transcript && transcript.trim()) {
        await handleUserMessage(transcript.trim());
      } else {
        setError('Could not understand. Please try again.');
        setDianaState('IDLE');
      }
    } catch (err) {
      console.error('Error processing recording:', err);
      setError('Failed to process your speech. Please try again.');
      setDianaState('IDLE');
    }
  };

  // Handle user message
  const handleUserMessage = async (text: string) => {
    const userMessage: Message = {
      role: 'user',
      text: text,
      timestamp: Date.now(),
    };
    setMessages(prev => [...prev, userMessage]);
    await generateDianaResponse(text);
  };

  // Generate Diana's response with streaming audio
  const generateDianaResponse = async (userText: string) => {
    setDianaState('THINKING');
    setCurrentDianaText('');
    audioQueueRef.current = [];
    isPlayingRef.current = false;
    // Reset buffer state for new response
    bufferedChunksRef.current = 0;
    playbackStartedRef.current = false;
    pcmByteBufferRef.current = [];
    // Reset MP3 queue
    mp3QueueRef.current = [];
    mp3PlayingRef.current = false;

    try {
      // Use streaming API with WebSocket audio
      const response = await fetch('/api/voice/stream-speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userText,
          history: messages.slice(-6),
        }),
      });

      if (!response.ok || !response.body) {
        throw new Error('Failed to get response');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let fullText = '';
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              
              if (data.type === 'text') {
                fullText += data.content;
                setCurrentDianaText(fullText);
                setDianaState('SPEAKING');
              } else if (data.type === 'audio_chunk') {
                // Stream PCM audio chunks with buffering to prevent micro-gaps
                if (!isMuted && data.content) {
                  await queueAudioChunk(data.content);
                  bufferedChunksRef.current++;
                  
                  // Start playback after buffering threshold reached
                  if (!playbackStartedRef.current && bufferedChunksRef.current >= BUFFER_THRESHOLD) {
                    playbackStartedRef.current = true;
                    playNextInQueue();
                  }
                }
              } else if (data.type === 'audio') {
                // Queue MP3 audio for sequential playback
                if (!isMuted && data.content) {
                  const audioData = `data:audio/mp3;base64,${data.content}`;
                  mp3QueueRef.current.push(audioData);
                  
                  // Start playback if not already playing
                  if (!mp3PlayingRef.current) {
                    playNextMp3();
                  }
                }
              } else if (data.type === 'audio_done') {
                // WebSocket audio stream complete - wait for queue to finish
                // State will be set to IDLE when queue empties
              } else if (data.type === 'done') {
                if (fullText.trim()) {
                  const dianaMessage: Message = {
                    role: 'diana',
                    text: fullText,
                    timestamp: Date.now(),
                  };
                  setMessages(prev => [...prev, dianaMessage]);
                  setCurrentDianaText('');
                }
                // Wait for audio to finish
                if (audioQueueRef.current.length === 0 && !isPlayingRef.current) {
                  setDianaState('IDLE');
                }
              } else if (data.error) {
                throw new Error(data.error);
              }
            } catch (e) {
              // Skip invalid JSON
            }
          }
        }
      }
    } catch (err) {
      console.error('Error generating response:', err);
      setError('Failed to generate response. Please try again.');
      setDianaState('IDLE');
    }
  };

  // Stop Diana
  const stopDiana = () => {
    audioQueueRef.current = [];
    isPlayingRef.current = false;
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    setDianaState('IDLE');
    setCurrentDianaText('');
  };

  // Toggle mute
  const toggleMute = () => {
    if (!isMuted && dianaState === 'SPEAKING') {
      stopDiana();
    }
    setIsMuted(!isMuted);
  };

  // Handle text submit
  const handleTextSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (textInput.trim() && dianaState === 'IDLE') {
      const text = textInput.trim();
      setTextInput('');
      await handleUserMessage(text);
    }
  };

  // Join Google Meet with Diana
  const joinGoogleMeet = async () => {
    if (!meetUrl.trim()) return;
    
    // Validate Google Meet URL
    if (!meetUrl.includes('meet.google.com')) {
      setError('Please enter a valid Google Meet URL');
      return;
    }
    
    setMeetStatus('joining');
    setError(null);
    
    try {
      const response = await fetch('/api/voice/recall-join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ meetingUrl: meetUrl }),
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Failed to join meeting');
      }
      
      setMeetBotId(data.botId);
      setMeetStatus('joined');
    } catch (err) {
      console.error('Failed to join meeting:', err);
      setError(err instanceof Error ? err.message : 'Failed to join meeting');
      setMeetStatus('error');
    }
  };

  // Toggle recording
  const toggleRecording = () => {
    if (dianaState === 'RECORDING') {
      stopRecording();
    } else if (dianaState === 'IDLE') {
      startRecording();
    }
  };

  return (
    <div className="h-[calc(100vh-120px)] flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <div className="w-12 h-12 bg-gradient-to-br from-amber-500 to-orange-600 rounded-xl flex items-center justify-center shadow-lg">
          <Mic className="w-6 h-6 text-white" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Voice Chat with Diana</h1>
          <p className="text-slate-500">Talk directly to Diana AI for real-time assistance</p>
        </div>
      </div>

      {/* Status Bar */}
      <div className="bg-gradient-to-r from-amber-500 to-orange-600 rounded-2xl px-6 py-4 mb-6 shadow-lg">
        <div className="flex items-center gap-3">
          <div className={`w-3 h-3 rounded-full ${
            dianaState === 'IDLE' ? 'bg-green-400' :
            dianaState === 'RECORDING' ? 'bg-red-400 animate-pulse' :
            'bg-amber-300 animate-pulse'
          }`} />
          <span className="text-white font-medium">
            {dianaState === 'IDLE' && 'Ready to Connect'}
            {dianaState === 'RECORDING' && 'Recording...'}
            {dianaState === 'PROCESSING' && 'Processing...'}
            {dianaState === 'THINKING' && 'Diana is thinking...'}
            {dianaState === 'SPEAKING' && 'Diana is speaking...'}
          </span>
        </div>
      </div>

      {/* Main Voice Interface */}
      <div className="flex-1 bg-white rounded-3xl shadow-sm border border-slate-200 p-8 mb-6 flex flex-col items-center justify-center">
        {/* Diana Avatar */}
        <div className="w-32 h-32 bg-slate-200 rounded-full flex items-center justify-center mb-6">
          <Bot className="w-16 h-16 text-white" />
        </div>
        
        <p className="text-slate-600 text-center mb-8">
          Click the call button to start talking with Diana
        </p>

        {/* Control Buttons */}
        <div className="flex items-center gap-6">
          <button
            onClick={toggleMute}
            className={`p-4 rounded-full transition-all ${
              isMuted ? 'bg-red-100 text-red-600' : 'bg-slate-100 text-slate-400 hover:bg-slate-200'
            }`}
            title={isMuted ? 'Unmute Diana' : 'Mute Diana'}
          >
            {isMuted ? <VolumeX className="w-6 h-6" /> : <Volume2 className="w-6 h-6" />}
          </button>

          <button
            onClick={toggleRecording}
            disabled={dianaState !== 'IDLE' && dianaState !== 'RECORDING'}
            className={`p-6 rounded-full transition-all transform hover:scale-105 shadow-lg ${
              dianaState === 'RECORDING'
                ? 'bg-red-500 text-white shadow-red-500/30 animate-pulse'
                : 'bg-gradient-to-br from-green-400 to-emerald-500 text-white shadow-green-500/30 hover:from-green-500 hover:to-emerald-600'
            } ${(dianaState !== 'IDLE' && dianaState !== 'RECORDING') ? 'opacity-50 cursor-not-allowed' : ''}`}
          >
            {dianaState === 'RECORDING' ? <PhoneOff className="w-8 h-8" /> : <Phone className="w-8 h-8" />}
          </button>

          <button
            onClick={stopDiana}
            disabled={dianaState !== 'SPEAKING'}
            className={`p-4 rounded-full transition-all ${
              dianaState === 'SPEAKING' ? 'bg-slate-200 text-slate-600 hover:bg-slate-300' : 'bg-slate-100 text-slate-300 cursor-not-allowed'
            }`}
            title="Stop Diana"
          >
            <Square className="w-6 h-6" />
          </button>
        </div>

        {/* Status Text */}
        <p className="text-sm text-slate-400 mt-6">
          {dianaState === 'IDLE' && 'Click the microphone to start'}
          {dianaState === 'RECORDING' && 'Recording... Click again to send'}
          {dianaState === 'PROCESSING' && 'Processing your speech...'}
          {dianaState === 'THINKING' && 'Diana is thinking...'}
          {dianaState === 'SPEAKING' && 'Diana is speaking...'}
        </p>

        {/* Error */}
        {error && (
          <div className="mt-4 bg-red-50 border border-red-200 rounded-lg px-4 py-2">
            <p className="text-red-600 text-sm">{error}</p>
            <button onClick={() => setError(null)} className="text-red-500 text-xs underline mt-1">Dismiss</button>
          </div>
        )}
      </div>

      {/* Feature Cards */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="w-10 h-10 bg-amber-100 rounded-xl flex items-center justify-center mb-3">
            <Mic className="w-5 h-5 text-amber-600" />
          </div>
          <h3 className="font-semibold text-slate-800 mb-1">Natural Conversation</h3>
          <p className="text-sm text-slate-500">Speak naturally and Diana will understand your context</p>
        </div>
        
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="w-10 h-10 bg-orange-100 rounded-xl flex items-center justify-center mb-3">
            <Sparkles className="w-5 h-5 text-orange-600" />
          </div>
          <h3 className="font-semibold text-slate-800 mb-1">Real-time Insights</h3>
          <p className="text-sm text-slate-500">Get instant answers and recommendations</p>
        </div>
        
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="w-10 h-10 bg-slate-100 rounded-xl flex items-center justify-center mb-3">
            <MessageSquare className="w-5 h-5 text-slate-600" />
          </div>
          <h3 className="font-semibold text-slate-800 mb-1">Full Transcript</h3>
          <p className="text-sm text-slate-500">All conversations are saved for reference</p>
        </div>
      </div>

      {/* Text Input */}
      <form onSubmit={handleTextSubmit} className="flex gap-3">
        <input
          type="text"
          value={textInput}
          onChange={(e) => setTextInput(e.target.value)}
          placeholder="Or type your message..."
          className="flex-1 px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent"
          disabled={dianaState !== 'IDLE'}
        />
        <button
          type="submit"
          disabled={dianaState !== 'IDLE' || !textInput.trim()}
          className="px-5 py-3 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-xl text-sm font-medium hover:from-amber-600 hover:to-orange-600 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 shadow-md"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>

      {/* Hidden: Google Meet Integration - keeping for functionality */}
      <div className="hidden">
        <input
          type="text"
          value={meetUrl}
          onChange={(e) => setMeetUrl(e.target.value)}
        />
        <button onClick={joinGoogleMeet}>
          {meetStatus === 'joining' && <Loader2 className="w-4 h-4 animate-spin" />}
          {meetStatus === 'joined' && <Users className="w-4 h-4" />}
          {meetStatus === 'idle' && <Video className="w-4 h-4" />}
          {meetStatus === 'error' && <VideoOff className="w-4 h-4" />}
        </button>
      </div>

      {/* Conversation History - shown when there are messages */}
      {(messages.length > 0 || currentDianaText) && (
        <div className="fixed bottom-24 right-6 w-96 max-h-80 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-50">
          <div className="bg-gradient-to-r from-amber-500 to-orange-600 px-4 py-3">
            <h3 className="text-white font-semibold text-sm">Conversation</h3>
          </div>
          <div className="p-4 max-h-64 overflow-y-auto space-y-3">
            {messages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === 'diana' ? 'justify-start' : 'justify-end'}`}>
                <div className={`max-w-[80%] px-3 py-2 rounded-xl text-sm ${
                  msg.role === 'diana'
                    ? 'bg-slate-100 text-slate-800'
                    : 'bg-amber-500 text-white'
                }`}>
                  {msg.text}
                </div>
              </div>
            ))}
            {currentDianaText && (
              <div className="flex justify-start">
                <div className="max-w-[80%] px-3 py-2 rounded-xl text-sm bg-slate-100 text-slate-800">
                  {currentDianaText}
                  {dianaState === 'SPEAKING' && <span className="ml-1 animate-pulse">...</span>}
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>
      )}
    </div>
  );
}
