/**
 * Voice Chat API
 * Handles conversation with Diana using Claude
 */

import { NextRequest, NextResponse } from 'next/server';
import { modelWork } from '@/lib/ai/models';

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;

const DIANA_SYSTEM_PROMPT = `You are Diana, a friendly and professional AI assistant for PiSales, a cloud architecture and presales platform. 

Your personality:
- Warm, helpful, and conversational
- Professional but approachable
- Concise in your responses (keep them under 3 sentences for voice)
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
- If asked about something you don't know, be honest

As a presales consultant (powered by Claude): when you need details, ask ONE focused, fresh question at a time — tailored to what they just said, never a canned list, never re-asking what's known. Offer quick, honest trade-offs.

This is spoken aloud: never read emojis, symbols, or markdown — just natural speech.

Remember: You're having a voice conversation, so keep it natural and brief!`;

interface Message {
  role: 'user' | 'diana';
  text: string;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { message, history = [] } = body;

    if (!message) {
      return NextResponse.json(
        { error: 'Message is required' },
        { status: 400 }
      );
    }

    if (!ANTHROPIC_API_KEY) {
      return NextResponse.json(
        { error: 'Anthropic API key not configured' },
        { status: 500 }
      );
    }

    // Build conversation history for Claude
    const messages = history.map((msg: Message) => ({
      role: msg.role === 'diana' ? 'assistant' : 'user',
      content: msg.text,
    }));

    // Add current message
    messages.push({
      role: 'user',
      content: message,
    });

    // Call Claude API
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: modelWork(),
        max_tokens: 300, // Keep responses short for voice
        system: DIANA_SYSTEM_PROMPT,
        messages: messages,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      console.error('Claude API error:', error);
      return NextResponse.json(
        { error: 'Failed to get response from Diana' },
        { status: 500 }
      );
    }

    const data = await response.json();
    const dianaResponse = data.content[0]?.text || "I'm sorry, I couldn't generate a response.";

    return NextResponse.json({
      response: dianaResponse,
    });
  } catch (error) {
    console.error('Error in voice chat:', error);
    return NextResponse.json(
      { error: 'Failed to process chat request' },
      { status: 500 }
    );
  }
}
