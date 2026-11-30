import type { ServerEnv } from '../../config/env.js';
import type { TtsProvider, TtsSynthesizeInput, TtsSynthesizeResult } from './index.js';

/** Builds a valid 44-byte RIFF/WAVE PCM header plus minimal silence frames. */
export function buildMinimalWavBuffer(sampleRate = 22050, numSamples = 256): Buffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const dataSize = numSamples * numChannels * (bitsPerSample / 8);
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8, 'ascii');
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * numChannels * (bitsPerSample / 8), 28);
  buffer.writeUInt16LE(numChannels * (bitsPerSample / 8), 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(dataSize, 40);

  return buffer;
}

const FAKE_WAV_BYTES = buildMinimalWavBuffer();

export function createFakeTtsProvider(env: ServerEnv): TtsProvider {
  return {
    model: env.SARVAM_TTS_MODEL,
    speaker: env.SARVAM_TTS_SPEAKER,
    async synthesize(_input: TtsSynthesizeInput): Promise<TtsSynthesizeResult> {
      return {
        audioBytes: Buffer.from(FAKE_WAV_BYTES),
        contentType: 'audio/wav',
        model: env.SARVAM_TTS_MODEL,
        speaker: env.SARVAM_TTS_SPEAKER,
      };
    },
  };
}
