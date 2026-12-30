import { AudioSample } from 'mediabunny';

type Weights = readonly [left: number, right: number];

const LEFT: Weights = [1, 0];
const RIGHT: Weights = [0, 1];
const CENTER: Weights = [Math.SQRT1_2, Math.SQRT1_2];
const BASS: Weights = [0, 0];
const SIDE_LEFT: Weights = [Math.SQRT1_2, 0];
const SIDE_RIGHT: Weights = [0, Math.SQRT1_2];
const BACK: Weights = [0.5, 0.5];

const LAYOUTS: Readonly<Record<number, readonly Weights[]>> = {
  3: [LEFT, RIGHT, CENTER],
  4: [LEFT, RIGHT, CENTER, BACK],
  5: [LEFT, RIGHT, CENTER, SIDE_LEFT, SIDE_RIGHT],
  6: [LEFT, RIGHT, CENTER, BASS, SIDE_LEFT, SIDE_RIGHT],
  7: [LEFT, RIGHT, CENTER, BASS, BACK, SIDE_LEFT, SIDE_RIGHT],
  8: [LEFT, RIGHT, CENTER, BASS, SIDE_LEFT, SIDE_RIGHT, SIDE_LEFT, SIDE_RIGHT],
};

export function toStereo(sample: AudioSample): AudioSample {
  const layout = LAYOUTS[sample.numberOfChannels];
  if (!layout) return sample;
  const { numberOfFrames, sampleRate, timestamp } = sample;
  const loudest = layout.reduce((sum, [left]) => sum + left, 0);
  const mixed = new Float32Array(numberOfFrames * 2);
  const channel = new Float32Array(numberOfFrames);
  for (const [planeIndex, weights] of layout.entries()) {
    sample.copyTo(channel, { format: 'f32-planar', planeIndex });
    for (const [side, weight] of weights.entries()) {
      if (weight === 0) continue;
      const offset = side * numberOfFrames;
      for (const [frame, level] of channel.entries()) {
        mixed[offset + frame] = (mixed[offset + frame] ?? 0) + (level * weight) / loudest;
      }
    }
  }
  sample.close();
  return new AudioSample({ data: mixed, format: 'f32-planar', numberOfChannels: 2, sampleRate, timestamp });
}
