"use client";

import { useState, useRef, useEffect, useCallback } from 'react';
import { Mic, MicOff, Loader2, X } from 'lucide-react';

type DianaState = 'IDLE' | 'LISTENING' | 'PROCESSING' | 'THINKING' | 'SPEAKING';

interface Message {
  role: 'user' | 'diana';
  text: string;
  timestamp: number;
}

export default function VoiceChatBubble() {
  const [isActive, setIsActive] = useState(false); // Session active (continuous listening mode)
  const [dianaState, setDianaState] = useState<DianaState>('IDLE');
  const [messages, setMessages] = useState<Message[]>([]);
  const [, setError] = useState<string | null>(null);
  
  // Deepgram-based recording refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const silenceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const isRecordingRef = useRef(false);
  const shouldRestartRef = useRef(false); // Flag to restart after Diana speaks
  
  // MP3 audio queue for playback
  const mp3QueueRef = useRef<string[]>([]);
  const mp3PlayingRef = useRef(false);
  
  const SILENCE_THRESHOLD_MS = 3000; // 2 seconds of silence before processing

  // Clear silence timer
  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  // Forward declaration for startRecording (needed for circular dependency)
  const startRecordingRef = useRef<(() => Promise<void>) | null>(null);

  // Play MP3 audio queue sequentially
  const playNextMp3 = useCallback(() => {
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
          // Diana finished speaking - restart listening if session is active
          setDianaState('IDLE');
          if (shouldRestartRef.current && startRecordingRef.current) {
            setTimeout(() => {
              if (shouldRestartRef.current) {
                startRecordingRef.current?.();
              }
            }, 300); // Small delay before restarting
          }
        }
      };
      audio.onerror = () => {
        mp3PlayingRef.current = false;
        playNextMp3();
      };
      audio.play().catch(() => {
        mp3PlayingRef.current = false;
        playNextMp3();
      });
    } else {
      mp3PlayingRef.current = false;
    }
  }, []);

  // Process transcript and get Diana's response
  const processTranscript = useCallback(async (text: string) => {
    if (!text.trim()) {
      setDianaState('IDLE');
      // Restart listening if session active
      if (shouldRestartRef.current && startRecordingRef.current) {
        setTimeout(() => startRecordingRef.current?.(), 300);
      }
      return;
    }
    
    setDianaState('PROCESSING');
    
    // Add user message
    setMessages(prev => [...prev, {
      role: 'user',
      text: text.trim(),
      timestamp: Date.now()
    }]);
    
    // Generate Diana's response
    setDianaState('THINKING');
    mp3QueueRef.current = [];
    mp3PlayingRef.current = false;

    try {
      const response = await fetch('/api/voice/stream-speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text.trim(),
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
                setDianaState('SPEAKING');
              } else if (data.type === 'audio') {
                // Queue MP3 audio chunk
                mp3QueueRef.current.push(`data:audio/mp3;base64,${data.content}`);
                if (!mp3PlayingRef.current) {
                  playNextMp3();
                }
              } else if (data.type === 'done' || data.type === 'audio_done') {
                // Add to messages
                if (fullText) {
                  setMessages(prev => [...prev, {
                    role: 'diana',
                    text: fullText,
                    timestamp: Date.now()
                  }]);
                }
                // Wait for audio to finish (playNextMp3 will handle restart)
                if (mp3QueueRef.current.length === 0 && !mp3PlayingRef.current) {
                  setDianaState('IDLE');
                  // Restart listening
                  if (shouldRestartRef.current && startRecordingRef.current) {
                    setTimeout(() => startRecordingRef.current?.(), 300);
                  }
                }
              }
            } catch {
              // Ignore parse errors
            }
          }
        }
      }
    } catch (err) {
      console.error('Error generating response:', err);
      setError('Failed to get response');
      setDianaState('IDLE');
      // Still restart listening on error
      if (shouldRestartRef.current && startRecordingRef.current) {
        setTimeout(() => startRecordingRef.current?.(), 500);
      }
    }
  }, [messages, playNextMp3]);

  // Transcribe audio using Deepgram API
  const transcribeAudio = useCallback(async (audioBlob: Blob) => {
    setDianaState('PROCESSING');
    
    try {
      const formData = new FormData();
      formData.append('audio', audioBlob, 'recording.webm');
      
      const response = await fetch('/api/voice/transcribe', {
        method: 'POST',
        body: formData,
      });
      
      if (!response.ok) {
        throw new Error('Transcription failed');
      }
      
      const data = await response.json();
      const transcribedText = data.transcript || '';
      
      if (transcribedText.trim()) {
        await processTranscript(transcribedText);
      } else {
        // No speech detected - restart listening
        setDianaState('IDLE');
        if (shouldRestartRef.current && startRecordingRef.current) {
          setTimeout(() => startRecordingRef.current?.(), 300);
        }
      }
    } catch (err) {
      console.error('Transcription error:', err);
      setError('Transcription failed');
      setDianaState('IDLE');
      // Restart listening on error
      if (shouldRestartRef.current && startRecordingRef.current) {
        setTimeout(() => startRecordingRef.current?.(), 500);
      }
    }
  }, [processTranscript]);

  // Stop recording and process
  const stopRecording = useCallback(() => {
    clearSilenceTimer();
    isRecordingRef.current = false;
    
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    
    // Stop all tracks
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
  }, [clearSilenceTimer]);

  // Start recording with MediaRecorder
  const startRecording = useCallback(async () => {
    if (isRecordingRef.current || dianaState === 'SPEAKING' || dianaState === 'THINKING' || dianaState === 'PROCESSING') {
      return; // Don't start if already recording or Diana is busy
    }
    
    setError(null);
    audioChunksRef.current = [];
    
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          sampleRate: 16000,
        } 
      });
      
      streamRef.current = stream;
      isRecordingRef.current = true;
      
      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported('audio/webm;codecs=opus') 
          ? 'audio/webm;codecs=opus' 
          : 'audio/webm'
      });
      
      mediaRecorderRef.current = mediaRecorder;
      
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };
      
      mediaRecorder.onstop = async () => {
        if (audioChunksRef.current.length > 0) {
          const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
          // Only transcribe if we have meaningful audio (> 1KB)
          if (audioBlob.size > 1000) {
            await transcribeAudio(audioBlob);
          } else {
            // Recording too short - restart listening
            setDianaState('IDLE');
            if (shouldRestartRef.current && startRecordingRef.current) {
              setTimeout(() => startRecordingRef.current?.(), 300);
            }
          }
        } else {
          setDianaState('IDLE');
          if (shouldRestartRef.current && startRecordingRef.current) {
            setTimeout(() => startRecordingRef.current?.(), 300);
          }
        }
        audioChunksRef.current = [];
      };
      
      mediaRecorder.onerror = () => {
        setError('Recording error');
        setDianaState('IDLE');
        isRecordingRef.current = false;
      };
      
      // Start recording
      mediaRecorder.start(100); // Collect data every 100ms
      setDianaState('LISTENING');
      
      // Auto-stop after silence threshold
      silenceTimerRef.current = setTimeout(() => {
        if (isRecordingRef.current) {
          stopRecording();
        }
      }, SILENCE_THRESHOLD_MS);
      
    } catch (err) {
      console.error('Failed to start recording:', err);
      setError('Microphone access denied');
      setDianaState('IDLE');
    }
  }, [dianaState, transcribeAudio, stopRecording]);

  // Store startRecording in ref for circular dependency
  useEffect(() => {
    startRecordingRef.current = startRecording;
  }, [startRecording]);

  // Toggle session (start/stop continuous listening)
  const toggleSession = useCallback(() => {
    if (isActive) {
      // End session
      setIsActive(false);
      shouldRestartRef.current = false;
      stopRecording();
      mp3QueueRef.current = [];
      mp3PlayingRef.current = false;
      setDianaState('IDLE');
      setMessages([]);
      setError(null);
    } else {
      // Start session
      setIsActive(true);
      shouldRestartRef.current = true;
      startRecording();
    }
  }, [isActive, startRecording, stopRecording]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      shouldRestartRef.current = false;
      clearSilenceTimer();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, [clearSilenceTimer]);

  // Determine bubble appearance based on state
  const getBubbleStyle = () => {
    if (!isActive) {
      return 'bg-gradient-to-br from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700';
    }
    switch (dianaState) {
      case 'LISTENING':
        return 'bg-red-500 animate-pulse';
      case 'PROCESSING':
      case 'THINKING':
        return 'bg-amber-500 animate-pulse';
      case 'SPEAKING':
        return 'bg-emerald-500 animate-pulse';
      default:
        return 'bg-green-500';
    }
  };

  const getIcon = () => {
    if (!isActive) {
      return <Mic className="w-6 h-6 text-white" />;
    }
    switch (dianaState) {
      case 'LISTENING':
        return <MicOff className="w-6 h-6 text-white" />;
      case 'PROCESSING':
      case 'THINKING':
        return <Loader2 className="w-6 h-6 text-white animate-spin" />;
      case 'SPEAKING':
        return <Mic className="w-6 h-6 text-white" />;
      default:
        return <Mic className="w-6 h-6 text-white" />;
    }
  };

  return (
    <>
      {/* Main Bubble - Click to start/stop session */}
      <button
        onClick={toggleSession}
        className={`fixed bottom-6 right-6 w-14 h-14 rounded-full shadow-lg z-50 flex items-center justify-center transition-all transform hover:scale-110 ${getBubbleStyle()}`}
        title={isActive ? 'Click to end conversation' : 'Click to talk to Diana'}
      >
        {getIcon()}
      </button>

      {/* Minimal close button when active - no status text */}
      {isActive && (
        <button
          onClick={toggleSession}
          className="fixed bottom-[88px] right-6 z-50 bg-slate-900/80 text-white p-1.5 rounded-full hover:bg-red-600 transition-colors backdrop-blur-sm"
          title="End conversation"
        >
          <X className="w-3 h-3" />
        </button>
      )}
    </>
  );
}
