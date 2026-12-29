import type { SoundLevel } from '../shared/protocol';
import { isNeutral } from './level';

export type SoundGraph = { apply(level: SoundLevel): void };

const RAMP_S = 0.03;
const CURVE_POINTS = 2048;
const LINEAR_UNTIL = 0.95;

const softClip = (input: number): number => {
  const size = Math.abs(input);
  if (size < LINEAR_UNTIL) return input;
  const room = 1 - LINEAR_UNTIL;
  return Math.sign(input) * (LINEAR_UNTIL + room * Math.tanh((size - LINEAR_UNTIL) / room));
};

const softClipCurve = Float32Array.from({ length: CURVE_POINTS }, (_, point) =>
  softClip((point * 2) / (CURVE_POINTS - 1) - 1),
);

export function createSoundGraph(context: AudioContext, source: AudioNode): SoundGraph {
  const voice = [
    new BiquadFilterNode(context, { type: 'highpass', frequency: 100, Q: Math.SQRT1_2 }),
    new BiquadFilterNode(context, { type: 'peaking', frequency: 2500, Q: 1, gain: 4 }),
    new DynamicsCompressorNode(context, { threshold: -28, knee: 18, ratio: 8, attack: 0.003, release: 0.25 }),
  ];
  const gain = new GainNode(context);
  const output = [
    gain,
    new DynamicsCompressorNode(context, { threshold: 0, knee: 0, ratio: 20, attack: 0.001, release: 0.05 }),
    new WaveShaperNode(context, { curve: softClipCurve, oversample: '4x' }),
  ];
  let path: AudioNode[] | undefined;

  const direct: AudioNode[] = [];
  const withVoice = [...voice, ...output];

  const connect = (next: AudioNode[]): void => {
    if (path === next) return;
    path = next;
    for (const node of [source, ...withVoice]) node.disconnect();
    [...next, context.destination].reduce((from, to) => from.connect(to), source);
  };

  return {
    apply(level) {
      connect(isNeutral(level) ? direct : level.voice ? withVoice : output);
      const now = context.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(level.boost, now + RAMP_S);
    },
  };
}
