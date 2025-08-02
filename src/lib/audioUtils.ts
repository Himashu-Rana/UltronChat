/**
 * Utility functions for audio processing
 */

// Convert WAV audio data from a Blob to a Float32Array format suitable for the Whisper model
export async function convertWavToFloat32(audioBlob: Blob): Promise<{data: Float32Array, sampling_rate: number}> {
  const arrayBuffer = await audioBlob.arrayBuffer();
  const dataView = new DataView(arrayBuffer);
  
  // Parse WAV header
  // Check RIFF header
  if (dataView.getUint32(0, false) !== 0x52494646) { // "RIFF" in ASCII
    throw new Error('Invalid WAV format: RIFF header not found');
  }
  
  // Check WAVE format
  if (dataView.getUint32(8, false) !== 0x57415645) { // "WAVE" in ASCII
    throw new Error('Invalid WAV format: WAVE format not found');
  }
  
  // Find the 'fmt ' chunk
  let offset = 12; // Start after RIFF and WAVE
  let sampleRate = 16000; // Default
  let numChannels = 1; // Default
  let bitsPerSample = 16; // Default
  
  while (offset < dataView.byteLength) {
    const chunkId = dataView.getUint32(offset, false);
    const chunkSize = dataView.getUint32(offset + 4, true);
    
    if (chunkId === 0x666D7420) { // "fmt " in ASCII
      sampleRate = dataView.getUint32(offset + 12, true);
      numChannels = dataView.getUint16(offset + 10, true);
      bitsPerSample = dataView.getUint16(offset + 22, true);
      offset += 8 + chunkSize;
    } else if (chunkId === 0x64617461) { // "data" in ASCII
      offset += 8; // Skip the "data" chunk header
      break;
    } else {
      offset += 8 + chunkSize;
    }
  }
  
  // Extract audio data
  const dataLength = Math.min(dataView.byteLength - offset, dataView.getUint32(offset - 4, true));
  const samples = new Float32Array(dataLength / (bitsPerSample / 8));
  
  if (bitsPerSample === 16) {
    for (let i = 0; i < samples.length; i++) {
      // Convert 16-bit PCM to float32 (-1.0 to 1.0)
      samples[i] = dataView.getInt16(offset + i * 2, true) / 32768.0;
    }
  } else if (bitsPerSample === 8) {
    for (let i = 0; i < samples.length; i++) {
      // Convert 8-bit PCM to float32 (-1.0 to 1.0)
      samples[i] = (dataView.getUint8(offset + i) - 128) / 128.0;
    }
  } else {
    throw new Error(`Unsupported bits per sample: ${bitsPerSample}`);
  }
  
  // If stereo, convert to mono by averaging channels
  if (numChannels === 2) {
    const monoSamples = new Float32Array(samples.length / 2);
    for (let i = 0; i < monoSamples.length; i++) {
      monoSamples[i] = (samples[i * 2] + samples[i * 2 + 1]) / 2;
    }
    return { data: monoSamples, sampling_rate: sampleRate };
  }
  
  return { data: samples, sampling_rate: sampleRate };
}

// Function to resample audio to target sample rate if needed
export function resampleAudio(audio: Float32Array, fromSampleRate: number, toSampleRate: number): Float32Array {
  if (fromSampleRate === toSampleRate) {
    return audio;
  }
  
  const ratio = fromSampleRate / toSampleRate;
  const newLength = Math.round(audio.length / ratio);
  const result = new Float32Array(newLength);
  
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
