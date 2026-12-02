/**
 * Skribby Meeting Bot Integration
 * Handles joining meetings and getting audio streams
 */

import { EventEmitter } from 'events';

export interface SkribbyConfig {
  apiKey: string;
  botName?: string;
}

export interface MeetingSession {
  botId: string;
  meetingUrl: string;
  status: 'joining' | 'joined' | 'leaving' | 'left' | 'error';
  audioStreamUrl?: string;
}

export interface SkribbyWebhookEvent {
  event: 'bot.joined' | 'bot.left' | 'bot.error' | 'audio.ready' | 'participant.joined' | 'participant.left';
  botId: string;
  data?: Record<string, unknown>;
  timestamp: string;
}

export class SkribbyBot extends EventEmitter {
  private apiKey: string;
  private botName: string;
  private baseUrl = 'https://api.skribby.ai/v1';
  private currentSession: MeetingSession | null = null;
  private audioStream: ReadableStream<Uint8Array> | null = null;

  constructor(config: SkribbyConfig) {
    super();
    this.apiKey = config.apiKey;
    this.botName = config.botName || 'Diana - PiSales Assistant';
  }

  /**
   * Join a meeting with the given URL
   */
  async joinMeeting(meetingUrl: string): Promise<MeetingSession> {
    if (this.currentSession && this.currentSession.status === 'joined') {
      throw new Error('Already in a meeting. Leave current meeting first.');
    }

    try {
      const response = await fetch(`${this.baseUrl}/bots`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          meeting_url: meetingUrl,
          bot_name: this.botName,
          recording_mode: 'audio_only',
          real_time_transcription: false, // We use Deepgram instead
          real_time_media: {
            audio: {
              output_enabled: true, // We can send audio to the meeting
              input_enabled: true,  // We receive audio from the meeting
              sample_rate: 16000,
              encoding: 'linear16',
            }
          },
          webhook_url: process.env.NEXT_PUBLIC_APP_URL 
            ? `${process.env.NEXT_PUBLIC_APP_URL}/api/voice/skribby-webhook`
            : undefined,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(`Skribby API error: ${error.message || response.statusText}`);
      }

      const data = await response.json();
      
      this.currentSession = {
        botId: data.bot_id,
        meetingUrl,
        status: 'joining',
      };

      this.emit('joining', this.currentSession);
      return this.currentSession;
    } catch (error) {
      this.emit('error', error);
      throw error;
    }
  }

  /**
   * Leave the current meeting
   */
  async leaveMeeting(): Promise<void> {
    if (!this.currentSession) {
      throw new Error('Not in a meeting');
    }

    try {
      const response = await fetch(`${this.baseUrl}/bots/${this.currentSession.botId}/leave`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
        },
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(`Skribby API error: ${error.message || response.statusText}`);
      }

      this.currentSession.status = 'leaving';
      this.emit('leaving', this.currentSession);
      
      // Clean up
      this.audioStream = null;
    } catch (error) {
      this.emit('error', error);
      throw error;
    }
  }

  /**
   * Get the audio stream from the meeting
   */
  async getAudioStream(): Promise<ReadableStream<Uint8Array> | null> {
    if (!this.currentSession || this.currentSession.status !== 'joined') {
      throw new Error('Not connected to a meeting');
    }

    if (!this.currentSession.audioStreamUrl) {
      throw new Error('Audio stream not ready yet');
    }

    try {
      // Connect to Skribby's WebSocket for real-time audio
      const wsUrl = this.currentSession.audioStreamUrl;
      
      // Create a ReadableStream that wraps the WebSocket
      this.audioStream = new ReadableStream<Uint8Array>({
        start: (controller) => {
          const ws = new WebSocket(wsUrl);
          ws.binaryType = 'arraybuffer';

          ws.onmessage = (event) => {
            if (event.data instanceof ArrayBuffer) {
              controller.enqueue(new Uint8Array(event.data));
              this.emit('audioChunk', new Uint8Array(event.data));
            }
          };

          ws.onerror = (error) => {
            this.emit('error', error);
            controller.error(error);
          };

          ws.onclose = () => {
            controller.close();
            this.emit('audioStreamClosed');
          };
        },
      });

      return this.audioStream;
    } catch (error) {
      this.emit('error', error);
      throw error;
    }
  }

  /**
   * Send audio to the meeting (Diana speaking)
   */
  async sendAudio(audioData: Uint8Array): Promise<void> {
    if (!this.currentSession || this.currentSession.status !== 'joined') {
      throw new Error('Not connected to a meeting');
    }

    try {
      const response = await fetch(`${this.baseUrl}/bots/${this.currentSession.botId}/audio`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/octet-stream',
        },
        body: audioData,
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(`Failed to send audio: ${error.message || response.statusText}`);
      }
    } catch (error) {
      this.emit('error', error);
      throw error;
    }
  }

  /**
   * Handle webhook events from Skribby
   */
  handleWebhook(event: SkribbyWebhookEvent): void {
    if (!this.currentSession || this.currentSession.botId !== event.botId) {
      return;
    }

    switch (event.event) {
      case 'bot.joined': {
        this.currentSession.status = 'joined';
        const joinedUrl = event.data?.audio_stream_url as string | undefined;
        if (joinedUrl) this.currentSession.audioStreamUrl = joinedUrl;
        this.emit('joined', this.currentSession);
        break;
      }

      case 'bot.left':
        this.currentSession.status = 'left';
        this.emit('left', this.currentSession);
        this.currentSession = null;
        break;

      case 'bot.error':
        this.currentSession.status = 'error';
        this.emit('error', new Error((event.data?.message as string) || 'Unknown error'));
        break;

      case 'audio.ready': {
        const readyUrl = event.data?.audio_stream_url as string | undefined;
        if (readyUrl) this.currentSession.audioStreamUrl = readyUrl;
        this.emit('audioReady', this.currentSession.audioStreamUrl);
        break;
      }

      case 'participant.joined':
        this.emit('participantJoined', event.data);
        break;

      case 'participant.left':
        this.emit('participantLeft', event.data);
        break;
    }
  }

  /**
   * Get current session info
   */
  getSession(): MeetingSession | null {
    return this.currentSession;
  }

  /**
   * Check if currently in a meeting
   */
  isInMeeting(): boolean {
    return this.currentSession?.status === 'joined';
  }
}

// Singleton instance
let skribbyInstance: SkribbyBot | null = null;

export function getSkribbyBot(): SkribbyBot {
  if (!skribbyInstance) {
    const apiKey = process.env.SKRIBBY_API_KEY;
    if (!apiKey) {
      throw new Error('SKRIBBY_API_KEY environment variable is not set');
    }
    skribbyInstance = new SkribbyBot({ apiKey });
  }
  return skribbyInstance;
}
