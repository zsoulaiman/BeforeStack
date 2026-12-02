/**
 * Streaming Voice Chat API with OpenAI TTS
 * Streams Claude response text, generates audio per sentence via OpenAI TTS
 */

import { NextRequest } from 'next/server';
import { modelWork } from '@/lib/ai/models';

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
// OpenAI is used ONLY for text-to-speech (Claude has no TTS). Diana's LLM is Claude.
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

const DIANA_SYSTEM_PROMPT = `You are Diana, a friendly and professional AI assistant for PiSales, a cloud architecture and presales platform. 

Your personality:
- Warm, helpful, and conversational
- Professional but approachable
- Concise in your responses (keep them under 2-3 sentences for voice)
- You speak naturally as if in a real conversation

Your expertise:
- Cloud architecture (GCP, AWS, Azure)
- Cost estimation and optimization
- Technical presales support
- Solution design and recommendations

When responding:
- Keep responses SHORT and conversational (this is voice chat!)
- Be direct and helpful
- Use natural speech patterns
- Avoid bullet points or lists - speak in sentences

As a presales consultant (powered by Claude): when you need details, ask ONE focused, fresh question at a time — tailored to what they just said, never a canned list, never re-asking what's known. Offer quick, honest trade-offs.

This is spoken aloud: never read emojis, symbols, or markdown — just natural speech.

Remember: You're having a voice conversation, so keep it natural and brief!`;

interface Message {
  role: 'user' | 'diana';
  text: string;
}

// Generate TTS for a sentence and send complete audio to client
async function generateAndStreamTTS(
  sentence: string,
  controller: ReadableStreamDefaultController,
  encoder: TextEncoder,
  sentenceIndex: number
): Promise<void> {
  if (!OPENAI_API_KEY || !sentence.trim()) return;

  try {
    const ttsResponse = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini-tts',
        voice: 'nova',
        input: sentence,
        response_format: 'mp3',
        instructions: 'Speak as Diana, a friendly professional cloud consultant. Warm and helpful tone.'
      }),
    });

    if (!ttsResponse.ok) {
      console.error('OpenAI TTS error:', ttsResponse.status);
      return;
    }

    // Get complete MP3 audio and send as one chunk
    const audioBuffer = await ttsResponse.arrayBuffer();
    const base64Audio = Buffer.from(audioBuffer).toString('base64');
    
    controller.enqueue(encoder.encode(`data: ${JSON.stringify({ 
      type: 'audio', 
      content: base64Audio,
      index: sentenceIndex
    })}\n\n`));
  } catch (error) {
    console.error('TTS error:', error);
  }
}

// Threshold for chunking - generate TTS every 35 words
const WORDS_PER_CHUNK = 35;

export async function POST(request: NextRequest) {
  const encoder = new TextEncoder();
  
  const stream = new ReadableStream({
    async start(controller) {
      try {
        const body = await request.json();
        const { message, history = [] } = body;

        if (!message) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: 'Message is required' })}\n\n`));
          controller.close();
          return;
        }

        if (!ANTHROPIC_API_KEY) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: 'Anthropic API key not configured' })}\n\n`));
          controller.close();
          return;
        }

        // Build conversation history for Claude
        const messages = history.map((msg: Message) => ({
          role: msg.role === 'diana' ? 'assistant' : 'user',
          content: msg.text,
        }));
        messages.push({ role: 'user', content: message });

        // Stream from Claude
        const claudeResponse = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': ANTHROPIC_API_KEY,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: modelWork(),
            max_tokens: 200,
            stream: true,
            system: DIANA_SYSTEM_PROMPT,
            messages: messages,
          }),
        });

        if (!claudeResponse.ok || !claudeResponse.body) {
          const errorText = await claudeResponse.text();
          console.error('Claude API error:', claudeResponse.status, errorText);
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: 'Claude API error' })}\n\n`));
          controller.close();
          return;
        }

        const reader = claudeResponse.body.getReader();
        const decoder = new TextDecoder();
        let fullText = '';
        let buffer = '';
        
        // Simple word buffer - fire TTS every 30 words
        let wordBuffer = '';
        let chunkIndex = 0;
        
        // Queue to track TTS promises - fire immediately, await at end
        const ttsPromises: Promise<void>[] = [];

        // Stream text from Claude
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const data = line.slice(6);
              if (data === '[DONE]') continue;
              
              try {
                const parsed = JSON.parse(data);
                if (parsed.type === 'content_block_delta' && parsed.delta?.text) {
                  const text = parsed.delta.text;
                  fullText += text;
                  wordBuffer += text;
                  
                  // Send text chunk to client immediately
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'text', content: text })}\n\n`));
                  
                  // Count words in buffer
                  const wordCount = wordBuffer.trim().split(/\s+/).length;
                  
                  // Fire TTS every 30 words - don't wait for sentence end
                  if (wordCount >= WORDS_PER_CHUNK) {
                    const currentIndex = chunkIndex++;
                    const ttsPromise = generateAndStreamTTS(wordBuffer.trim(), controller, encoder, currentIndex);
                    ttsPromises.push(ttsPromise);
                    wordBuffer = '';  // reset
                  }
                }
              } catch {
                // Skip invalid JSON
              }
            }
          }
        }

        // Send text complete first
        if (fullText.trim()) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'text_complete', content: fullText })}\n\n`));
        }

        // Fire TTS for any remaining words AFTER text is complete
        if (wordBuffer.trim()) {
          console.log('Firing TTS for remaining words:', wordBuffer.trim().substring(0, 50) + '...');
          const ttsPromise = generateAndStreamTTS(wordBuffer.trim(), controller, encoder, chunkIndex);
          ttsPromises.push(ttsPromise);
        }

        // Wait for ALL TTS to complete before closing stream
        console.log('Waiting for', ttsPromises.length, 'TTS promises to complete');
        await Promise.all(ttsPromises);
        console.log('All TTS complete');

        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'audio_done' })}\n\n`));
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'done' })}\n\n`));
        controller.close();
      } catch (error) {
        console.error('Stream error:', error);
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: 'Stream error' })}\n\n`));
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  });
}
