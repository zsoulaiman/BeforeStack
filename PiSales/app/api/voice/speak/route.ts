/**
 * Text-to-Speech API using Cartesia
 * Converts text to audio using Diana's custom voice
 */

import { NextRequest, NextResponse } from 'next/server';

const CARTESIA_API_KEY = process.env.CARTESIA_API_KEY;
const CARTESIA_VOICE_ID = process.env.CARTESIA_VOICE_ID;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { text } = body;

    if (!text) {
      return NextResponse.json(
        { error: 'Text is required' },
        { status: 400 }
      );
    }

    if (!CARTESIA_API_KEY) {
      return NextResponse.json(
        { error: 'Cartesia API key not configured' },
        { status: 500 }
      );
    }

    if (!CARTESIA_VOICE_ID) {
      return NextResponse.json(
        { error: 'Cartesia voice ID not configured' },
        { status: 500 }
      );
    }

    // Call Cartesia TTS API
    const response = await fetch('https://api.cartesia.ai/tts/bytes', {
      method: 'POST',
      headers: {
        'Cartesia-Version': '2024-06-10',
        'X-API-Key': CARTESIA_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model_id: 'sonic-english',
        transcript: text,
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

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Cartesia API error:', response.status, errorText);
      return NextResponse.json(
        { error: `Cartesia API error: ${response.status}` },
        { status: 500 }
      );
    }

    // Get audio bytes
    const audioBuffer = await response.arrayBuffer();
    
    // Return audio as base64
    const base64Audio = Buffer.from(audioBuffer).toString('base64');
    
    return NextResponse.json({
      audio: base64Audio,
      format: 'mp3',
    });
  } catch (error) {
    console.error('Error in TTS:', error);
    return NextResponse.json(
      { error: 'Failed to generate speech' },
      { status: 500 }
    );
  }
}
