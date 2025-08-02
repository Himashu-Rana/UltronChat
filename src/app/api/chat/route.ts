// src/app/api/chat/route.ts
import { NextRequest, NextResponse } from 'next/server';

// Use GEMINI_API_KEY for free AI responses
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_API_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent';

export async function POST(request: NextRequest) {
  try {
    console.log('API route called');
    const { message } = await request.json();
    console.log('Received message:', message);

    if (!message) {
      console.log('No message provided');
      return NextResponse.json(
        { error: 'Message is required' },
        { status: 400 }
      );
    }
    
    // Check if the Gemini API key is valid
    if (!GEMINI_API_KEY || GEMINI_API_KEY.length < 20) {
      console.log('Invalid Gemini API key, using mock response');
      return NextResponse.json({
        reply: "I'm an AI assistant here to help you. What would you like to know?"
      });
    }

    console.log('Gemini API key found, making request...');

    const requestBody = {
      contents: [
        {
          parts: [
            {
              text: `You are a helpful voice assistant. Keep your answers concise and conversational. User message: ${message}`
            }
          ]
        }
      ],
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 150,
      }
    };

    console.log('Request body:', JSON.stringify(requestBody, null, 2));

    const response = await fetch(`${GEMINI_API_URL}?key=${GEMINI_API_KEY}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });

    console.log('Gemini response status:', response.status);
    console.log('Gemini response headers:', Object.fromEntries(response.headers.entries()));

    // Read response once and store it
    const responseText = await response.text();
    console.log('Gemini response text:', responseText);

    if (!response.ok) {
      // If we get a 401 error (unauthorized), it's likely an API key issue
      if (response.status === 401) {
        console.log('API key authentication failed, using mock response');
        return NextResponse.json({
          reply: "I'm a helpful assistant running in offline fallback mode. How can I assist you today?"
        });
      }
      
      let errorMessage = `Gemini API error: ${response.status}`;
      try {
        const errorData = JSON.parse(responseText);
        console.error('Gemini API error data:', errorData);
        errorMessage = errorData.error?.message || errorMessage;
      } catch (e) {
        console.error('Failed to parse error response:', e);
        errorMessage = `Gemini API error: ${response.status} - ${responseText}`;
      }
      
      // Return a friendly response instead of throwing an error
      console.log('Returning mock response due to API error');
      return NextResponse.json({
        reply: "I'm currently running in offline mode. How can I help you today?"
      });
    }

    let data;
    try {
      data = JSON.parse(responseText);
    } catch (e) {
      console.error('Failed to parse success response:', e);
      throw new Error('Invalid JSON response from Gemini API');
    }

    console.log('Parsed Gemini data:', data);
    const reply = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    console.log('Extracted reply:', reply);

    if (!reply) {
      throw new Error('No reply received from Gemini API');
    }

    console.log('Returning successful response');
    return NextResponse.json({ reply });
  } catch (error: unknown) {
    console.error('API route error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
    
    // Return a friendly response even when errors occur
    return NextResponse.json({
      reply: "I'm currently operating in offline mode. I'll do my best to assist you."
    });
  }
}
