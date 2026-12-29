import type { Prefs } from '../shared/prefs';
import type { SoundLevel } from '../shared/protocol';

export const NEUTRAL: SoundLevel = { boost: 1, voice: false };

export const levelOf = ({ enabled, boost, voice }: Prefs): SoundLevel => (enabled ? { boost, voice } : NEUTRAL);

export const isNeutral = ({ boost, voice }: SoundLevel): boolean => boost === 1 && !voice;
