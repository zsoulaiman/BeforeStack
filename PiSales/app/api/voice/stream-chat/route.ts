/**
 * Streaming Voice Chat API
 * Streams Claude response and Cartesia audio together
 */

import { NextRequest } from 'next/server';
import { modelWork } from '@/lib/ai/models';

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const CARTESIA_API_KEY = process.env.CARTESIA_API_KEY;
const CARTESIA_VOICE_ID = process.env.CARTESIA_VOICE_ID;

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

        if (!ANTHROPIC_API_KEY || !CARTESIA_API_KEY || !CARTESIA_VOICE_ID) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: 'API keys not configured' })}\n\n`));
          controller.close();
          return;
        }

        // Build conversation history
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
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: 'Claude API error' })}\n\n`));
          controller.close();
          return;
        }

        // Collect full text first (Cartesia needs complete sentences for natural speech)
        const reader = claudeResponse.body.getReader();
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
              const data = line.slice(6);
              if (data === '[DONE]') continue;
              
              try {
                const parsed = JSON.parse(data);
                if (parsed.type === 'content_block_delta' && parsed.delta?.text) {
                  const text = parsed.delta.text;
                  fullText += text;
                  // Send text chunk to client immediately
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'text', content: text })}\n\n`));
                }
              } catch (e) {
                // Skip invalid JSON
              }
            }
          }
        }

        // Now generate audio for the complete response
        if (fullText.trim()) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'text_complete', content: fullText })}\n\n`));
          
          // Get audio from Cartesia
          const cartesiaResponse = await fetch('https://api.cartesia.ai/tts/bytes', {
            method: 'POST',
            headers: {
              'Cartesia-Version': '2024-06-10',
              'X-API-Key': CARTESIA_API_KEY,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model_id: 'sonic-english',
              transcript: fullText,
              voice: {
                mode: 'id',
                id: CARTESIA_VOICE_ID,
              },
              output_format: {
                container: 'mp3',
                encoding: 'mp3',
                sample_rate: 44100,
              },
            }),
          });

          if (cartesiaResponse.ok) {
            const audioBuffer = await cartesiaResponse.arrayBuffer();
            const base64Audio = Buffer.from(audioBuffer).toString('base64');
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'audio', content: base64Audio })}\n\n`));
          }
        }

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
