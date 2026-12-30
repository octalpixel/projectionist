import type { Picture } from '../shared/protocol';

export const NEUTRAL: Picture = { zoom: 1, mirror: false, brightness: 1 };

export const isNeutral = ({ zoom, mirror, brightness }: Picture): boolean => zoom === 1 && !mirror && brightness === 1;
