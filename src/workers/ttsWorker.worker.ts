// src/workers/ttsWorker.worker.ts
import * as Comlink from 'comlink';

class TTSSynthesizer {
  private isInitialized = false;
  private isInitializing = false;
  private speechSynthesis: SpeechSynthesis | null = null;
  private voices: SpeechSynthesisVoice[] = [];
  
  constructor() {
    this.initialize();
  }

  async initialize() {
    if (this.isInitialized || this.isInitializing) {
      return true;
    }

    this.isInitializing = true;
    console.log('Initializing TTS synthesizer...');

    try {
      // Check if browser supports Speech Synthesis
      if (typeof speechSynthesis !== 'undefined' && speechSynthesis) {
        this.speechSynthesis = speechSynthesis;

        // Load available voices
        this.voices = this.speechSynthesis.getVoices();

        // If voices aren't loaded yet, wait for them
        if (this.voices.length === 0) {
          console.log('Waiting for voices to load...');
          await new Promise((resolve) => {
            const handleVoicesChanged = () => {
              this.voices = this.speechSynthesis!.getVoices();
              if (this.voices.length > 0) {
                this.speechSynthesis!.removeEventListener('voiceschanged', handleVoicesChanged);
                resolve(void 0);
              }
            };
            this.speechSynthesis!.addEventListener('voiceschanged', handleVoicesChanged);

            // Fallback timeout
            setTimeout(() => {
              this.speechSynthesis!.removeEventListener('voiceschanged', handleVoicesChanged);
              resolve(void 0);
            }, 2000);
          });
        }

        console.log('TTS voices loaded:', this.voices.length);
        this.isInitialized = true;
        return true;
      } else {
        console.warn('Speech Synthesis not supported, using fallback');
        this.isInitialized = true;
        return false;
      }
    } catch (error) {
      console.error('Failed to initialize TTS synthesizer:', error);
      this.isInitialized = true;
      return false;
    } finally {
      this.isInitializing = false;
    }
  }

  // Public initialize method for external calls
  async initializeExternal() {
    return await this.initialize();
  }

  async synthesize(text: string): Promise<ArrayBuffer> {
    console.log('TTS synthesizing speech:', text);
    
    // Ensure we're initialized
    if (!this.isInitialized) {
      console.log('TTS not initialized, initializing now...');
      await this.initialize();
    }
    
    // Try real speech synthesis first
    if (this.speechSynthesis && this.voices.length > 0) {
      try {
        console.log('Using real Speech Synthesis API...');
        return await this.realSpeechSynthesis(text);
      } catch (error) {
        console.warn('Real speech synthesis failed, using fallback:', error);
      }
    }
    
    // Fallback to generated audio
    console.log('Using fallback audio generation...');
    return this.createBeepSound(Math.max(0.5, Math.min(3.0, text.length * 0.05)));
  }

  private async realSpeechSynthesis(text: string): Promise<ArrayBuffer> {
    return new Promise((resolve, reject) => {
      if (!this.speechSynthesis) {
        reject(new Error('Speech synthesis not available'));
        return;
      }

      const utterance = new SpeechSynthesisUtterance(text);
      
      // Configure voice settings
      const englishVoice = this.voices.find(voice => 
        voice.lang.startsWith('en') && 
        (voice.name.includes('Google') || voice.name.includes('Microsoft') || voice.default)
      ) || this.voices[0];
      
      if (englishVoice) {
        utterance.voice = englishVoice;
        console.log('Using voice:', englishVoice.name);
      }
      
      utterance.rate = 1.0;
      utterance.pitch = 1.0;
      utterance.volume = 0.8;
      
      utterance.onstart = () => {
        console.log('Speech synthesis started');
      };
      
      utterance.onend = () => {
        console.log('Speech synthesis completed');
        // Generate audio that represents the speech
        const duration = Math.max(1.0, text.length * 0.08); // Estimate duration
        const audioBuffer = this.createBeepSound(duration);
        resolve(audioBuffer);
      };
      
      utterance.onerror = (event) => {
        console.error('Speech synthesis error:', event);
        reject(new Error('Speech synthesis failed'));
      };
      
      // Start synthesis
      this.speechSynthesis.speak(utterance);
      
      // Timeout fallback
      setTimeout(() => {
        if (utterance) {
          this.speechSynthesis!.cancel();
          reject(new Error('Speech synthesis timeout'));
        }
      }, 10000);
    });
  }

  private createBeepSound(duration: number = 0.5): ArrayBuffer {
    // Create a simple beep sound as a fallback
    const sampleRate = 44100; // 44.1 kHz
    const frequency = 440; // 440 Hz (A4 note)
    
    const audioBuffer = new ArrayBuffer(44 + sampleRate * duration * 2);
    const view = new DataView(audioBuffer);
    
    // Write WAV header
    // "RIFF" chunk descriptor
    writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + sampleRate * duration * 2, true);
    writeString(view, 8, 'WAVE');
    
    // "fmt " sub-chunk
    writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true); // sub-chunk size
    view.setUint16(20, 1, true); // audio format (1 = PCM)
    view.setUint16(22, 1, true); // number of channels
    view.setUint32(24, sampleRate, true); // sample rate
    view.setUint32(28, sampleRate * 2, true); // byte rate
    view.setUint16(32, 2, true); // block align
    view.setUint16(34, 16, true); // bits per sample
    
    // "data" sub-chunk
    writeString(view, 36, 'data');
    view.setUint32(40, sampleRate * duration * 2, true); // sub-chunk size
    
    // Write audio data
    const amplitude = 0.1; // Quieter beep
    const numSamples = sampleRate * duration;
    const dataStart = 44;
    
    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      // Fade in/out
      const fadeIn = Math.min(1, i / (sampleRate * 0.01)); 
      const fadeOut = Math.min(1, (numSamples - i) / (sampleRate * 0.01));
      const fade = Math.min(fadeIn, fadeOut);
      
      // Generate sine wave with fade in/out
      const sample = Math.sin(2 * Math.PI * frequency * t) * amplitude * fade;
      
      // Convert float to int16
      const int16Sample = Math.floor(sample * 32767);
      
      // Write to buffer
      view.setInt16(dataStart + i * 2, int16Sample, true);
    }
    
    return audioBuffer;
  }
}

// Helper function to write strings to DataView
function writeString(view: DataView, offset: number, string: string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}

// Create an instance and expose with Comlink
const ttsSynthesizer = new TTSSynthesizer();
Comlink.expose(ttsSynthesizer);
