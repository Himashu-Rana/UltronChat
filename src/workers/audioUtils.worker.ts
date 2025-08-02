// src/workers/audioUtils.worker.ts - Web worker compatible audio utilities
// This file contains utility functions specifically designed to work in a web worker context

/**
 * Convert a WAV blob to the format needed by Whisper model
 */
export async function processAudioForWhisper(audioBlob: Blob) {
  try {
    // Read the binary WAV data
    const arrayBuffer = await audioBlob.arrayBuffer();
    const dataView = new DataView(arrayBuffer);
    
    // Basic WAV header validation
    if (arrayBuffer.byteLength < 44) { // Minimum WAV header size
      throw new Error('Audio file too small to be valid WAV');
    }
    
    // Check RIFF header
    const riffHeader = String.fromCharCode(
      dataView.getUint8(0), dataView.getUint8(1),
      dataView.getUint8(2), dataView.getUint8(3)
    );
    
    if (riffHeader !== 'RIFF') {
      throw new Error('Invalid WAV format: missing RIFF header');
    }
    
    // Parse WAV format data
    const sampleRate = dataView.getUint32(24, true);
    const numChannels = dataView.getUint16(22, true);
    const bitsPerSample = dataView.getUint16(34, true);
    
    console.log('WAV audio params:', { sampleRate, numChannels, bitsPerSample });
    
    // Find data chunk
    let offset = 12; // Start after RIFF header
    let dataChunkSize = 0;
    
    while (offset < arrayBuffer.byteLength - 8) {
      const chunkId = String.fromCharCode(
        dataView.getUint8(offset), dataView.getUint8(offset + 1),
        dataView.getUint8(offset + 2), dataView.getUint8(offset + 3)
      );
      
      const chunkSize = dataView.getUint32(offset + 4, true);
      
      if (chunkId === 'data') {
        dataChunkSize = chunkSize;
        offset += 8; // Skip to actual data
        break;
      }
      
      offset += 8 + chunkSize;
    }
    
    if (dataChunkSize === 0) {
      throw new Error('No audio data found in WAV file');
    }
    
    // Extract audio samples
    const samplesCount = dataChunkSize / (bitsPerSample / 8);
    const audio = new Float32Array(samplesCount);
    
    if (bitsPerSample === 16) {
      // 16-bit PCM
      for (let i = 0; i < samplesCount; i++) {
        // Convert from int16 to float32 (-1.0 to 1.0)
        audio[i] = dataView.getInt16(offset + i * 2, true) / 32768.0;
      }
    } else if (bitsPerSample === 8) {
      // 8-bit PCM
      for (let i = 0; i < samplesCount; i++) {
        // Convert from uint8 to float32 (-1.0 to 1.0)
        audio[i] = (dataView.getUint8(offset + i) - 128) / 128.0;
      }
    } else if (bitsPerSample === 32) {
      // 32-bit float
      for (let i = 0; i < samplesCount; i++) {
        audio[i] = dataView.getFloat32(offset + i * 4, true);
      }
    } else {
      throw new Error(`Unsupported bits per sample: ${bitsPerSample}`);
    }
    
    // Convert stereo to mono if needed
    let monoAudio = audio;
    if (numChannels === 2) {
      monoAudio = new Float32Array(audio.length / 2);
      for (let i = 0; i < monoAudio.length; i++) {
        // Average the stereo channels
        monoAudio[i] = (audio[i * 2] + audio[i * 2 + 1]) / 2;
      }
    }
    
    // Resample to 16kHz if needed (Whisper's expected rate)
    const targetSampleRate = 16000;
    const finalAudio = sampleRate !== targetSampleRate 
      ? resampleAudio(monoAudio, sampleRate, targetSampleRate)
      : monoAudio;
    
    return {
      data: finalAudio,
      sampling_rate: targetSampleRate
    };
  } catch (error: any) {
    console.error('Error processing audio:', error);
    throw new Error(`Failed to process audio: ${error.message || 'Unknown error'}`);
  }
}

/**
 * Resample audio to target sample rate
 */
export function resampleAudio(audio: Float32Array, fromSampleRate: number, toSampleRate: number): Float32Array {
  if (fromSampleRate === toSampleRate) {
    return audio;
  }
  
  const ratio = fromSampleRate / toSampleRate;
  const newLength = Math.round(audio.length / ratio);
  const result = new Float32Array(newLength);
  
  // Linear interpolation resampling
  for (let i = 0; i < newLength; i++) {
    const position = i * ratio;
    const index = Math.floor(position);
    const fraction = position - index;
    
    if (index + 1 < audio.length) {
      result[i] = audio[index] * (1 - fraction) + audio[index + 1] * fraction;
    } else {
      result[i] = audio[index];
    }
  }
  
  return result;
}
