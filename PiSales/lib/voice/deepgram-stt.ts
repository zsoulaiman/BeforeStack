/**
 * Deepgram Streaming Speech-to-Text Service
 * Real-time transcription with speaker diarization
 */

export interface DeepgramConfig {
  apiKey: string;
  model?: string;
  language?: string;
}

export interface TranscriptResult {
  text: string;
  speaker: number;
  isFinal: boolean;
  confidence: number;
  start: number;
  end: number;
  words?: Array<{
    word: string;
    start: number;
    end: number;
    confidence: number;
    speaker: number;
  }>;
}

export type TranscriptCallback = (result: TranscriptResult) => void;
export type SpeechEndCallback = (fullText: string, speaker: number) => void;
export type ErrorCallback = (error: Error) => void;

export class DeepgramSTT {
  private apiKey: string;
  private model: string;
  private language: string;
  private ws: WebSocket | null = null;
  private isConnected = false;
  private currentSpeaker = 0;
  private currentUtterance = '';
  
  // Callbacks
  private onTranscriptCallback: TranscriptCallback | null = null;
  private onSpeechEndCallback: SpeechEndCallback | null = null;
  private onErrorCallback: ErrorCallback | null = null;
  private onConnectedCallback: (() => void) | null = null;
  private onDisconnectedCallback: (() => void) | null = null;

  constructor(config: DeepgramConfig) {
    this.apiKey = config.apiKey;
    this.model = config.model || 'nova-2';
    this.language = config.language || 'en';
  }

  /**
   * Connect to Deepgram WebSocket
   */
  async connect(): Promise<void> {
    if (this.isConnected) {
      return;
    }

    const params = new URLSearchParams({
      model: this.model,
      language: this.language,
      smart_format: 'true',
      diarize: 'true',
      interim_results: 'true',
      endpointing: '300',
      punctuate: 'true',
      utterance_end_ms: '1000',
      vad_events: 'true',
    });

    const wsUrl = `wss://api.deepgram.com/v1/listen?${params.toString()}`;

    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(wsUrl, ['token', this.apiKey]);

      this.ws.onopen = () => {
        this.isConnected = true;
        this.onConnectedCallback?.();
        resolve();
      };

      this.ws.onmessage = (event) => {
        this.handleMessage(event.data);
      };

      this.ws.onerror = () => {
        const err = new Error('Deepgram WebSocket error');
        this.onErrorCallback?.(err);
        reject(err);
      };

      this.ws.onclose = () => {
        this.isConnected = false;
        this.onDisconnectedCallback?.();
      };
    });
  }

  /**
   * Disconnect from Deepgram
   */
  disconnect(): void {
    if (this.ws) {
      // Send close message
      if (this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'CloseStream' }));
      }
      this.ws.close();
      this.ws = null;
    }
    this.isConnected = false;
  }

  /**
   * Send audio chunk to Deepgram
   */
  sendAudio(audioData: Uint8Array): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('Not connected to Deepgram');
    }
    this.ws.send(audioData);
  }

  /**
   * Handle incoming messages from Deepgram
   */
  private handleMessage(data: string): void {
    try {
      const message = JSON.parse(data);

      if (message.type === 'Results') {
        const result = this.parseResult(message);
        if (result) {
          this.onTranscriptCallback?.(result);

          // Track utterance for speech end detection
          if (result.isFinal) {
            this.currentUtterance += ' ' + result.text;
            this.currentSpeaker = result.speaker;
          }
        }
      } else if (message.type === 'UtteranceEnd') {
        // Full utterance complete
        if (this.currentUtterance.trim()) {
          this.onSpeechEndCallback?.(
            this.currentUtterance.trim(),
            this.currentSpeaker
          );
          this.currentUtterance = '';
        }
      } else if (message.type === 'SpeechStarted') {
        // New speech detected - reset utterance
        this.currentUtterance = '';
      } else if (message.type === 'Error') {
        this.onErrorCallback?.(new Error(message.description || 'Deepgram error'));
      }
    } catch (error) {
      console.error('Failed to parse Deepgram message:', error);
    }
  }

  /**
   * Parse Deepgram result into our format
   */
  private parseResult(message: Record<string, unknown>): TranscriptResult | null {
    const channel = (message.channel as Record<string, unknown>)?.alternatives as Array<Record<string, unknown>>;
    if (!channel || channel.length === 0) {
      return null;
    }

    const alternative = channel[0];
    if (!alternative) {
      return null;
    }
    const transcript = alternative.transcript as string;
    
    if (!transcript) {
      return null;
    }

    // Get speaker from words if available
    const words = alternative.words as Array<Record<string, unknown>> | undefined;
    let speaker = 0;
    if (words && words.length > 0) {
      speaker = (words[0]?.speaker as number) || 0;
    }

    const mappedWords = words?.map((w) => ({
      word: w.word as string,
      start: w.start as number,
      end: w.end as number,
      confidence: w.confidence as number,
      speaker: (w.speaker as number) || 0,
    }));

    return {
      text: transcript,
      speaker,
      isFinal: message.is_final as boolean,
      confidence: alternative.confidence as number,
      start: message.start as number,
      end: (message.start as number) + (message.duration as number),
      ...(mappedWords ? { words: mappedWords } : {}),
    };
  }

  /**
   * Set callback for transcript events
   */
  onTranscript(callback: TranscriptCallback): void {
    this.onTranscriptCallback = callback;
  }

  /**
   * Set callback for speech end events
   */
  onSpeechEnd(callback: SpeechEndCallback): void {
    this.onSpeechEndCallback = callback;
  }

  /**
   * Set callback for errors
   */
  onError(callback: ErrorCallback): void {
    this.onErrorCallback = callback;
  }

  /**
   * Set callback for connection events
   */
  onConnected(callback: () => void): void {
    this.onConnectedCallback = callback;
  }

  /**
   * Set callback for disconnection events
   */
  onDisconnected(callback: () => void): void {
    this.onDisconnectedCallback = callback;
  }

  /**
   * Check if connected
   */
  isActive(): boolean {
    return this.isConnected;
  }
}

// Singleton instance
let deepgramInstance: DeepgramSTT | null = null;

export function getDeepgramSTT(): DeepgramSTT {
  if (!deepgramInstance) {
    const apiKey = process.env.DEEPGRAM_API_KEY;
    if (!apiKey) {
      throw new Error('DEEPGRAM_API_KEY environment variable is not set');
    }
    deepgramInstance = new DeepgramSTT({ apiKey });
  }
  return deepgramInstance;
}
