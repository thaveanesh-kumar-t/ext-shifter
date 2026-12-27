import { Mp3Encoder } from '@breezystack/lamejs';
import { CompressionConfig } from '../types/shifter';
import { getTargetBytes, replaceExtension, toBlobPart } from './formatters';

const VALID_MP3_BITRATES = [32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 256, 320];

async function decodeAudioFile(file: File): Promise<AudioBuffer> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    return await ctx.decodeAudioData(arrayBuffer.slice(0));
  } finally {
    await ctx.close();
  }
}

function floatToInt16(input: Float32Array): Int16Array {
  const out = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

function mixToMono(buffer: AudioBuffer): Float32Array {
  if (buffer.numberOfChannels === 1) return buffer.getChannelData(0);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);
  const out = new Float32Array(left.length);
  for (let i = 0; i < left.length; i++) {
    out[i] = (left[i] + right[i]) * 0.5;
  }
  return out;
}

function downsampleLinear(samples: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (toRate >= fromRate) return samples;
  const ratio = fromRate / toRate;
  const newLength = Math.floor(samples.length / ratio);
  const result = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const idx = i * ratio;
    const low = Math.floor(idx);
    const high = Math.min(low + 1, samples.length - 1);
    const frac = idx - low;
    result[i] = samples[low] * (1 - frac) + samples[high] * frac;
  }
  return result;
}

function encodeWavBlob(audioBuffer: AudioBuffer, config: CompressionConfig): { blob: Blob; notes: string } {
  const targetBytes = getTargetBytes(config);
  let mono = config.mode === 'preset' && config.preset === 'ultra';
  let sampleRate = audioBuffer.sampleRate;

  if (targetBytes) {
    // Estimate PCM WAV size: sampleRate * channels * 2 * duration
    const estStereoBytes = audioBuffer.duration * sampleRate * 4;
    if (estStereoBytes > targetBytes) {
      mono = true;
      const neededRate = Math.floor(targetBytes / Math.max(0.1, audioBuffer.duration * 2));
      sampleRate = Math.max(8000, Math.min(audioBuffer.sampleRate, neededRate));
    }
  } else if (config.mode === 'preset' && config.preset === 'ultra') {
    sampleRate = Math.min(sampleRate, 22050);
  }

  const channels = mono ? 1 : Math.min(2, audioBuffer.numberOfChannels);
  const channelArrays: Int16Array[] = [];
  if (channels === 1) {
    const monoFloat = downsampleLinear(mixToMono(audioBuffer), audioBuffer.sampleRate, sampleRate);
    channelArrays.push(floatToInt16(monoFloat));
  } else {
    for (let c = 0; c < channels; c++) {
      const resampled = downsampleLinear(audioBuffer.getChannelData(c), audioBuffer.sampleRate, sampleRate);
      channelArrays.push(floatToInt16(resampled));
    }
  }

  const numFrames = channelArrays[0].length;
  const dataSize = numFrames * channels * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < channels; c++) {
      view.setInt16(offset, channelArrays[c][i], true);
      offset += 2;
    }
  }

  return {
    blob: new Blob([buffer], { type: 'audio/wav' }),
    notes: `${sampleRate} Hz, ${channels === 1 ? 'Mono' : 'Stereo'} 16-bit PCM WAV`,
  };
}

function pickNearestMp3Bitrate(targetKbps: number): number {
  let chosen = VALID_MP3_BITRATES[0];
  for (const br of VALID_MP3_BITRATES) {
    if (br <= targetKbps) chosen = br;
  }
  return chosen;
}

function encodeMp3Blob(audioBuffer: AudioBuffer, config: CompressionConfig): { blob: Blob; notes: string } {
  const targetBytes = getTargetBytes(config);
  let kbps = 192;
  if (config.mode === 'preset') {
    kbps = config.preset === 'ultra' ? 64 : config.preset === 'balanced' ? 128 : 192;
  } else if (targetBytes && audioBuffer.duration > 0) {
    const exactKbps = (targetBytes * 8) / (audioBuffer.duration * 1000);
    kbps = pickNearestMp3Bitrate(exactKbps);
  }

  const useMono = kbps <= 64 || audioBuffer.numberOfChannels === 1;
  const channels = useMono ? 1 : 2;
  const sampleRate = audioBuffer.sampleRate;
  const encoder = new Mp3Encoder(channels, sampleRate, kbps);

  const left = floatToInt16(useMono ? mixToMono(audioBuffer) : audioBuffer.getChannelData(0));
  const right = useMono ? undefined : floatToInt16(audioBuffer.getChannelData(Math.min(1, audioBuffer.numberOfChannels - 1)));

  const blockSize = 1152;
  const chunks: Uint8Array[] = [];
  for (let i = 0; i < left.length; i += blockSize) {
    const leftChunk = left.subarray(i, i + blockSize);
    const mp3buf = useMono
      ? encoder.encodeBuffer(leftChunk)
      : encoder.encodeBuffer(leftChunk, right!.subarray(i, i + blockSize));
    if (mp3buf.length > 0) chunks.push(new Uint8Array(mp3buf));
  }
  const end = encoder.flush();
  if (end.length > 0) chunks.push(new Uint8Array(end));

  const blob = new Blob(chunks.map(toBlobPart), { type: 'audio/mpeg' });
  return {
    blob,
    notes: `${kbps} kbps ${useMono ? 'Mono' : 'Stereo'} MP3 (${audioBuffer.duration.toFixed(1)}s)`,
  };
}

export async function convertAudioFile(
  file: File,
  targetFormat: 'WAV' | 'MP3',
  config: CompressionConfig
): Promise<{ blob: Blob; filename: string; mimeType: string; notes: string; previewUrl: string }> {
  const audioBuffer = await decodeAudioFile(file);
  const encoded =
    targetFormat === 'WAV'
      ? encodeWavBlob(audioBuffer, config)
      : encodeMp3Blob(audioBuffer, config);
  const ext = targetFormat.toLowerCase();
  const mimeType = targetFormat === 'WAV' ? 'audio/wav' : 'audio/mpeg';
  const previewUrl = URL.createObjectURL(encoded.blob);
  return {
    blob: encoded.blob,
    filename: replaceExtension(file.name, ext),
    mimeType,
    notes: encoded.notes,
    previewUrl,
  };
}
