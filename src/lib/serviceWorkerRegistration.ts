// src/lib/serviceWorkerRegistration.ts
import { Workbox } from 'workbox-window';

// Model files to precache - DISABLED until actual models are available
const MODEL_FILES = {
  whisper: [
    // '/models/whisper/tokenizer.json',
    // '/models/whisper/tokenizer_config.json',
    // '/models/whisper/vocab.json',
    // '/models/whisper/merges.txt',
    // '/models/whisper/model.onnx',
  ],
  tts: [
    // '/models/tts/model.onnx',
    // '/models/tts/config.json',
    // '/models/tts/vocab.json',
  ]
};

export function register() {
  if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const wb = new Workbox('/sw.js');

      wb.register().then((registration) => {
        if (registration) {
          console.log('Service Worker registered with scope:', registration.scope);

          // Model file caching disabled until actual models are available
          console.log('Model file caching skipped - no models configured');
        }
      }).catch(error => {
        console.error('Service Worker registration failed:', error);
      });

      return wb;
    } catch (error) {
      console.error('Failed to create Workbox instance:', error);
      return null;
    }
  }
  return null;
}

/*
// Model file caching function - DISABLED until actual models are available
function cacheModelFiles(workbox: Workbox) {
  try {
    // Collect all model file URLs
    const allModelFiles = [
      ...MODEL_FILES.whisper,
      ...MODEL_FILES.tts
    ];

    // Send message to service worker to cache these files
    if (workbox && allModelFiles.length > 0) {
      const messageChannel = new MessageChannel();

      messageChannel.port1.onmessage = (event) => {
        if (event.data.status === 'cached') {
          console.log('Model files cached successfully');
        } else {
          console.error('Failed to cache model files:', event.data.error);
        }
      };

      navigator.serviceWorker.ready.then((registration) => {
        if (registration.active) {
          registration.active.postMessage(
            {
              type: 'CACHE_MODEL_FILES',
              urls: allModelFiles
            },
            [messageChannel.port2]
          );
        }
      });
    } else {
      console.log('No model files to cache');
    }
  } catch (error) {
    console.error('Error setting up model file caching:', error);
  }
}
*/
