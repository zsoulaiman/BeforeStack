/**
 * Cartesia Streaming Text-to-Speech Service
 * Real-time voice synthesis for Diana
 */

export interface CartesiaConfig {
  apiKey: string;
  voiceId: string;
}

export interface TTSOptions {
  speed?: number;
  emotion?: string;
}

export type AudioChunkCallback = (audioData: Uint8Array) => void;
export type SpeakingStartCallback = () => void;
export type SpeakingEndCallback = () => void;
export type ErrorCallback = (error: Error) => void;

export class CartesiaTTS {
  private apiKey: string;
  private voiceId: string;
  private ws: WebSocket | null = null;
  private isConnected = false;
  private isSpeaking = false;
  private shouldStop = false;
  private currentRequestId: string | null = null;
  
  // Callbacks
  private onAudioChunkCallback: AudioChunkCallback | null = null;
  private onSpeakingStartCallback: SpeakingStartCallback | null = null;
  private onSpeakingEndCallback: SpeakingEndCallback | null = null;
  private onErrorCallback: ErrorCallback | null = null;

  constructor(config: CartesiaConfig) {
    this.apiKey = config.apiKey;
    this.voiceId = config.voiceId;
  }

  /**
   * Connect to Cartesia WebSocket for streaming
   */
  async connect(): Promise<void> {
    if (this.isConnected) {
      return;
    }

    const wsUrl = `wss://api.cartesia.ai/tts/websocket?api_key=${this.apiKey}&cartesia_version=2024-06-10`;

    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(wsUrl);
      this.ws.binaryType = 'arraybuffer';

      this.ws.onopen = () => {
        this.isConnected = true;
        resolve();
      };

      this.ws.onmessage = (event) => {
        this.handleMessage(event);
      };

      this.ws.onerror = () => {
        const err = new Error('Cartesia WebSocket error');
        this.onErrorCallback?.(err);
        reject(err);
      };

      this.ws.onclose = () => {
        this.isConnected = false;
        this.isSpeaking = false;
      };
    });
  }

  /**
   * Disconnect from Cartesia
   */
  disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.isConnected = false;
    this.isSpeaking = false;
  }

  /**
   * Start speaking text (streaming)
   */
  async speak(text: string, options?: TTSOptions): Promise<void> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      await this.connect();
    }

    this.shouldStop = false;
    this.currentRequestId = `req_${Date.now()}`;
    this.isSpeaking = true;
    this.onSpeakingStartCallback?.();

    const message = {
      context_id: this.currentRequestId,
      model_id: 'sonic-english',
      transcript: text,
      voice: {
        mode: 'id',
        id: this.voiceId,
      },
      output_format: {
        container: 'raw',
        encoding: 'pcm_s16le',
        sample_rate: 16000,
      },
      ...(options?.speed && { speed: options.speed }),
    };

    this.ws!.send(JSON.stringify(message));
  }

  /**
   * Stream text token by token (for Claude streaming)
   */
  async streamText(textGenerator: AsyncGenerator<string>): Promise<void> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      await this.connect();
    }

    this.shouldStop = false;
    this.currentRequestId = `req_${Date.now()}`;
    this.isSpeaking = true;
    this.onSpeakingStartCallback?.();

    let buffer = '';
    const sentenceEnders = /[.!?]/;

    for await (const token of textGenerator) {
      if (this.shouldStop) {
        break;
      }

      buffer += token;

      // Send complete sentences for more natural speech
      if (sentenceEnders.test(token)) {
        await this.sendChunk(buffer.trim());
        buffer = '';
      }
    }

    // Send any remaining text
    if (buffer.trim() && !this.shouldStop) {
      await this.sendChunk(buffer.trim());
    }

    // Signal end of stream
    if (!this.shouldStop && this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({
        context_id: this.currentRequestId,
        flush: true,
      }));
    }
  }

  /**
   * Send a text chunk to Cartesia
   */
  private async sendChunk(text: string): Promise<void> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !text) {
      return;
    }

    const message = {
      context_id: this.currentRequestId,
      model_id: 'sonic-english',
      transcript: text,
      voice: {
        mode: 'id',
        id: this.voiceId,
      },
      output_format: {
        container: 'raw',
        encoding: 'pcm_s16le',
        sample_rate: 16000,
      },
      continue: true,
    };

    this.ws.send(JSON.stringify(message));
  }

  /**
   * Stop speaking immediately (interruption)
   */
  stop(): void {
    this.shouldStop = true;
    
    if (this.ws?.readyState === WebSocket.OPEN && this.currentRequestId) {
      // Send cancel message
      this.ws.send(JSON.stringify({
        context_id: this.currentRequestId,
        cancel: true,
      }));
    }

    this.isSpeaking = false;
    this.onSpeakingEndCallback?.();
  }

  /**
   * Handle incoming messages from Cartesia
   */
  private handleMessage(event: MessageEvent): void {
    if (this.shouldStop) {
      return;
    }

    if (event.data instanceof ArrayBuffer) {
      // Binary audio data
      const audioData = new Uint8Array(event.data);
      this.onAudioChunkCallback?.(audioData);
    } else {
      // JSON message
      try {
        const message = JSON.parse(event.data);
        
        if (message.type === 'done') {
          this.isSpeaking = false;
          this.onSpeakingEndCallback?.();
        } else if (message.type === 'error') {
          this.onErrorCallback?.(new Error(message.message || 'Cartesia error'));
          this.isSpeaking = false;
        }
      } catch (error) {
        console.error('Failed to parse Cartesia message:', error);
      }
    }
  }

  /**
   * Set callback for audio chunks
   */
  onAudioChunk(callback: AudioChunkCallback): void {
    this.onAudioChunkCallback = callback;
  }

  /**
   * Set callback for speaking start
   */
  onSpeakingStart(callback: SpeakingStartCallback): void {
    this.onSpeakingStartCallback = callback;
  }

  /**
   * Set callback for speaking end
   */
  onSpeakingEnd(callback: SpeakingEndCallback): void {
    this.onSpeakingEndCallback = callback;
  }

  /**
   * Set callback for errors
   */
  onError(callback: ErrorCallback): void {
    this.onErrorCallback = callback;
  }

  /**
   * Check if currently speaking
   */
  isSpeakingNow(): boolean {
    return this.isSpeaking;
  }

  /**
   * Check if connected
   */
  isActive(): boolean {
    return this.isConnected;
  }
}

// Singleton instance
let cartesiaInstance: CartesiaTTS | null = null;

export function getCartesiaTTS(): CartesiaTTS {
  if (!cartesiaInstance) {
    const apiKey = process.env.CARTESIA_API_KEY;
    const voiceId = process.env.CARTESIA_VOICE_ID;
    
    if (!apiKey) {
      throw new Error('CARTESIA_API_KEY environment variable is not set');
    }
    if (!voiceId) {
      throw new Error('CARTESIA_VOICE_ID environment variable is not set');
    }
    
    cartesiaInstance = new CartesiaTTS({ apiKey, voiceId });
  }
  return cartesiaInstance;
}
