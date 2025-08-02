// src/lib/openaiService.ts

export async function callOpenAI(userMessage: string): Promise<string> {
  try {
    // Call our API endpoint (now using Gemini)
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ message: userMessage }),
    });

    // Read response text once to avoid "body stream already read" error
    const responseText = await response.text();

    if (!response.ok) {
      let errorMessage = 'Failed to call API';
      try {
        const errorData = JSON.parse(responseText);
        errorMessage = errorData.error || errorMessage;
      } catch (e) {
        console.error('Failed to parse error response:', e);
        errorMessage = `API error: ${response.status} ${response.statusText} - ${responseText}`;
      }
      throw new Error(errorMessage);
    }

    let data;
    try {
      data = JSON.parse(responseText);
    } catch (e) {
      console.error('Failed to parse success response:', e);
      throw new Error('Invalid JSON response from API');
    }

    if (!data.reply) {
      throw new Error('No reply received from API');
    }

    // Return the reply from our API
    return data.reply;

  } catch (error) {
    console.error('OpenAI API error:', error);

    // Return a friendly error message
    if (!navigator.onLine) {
      return 'I cannot access the internet right now. Please check your connection.';
    }

    // For testing purposes, return a mock response if OpenAI call fails
    return 'I\'m sorry, but I couldn\'t process your request. This could be because the API key is missing or invalid. For this demo, I\'ll continue the conversation. How else can I assist you?';
  }
}
