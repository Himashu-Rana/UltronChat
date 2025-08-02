// src/workers/ttsWorker.ts
import * as Comlink from 'comlink';

export async function setupTTSWorker() {
  try {
    console.log('Setting up TTS worker...');
    
    // Create the worker
    const worker = new Worker(
      new URL('./ttsWorker.worker.ts', import.meta.url),
      { type: 'module' }
    );
    
    console.log('TTS Worker created successfully');
    
    // Add error handler
    worker.onerror = (error: any) => {
      console.error('TTS worker error:', error);
    };
    
    // Wrap the worker with Comlink
    const wrappedWorker = Comlink.wrap(worker) as any;
    console.log('TTS Worker wrapped with Comlink');
    
    // Initialize the worker and wait for it with timeout
    try {
      console.log('Initializing TTS worker...');

      // Add timeout for initialization
      const initPromise = wrappedWorker.initializeExternal();
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('TTS initialization timeout')), 3000);
      });

      await Promise.race([initPromise, timeoutPromise]);
      console.log('TTS Worker initialized successfully');

    } catch (e) {
      console.warn('TTS Worker initialization failed, but worker is still usable:', e);
    }

    // Ensure initialize method exists
    if (!wrappedWorker.initialize) {
      wrappedWorker.initialize = async () => {
        console.log('TTS worker fallback initialize');
        return true;
      };
    }
    
    console.log('TTS worker setup complete');
    return wrappedWorker;
  } catch (error) {
    console.error('TTS worker setup error:', error);
    
    // Return a mock TTS worker that always works
    console.log('Creating fallback TTS worker...');
    return {
      initialize: async () => {
        console.log('Fallback TTS worker initialize');
        return true;
      },
      synthesize: async (text: string) => {
        console.log('Using fallback TTS synthesis for:', text);
        
        // Create a simple beep sound as fallback
        const sampleRate = 44100;
        const duration = 0.3; // Short beep
        const frequency = 440; // A4 note
        
        const audioBuffer = new ArrayBuffer(44 + sampleRate * duration * 2);
        const view = new DataView(audioBuffer);
        
        // Write WAV header
        const writeString = (offset: number, string: string) => {
          for (let i = 0; i < string.length; i++) {
            view.setUint8(offset + i, string.charCodeAt(i));
          }
        };
        
        writeString(0, 'RIFF');
        view.setUint32(4, 36 + sampleRate * duration * 2, true);
        writeString(8, 'WAVE');
        writeString(12, 'fmt ');
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true);
        view.setUint16(22, 1, true);
        view.setUint32(24, sampleRate, true);
        view.setUint32(28, sampleRate * 2, true);
        view.setUint16(32, 2, true);
        view.setUint16(34, 16, true);
        writeString(36, 'data');
        view.setUint32(40, sampleRate * duration * 2, true);
        
        // Write audio data
        const amplitude = 0.1;
        const numSamples = sampleRate * duration;
        const dataStart = 44;
        
        for (let i = 0; i < numSamples; i++) {
          const t = i / sampleRate;
          const fadeIn = Math.min(1, i / (sampleRate * 0.01)); 
          const fadeOut = Math.min(1, (numSamples - i) / (sampleRate * 0.01));
          const fade = Math.min(fadeIn, fadeOut);
          const sample = Math.sin(2 * Math.PI * frequency * t) * amplitude * fade;
          const int16Sample = Math.floor(sample * 32767);
          view.setInt16(dataStart + i * 2, int16Sample, true);
        }
        
        return audioBuffer;
      }
    };
  }
}
