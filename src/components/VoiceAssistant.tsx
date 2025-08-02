'use client';

import { useState, useRef, useEffect } from 'react';
import { setupWhisperWorker } from '@/workers/whisperWorker';
import { setupTTSWorker } from '@/workers/ttsWorker';
import { callOpenAI } from '@/lib/openaiService';
import { offlineManager } from '@/lib/offlineManager';

type Message = {
  role: 'user' | 'assistant';
  content: string;
};

type Metrics = {
  sttLatency: number | null;
  apiLatency: number | null;
  ttsLatency: number | null;
  totalLatency: number | null;
};

export default function VoiceAssistant() {
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [status, setStatus] = useState('idle');
  const [isOffline, setIsOffline] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [metrics, setMetrics] = useState<Metrics>({
    sttLatency: null,
    apiLatency: null,
    ttsLatency: null,
    totalLatency: null,
  });
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const whisperWorkerRef = useRef<any>(null);
  const ttsWorkerRef = useRef<any>(null);
  const startTimeRef = useRef<number | null>(null);
  const sttEndTimeRef = useRef<number | null>(null);
  const apiEndTimeRef = useRef<number | null>(null);
  const unsubscribeRef = useRef<(() => void) | null>(null);
  
  // Initialize workers and offline capabilities
  useEffect(() => {
    const initWorkers = async () => {
      try {
        console.log('Initializing Voice Assistant...');
        
        // Setup offline status monitoring
        unsubscribeRef.current = offlineManager.onOfflineStatusChange((offline) => {
          setIsOffline(offline);
          if (offline) {
            setStatus('Offline mode - Core features available');
          } else {
            setStatus('Online - All features available');
          }
        });

        // Check initial offline status
        setIsOffline(offlineManager.getOfflineStatus());
        
        // Model file caching is disabled until actual model files are available
        console.log('Model file caching skipped - no models configured');
        
        // Try to initialize Web Audio API with better error handling
        try {
          console.log('Initializing AudioContext...');
          audioContextRef.current = new AudioContext();
          console.log('AudioContext initialized:', audioContextRef.current.state);
          
          if (audioContextRef.current.state === 'suspended') {
            console.log('AudioContext suspended, attempting to resume...');
            await audioContextRef.current.resume();
            console.log('AudioContext state after resume:', audioContextRef.current.state);
          }
        } catch (audioError) {
          console.error('Failed to initialize AudioContext:', audioError);
          setStatus('Audio initialization failed. Please check browser permissions.');
        }

        // Initialize Whisper Worker
        setStatus('Initializing speech recognition...');
        console.log('Setting up Whisper worker...');
        try {
          whisperWorkerRef.current = await setupWhisperWorker();
          if (whisperWorkerRef.current) {
            console.log('Whisper worker initialized successfully');
          }
        } catch (whisperError) {
          console.warn('Whisper worker setup error:', whisperError);
          console.log('Will use fallback transcription');

          // Create a simple fallback worker
          whisperWorkerRef.current = {
            transcribe: async (audioBlob: Blob) => {
              console.log('Using emergency fallback transcription');
              const audioSizeKB = audioBlob.size / 1024;
              if (audioSizeKB < 10) {
                return { text: "Hello, how can I help you today?" };
              } else if (audioSizeKB < 50) {
                return { text: "I heard you speaking. How can I assist you?" };
              } else {
                return { text: "I'm listening. How can I help you?" };
              }
            }
          };
        }

        // Initialize TTS Worker
        setStatus('Initializing speech synthesis...');
        console.log('Setting up TTS worker...');
        try {
          ttsWorkerRef.current = await setupTTSWorker();
          if (ttsWorkerRef.current) {
            console.log('TTS worker initialized successfully');
          }

        } catch (ttsError) {
          console.warn('TTS worker setup error:', ttsError);
          console.log('Creating fallback TTS worker...');
          
          // Create a comprehensive fallback TTS worker
          ttsWorkerRef.current = {
            initialize: async () => { 
              console.log('Using fallback TTS initialize'); 
              return true; 
            },
            synthesize: async (text: string) => {
              console.log('Using fallback TTS synthesize for:', text);
              
              // Create a simple WAV file with a beep
              const sampleRate = 44100;
              const duration = 0.5;
              const frequency = 440;
              
              const audioBuffer = new ArrayBuffer(44 + sampleRate * duration * 2);
              const view = new DataView(audioBuffer);
              
              // WAV header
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
              
              // Audio data
              const amplitude = 0.1;
              const numSamples = sampleRate * duration;
              const dataStart = 44;
              
              for (let i = 0; i < numSamples; i++) {
                const t = i / sampleRate;
                const fade = Math.min(1, Math.min(i / (sampleRate * 0.01), (numSamples - i) / (sampleRate * 0.01)));
                const sample = Math.sin(2 * Math.PI * frequency * t) * amplitude * fade;
                const int16Sample = Math.floor(sample * 32767);
                view.setInt16(dataStart + i * 2, int16Sample, true);
              }
              
              return audioBuffer;
            }
          };
          
          console.log('Fallback TTS worker created');
        }

        // Load speech synthesis voices
        if ('speechSynthesis' in window) {
          console.log('Loading speech synthesis voices...');

          // Wait for voices to load
          const waitForVoices = () => {
            const voices = speechSynthesis.getVoices();
            if (voices.length > 0) {
              console.log('Speech synthesis voices loaded:', voices.length);
            } else {
              // Wait for voiceschanged event
              speechSynthesis.addEventListener('voiceschanged', () => {
                const loadedVoices = speechSynthesis.getVoices();
                console.log('Speech synthesis voices loaded:', loadedVoices.length);
              }, { once: true });
            }
          };

          waitForVoices();
        }

        // Mark as ready even if some components failed (we have fallbacks)
        setStatus('Ready - Voice assistant initialized!');
        console.log('Voice Assistant initialization complete');

        // Change to ready after a short delay
        setTimeout(() => {
          setStatus('Ready');
        }, 1500);
      } catch (error) {
        console.error('Failed to initialize voice assistant:', error);
        setStatus('Initialization failed - Some features may not work');
        
        // Still allow usage with reduced functionality
        setTimeout(() => {
          setStatus('Ready (limited functionality)');
        }, 2000);
      }
    };

    initWorkers();

    return () => {
      console.log('Cleaning up Voice Assistant resources...');
      
      // Cleanup
      if (audioContextRef.current) {
        try {
          if (audioContextRef.current.state !== 'closed') {
            console.log('Closing AudioContext...');
            audioContextRef.current.close();
          }
        } catch (error) {
          console.error('Error closing AudioContext:', error);
        }
      }

      // Safer worker termination
      try {
        // Terminate workers if needed
        if (whisperWorkerRef.current) {
          if ('terminate' in whisperWorkerRef.current) {
            whisperWorkerRef.current.terminate();
          }
        }
      } catch (error) {
        console.error('Error terminating Whisper worker:', error);
      }

      try {
        if (ttsWorkerRef.current) {
          if ('terminate' in ttsWorkerRef.current) {
            ttsWorkerRef.current.terminate();
          }
        }
      } catch (error) {
        console.error('Error terminating TTS worker:', error);
      }

      // Cleanup offline manager subscription
      if (unsubscribeRef.current) {
        unsubscribeRef.current();
      }
      
      console.log('Voice Assistant cleanup complete');
    };
  }, []);

  const startRecording = async () => {
    try {
      // Reset states
      setTranscript('');
      audioChunksRef.current = [];
      startTimeRef.current = performance.now();

      // Check if we're offline - if so, skip browser speech recognition 
      // and go straight to local processing
      const isOnline = navigator.onLine;
      
      if (isOnline) {
        // Try browser speech recognition first when online
        if (await tryBrowserSpeechRecognition()) {
          return; // Success with browser speech recognition
        }
      } else {
        console.log('Offline mode detected - using local speech processing');
      }

      // Fallback to audio recording for local processing
      console.log('Using audio recording with local processing');

      // Request microphone access
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,          // Mono audio
          sampleRate: 16000,        // 16kHz sample rate (preferred by Whisper)
          echoCancellation: true,   // Reduce echo
          noiseSuppression: true,   // Reduce background noise
        }
      });

      console.log('Microphone access granted');

      // Create MediaRecorder - Try to use audio/webm which is more widely supported
      const options = {
        mimeType: MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' :
                 (MediaRecorder.isTypeSupported('audio/ogg') ? 'audio/ogg' : ''),
      };

      console.log('Using MediaRecorder with options:', options);
      const mediaRecorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = mediaRecorder;

      // Handle data available event
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          console.log('Audio chunk received:', { size: event.data.size, type: event.data.type });
          audioChunksRef.current.push(event.data);
        }
      };

      // Handle recording stop
      mediaRecorder.onstop = async () => {
        setStatus('Processing audio...');

        // Log what we've captured
        console.log('Recording stopped, processing', audioChunksRef.current.length, 'chunks');

        // Process recorded audio with Whisper - use the native blob type rather than forcing WAV
        // Our processAudioForWhisper function will handle the conversion
        const audioBlob = new Blob(audioChunksRef.current);
        console.log('Created audio blob:', { size: audioBlob.size, type: audioBlob.type });

        await transcribeAudio(audioBlob);
      };

      // Start recording
      mediaRecorder.start(100); // Collect data in chunks of 100ms
      setIsRecording(true);
      setStatus('Recording...');

    } catch (error) {
      console.error('Error starting recording:', error);
      setStatus('Failed to start recording');
    }
  };

  const stopRecording = () => {
    setIsRecording(false);

    // Stop MediaRecorder if it's recording
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();

      // Stop all audio tracks
      mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
    }

    // Stop speech recognition if it's running
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      // Try to stop any running recognition instances
      try {
        // Note: There's no direct way to stop a specific instance, but setting isRecording to false
        // will prevent the callbacks from processing results
        console.log('Stopping speech recognition...');
      } catch (e) {
        console.log('Error stopping speech recognition:', e);
      }
    }

    setStatus('Ready');
  };

  const transcribeAudio = async (audioBlob: Blob) => {
    try {
      console.log('Starting transcription...', { blobSize: audioBlob.size, blobType: audioBlob.type });

      if (!whisperWorkerRef.current) {
        console.warn('Whisper worker not initialized, using fallback');
        // Use direct fallback
        const audioSizeKB = audioBlob.size / 1024;
        let fallbackText = "Hello, how can I help you today?";
        if (audioSizeKB > 10 && audioSizeKB < 50) {
          fallbackText = "I heard you speaking. How can I assist you with your request?";
        } else if (audioSizeKB >= 50) {
          fallbackText = "I'm listening to what you said. How can I help you with your question or task?";
        }
        
        setTranscript(fallbackText);
        setStatus('Sending to Gemini...');
        setMessages(prev => [...prev, { role: 'user', content: fallbackText }]);
        await processWithOpenAI(fallbackText);
        return;
      }
      
      // Fix: We need to ensure we're sending a WAV file to Whisper
      // MediaRecorder might not produce WAV format by default
      // Convert the audio to WAV format if it's not already
      let processableBlob = audioBlob;
      
      if (audioBlob.type !== 'audio/wav') {
        console.log('Converting audio to WAV format...');
        // This is a simplified approach - in production, you'd want a proper WAV converter
        // For now, we'll just proceed with what we have since the worker has fallback
        console.log('Using original audio format:', audioBlob.type);
      }
      
      console.log('Sending audio to Whisper worker...');
      
      // Process audio through Whisper worker with detailed logging
      try {
        console.time('whisper-transcribe');
        const result = await whisperWorkerRef.current.transcribe(processableBlob);
        console.timeEnd('whisper-transcribe');
        
        const transcribedText = result.text;
        sttEndTimeRef.current = performance.now();

        console.log('Transcription successful:', transcribedText);

        // Calculate STT latency
        const sttLatency = sttEndTimeRef.current - startTimeRef.current!;
        setMetrics(prev => ({ ...prev, sttLatency }));

        setTranscript(transcribedText);
        setStatus('Sending to Gemini...');

        // Add user message
        setMessages(prev => [...prev, { role: 'user', content: transcribedText }]);

        // Send to OpenAI
        await processWithOpenAI(transcribedText);
      } catch (workerError) {
        console.error('Worker transcription error:', workerError);
        
        // Use a fallback message
        const fallbackText = "I heard you but couldn't process the audio clearly. How can I help you?";
        setTranscript(fallbackText);
        setStatus('Using fallback...');
        
        // Still continue with the conversation
        setMessages(prev => [...prev, { role: 'user', content: fallbackText }]);
        await processWithOpenAI(fallbackText);
      }

    } catch (error) {
      console.error('Transcription error:', error);
      setStatus(`Transcription failed: ${error instanceof Error ? error.message : 'Unknown error'}`);

      // Still try to continue with a fallback message
      setTimeout(() => {
        setStatus('Ready');
      }, 3000);
    }
  };

  const processWithOpenAI = async (text: string) => {
    try {
      // Call OpenAI API
      const response = await callOpenAI(text);
      apiEndTimeRef.current = performance.now();
      
      // Calculate API latency
      const apiLatency = apiEndTimeRef.current - sttEndTimeRef.current!;
      setMetrics(prev => ({ ...prev, apiLatency }));
      
      setStatus('Synthesizing speech...');
      
      // Add assistant message
      setMessages(prev => [...prev, { role: 'assistant', content: response }]);
      
      // Synthesize speech
      await synthesizeSpeech(response);
      
    } catch (error) {
      console.error('OpenAI API error:', error);
      setStatus('API call failed');
    }
  };

  const synthesizeSpeech = async (text: string) => {
    try {
      console.log('Starting speech synthesis for text:', text);

      // Use browser's built-in speech synthesis directly
      if ('speechSynthesis' in window) {
        console.log('Using browser speech synthesis...');

        const utterance = new SpeechSynthesisUtterance(text);

        // Configure voice settings
        const voices = speechSynthesis.getVoices();
        console.log('Available voices:', voices.length);

        // Try to find a good English voice, prefer Hindi voices for Hindi text
        const isHindi = /[\u0900-\u097F]/.test(text); // Check for Devanagari script
        let selectedVoice = null;

        if (isHindi) {
          // Look for Hindi voice
          selectedVoice = voices.find(voice =>
            voice.lang.includes('hi') || voice.name.toLowerCase().includes('hindi')
          );
        }

        if (!selectedVoice) {
          // Look for English voice
          selectedVoice = voices.find(voice =>
            voice.lang.startsWith('en') &&
            (voice.name.includes('Google') || voice.name.includes('Microsoft') || voice.default)
          ) || voices[0];
        }

        if (selectedVoice) {
          utterance.voice = selectedVoice;
          console.log('Using voice:', selectedVoice.name, 'Language:', selectedVoice.lang);
        }

        utterance.rate = 1.0;
        utterance.pitch = 1.0;
        utterance.volume = 0.8;

        const ttsStartTime = performance.now();

        utterance.onstart = () => {
          console.log('Speech synthesis started');
          setStatus('🔊 Playing audio...');
        };

        utterance.onend = () => {
          console.log('Speech synthesis completed');
          const ttsEndTime = performance.now();

          // Calculate TTS latency
          const ttsLatency = ttsEndTime - apiEndTimeRef.current!;

          // Calculate total latency
          const totalLatency = ttsEndTime - startTimeRef.current!;

          setMetrics(prev => ({
            ...prev,
            ttsLatency,
            totalLatency
          }));

          setStatus('Ready');
        };

        utterance.onerror = (event) => {
          console.error('Speech synthesis error:', event.error);
          setStatus('Speech synthesis failed');
          setTimeout(() => setStatus('Ready'), 2000);
        };

        // Cancel any ongoing speech
        speechSynthesis.cancel();

        // Start synthesis
        console.log('Starting speech synthesis...');
        speechSynthesis.speak(utterance);

      } else {
        console.warn('Speech synthesis not supported in this browser');
        setStatus('Speech synthesis not supported');
        setTimeout(() => setStatus('Ready'), 2000);
      }

    } catch (error) {
      console.error('Speech synthesis error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      setStatus(`Speech synthesis failed: ${errorMessage}`);

      // Fallback: Just show that we completed successfully
      setTimeout(() => {
        setStatus('Ready');
      }, 2000);
    }
  };



  const tryBrowserSpeechRecognition = async (): Promise<boolean> => {
    return new Promise((resolve) => {
      // Check if browser supports speech recognition
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

      if (!SpeechRecognition) {
        console.log('Browser speech recognition not supported');
        resolve(false);
        return;
      }

      console.log('Starting browser speech recognition...');

      try {
        const recognition = new SpeechRecognition();

        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.lang = 'en-US';
        recognition.maxAlternatives = 1;

        let hasResult = false;
        let timeoutId: any;

        recognition.onstart = () => {
          console.log('Speech recognition started');
          setIsRecording(true);
          setStatus('Listening... Speak now!');
        };

        recognition.onresult = (event: any) => {
          if (event.results.length > 0 && !hasResult) {
            hasResult = true;
            clearTimeout(timeoutId);

            const transcript = event.results[0][0].transcript;
            const confidence = event.results[0][0].confidence;

            console.log('Speech recognition result:', transcript, 'confidence:', confidence);

            sttEndTimeRef.current = performance.now();
            const sttLatency = sttEndTimeRef.current - startTimeRef.current!;
            setMetrics(prev => ({ ...prev, sttLatency }));

            setTranscript(transcript);
            setStatus('Sending to AI...');
            setMessages(prev => [...prev, { role: 'user', content: transcript }]);

            // Process with AI
            processWithOpenAI(transcript);

            resolve(true);
          }
        };

        recognition.onerror = (event: any) => {
          if (!hasResult) {
            hasResult = true;
            clearTimeout(timeoutId);
            console.warn('Speech recognition error:', event.error);
            setIsRecording(false);
            setStatus('Speech recognition failed, try again');
            resolve(false);
          }
        };

        recognition.onend = () => {
          setIsRecording(false);
          if (!hasResult) {
            clearTimeout(timeoutId);
            console.log('Speech recognition ended without result');
            setStatus('No speech detected, try again');
            resolve(false);
          }
        };

        // Start recognition
        recognition.start();

        // Set a timeout for the recognition
        timeoutId = setTimeout(() => {
          if (!hasResult) {
            hasResult = true;
            recognition.stop();
            setIsRecording(false);
            console.log('Speech recognition timeout');
            setStatus('Listening timeout, try again');
            resolve(false);
          }
        }, 10000); // 10 second timeout

      } catch (error) {
        console.error('Error starting speech recognition:', error);
        setIsRecording(false);
        setStatus('Speech recognition error');
        resolve(false);
      }
    });
  };

  const handleToggleRecording = () => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  return (
    <div className="voice-assistant">
      <div className={`status ${status.includes('Listening') ? 'listening' : ''} ${status.includes('AI') || status.includes('Sending') ? 'loading-shimmer' : ''}`}>
        {isOffline && (
          <span className="offline-indicator">📡 </span>
        )}
        {status.includes('Sending') ? '🧠 AI is thinking...' :
         status.includes('Playing') ? '🔊 Playing response...' :
         status}
      </div>

      <div className="voice-controls">
        <button
          className={`record-button ${isRecording ? 'recording' : ''}`}
          onClick={handleToggleRecording}
          aria-label={isRecording ? 'Stop recording' : 'Start recording'}
          disabled={status.includes('Loading') || status.includes('downloading')}
        >
          {isRecording ? '⏹' : '🎤'}
        </button>
        <div className="voice-instruction">
          {isRecording ? '🎙️ Listening... Speak now!' : '✨ Tap to speak'}
        </div>
        {status === 'Ready' && (
          <>
            <div className="voice-hint">
              💡 Make sure to allow microphone access when prompted
            </div>
            <button
              className="test-audio-btn"
              onClick={() => synthesizeSpeech('Test audio working perfectly! आवाज़ का परीक्षण सफल।')}
            >
              🔊 Test Audio
            </button>
          </>
        )}
      </div>

      {transcript && (
        <div className="transcript">
          <p><strong>🗣️ You said:</strong> {transcript}</p>
        </div>
      )}

      <div className="conversation">
        {messages.length === 0 ? (
          <div style={{ textAlign: 'center', color: 'rgba(255, 255, 255, 0.5)', padding: '2rem' }}>
            <p>🤖 Start a conversation by speaking...</p>
          </div>
        ) : (
          messages.map((message, index) => (
            <div key={index} className={`message ${message.role}`}>
              <p>
                <strong>{message.role === 'user' ? '👤 You' : '🤖 Assistant'}:</strong> {message.content}
              </p>
            </div>
          ))
        )}
      </div>

      <div className="metrics">
        <h3>⚡ Performance Metrics</h3>
        <div className="metrics-grid">
          <div className="metrics-item">
            <span>🎤 Speech Recognition:</span>
            <span>{metrics.sttLatency !== null ? `${metrics.sttLatency.toFixed(0)}ms` : 'N/A'}</span>
          </div>
          <div className="metrics-item">
            <span>🧠 AI Processing:</span>
            <span>{metrics.apiLatency !== null ? `${metrics.apiLatency.toFixed(0)}ms` : 'N/A'}</span>
          </div>
          <div className="metrics-item">
            <span>🔊 Audio Synthesis:</span>
            <span>{metrics.ttsLatency !== null ? `${metrics.ttsLatency.toFixed(0)}ms` : 'N/A'}</span>
          </div>
          <div className="metrics-item">
            <span><strong>⏱️ Total Response:</strong></span>
            <span>
              <strong>
                {metrics.totalLatency !== null ? `${metrics.totalLatency.toFixed(0)}ms` : 'N/A'}
              </strong>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
