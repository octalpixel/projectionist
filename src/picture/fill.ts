import { ZOOM_LIMITS } from '../shared/protocol';

export type Size = { width: number; height: number };

const FITS = ['fill', 'contain', 'cover', 'none', 'scale-down'] as const;

export type Fit = (typeof FITS)[number];

export const isFit = (value: string): value is Fit => FITS.some((fit) => fit === value);

const ratiosOf = (outer: Size, inner: Size): [number, number] => [
  outer.width / inner.width,
  outer.height / inner.height,
];

const drawnSize = (fit: Fit, element: Size, video: Size): Size => {
  if (fit === 'fill') return element;
  const ratios = ratiosOf(element, video);
  const contain = Math.min(...ratios);
  const scale = { contain, cover: Math.max(...ratios), none: 1, 'scale-down': Math.min(1, contain) }[fit];
  return { width: video.width * scale, height: video.height * scale };
};

export function fillZoom(player: Size, element: Size, video: Size, fit: Fit): number {
  const zoom = Math.max(...ratiosOf(player, drawnSize(fit, element, video)));
  return Math.min(ZOOM_LIMITS.max, Math.max(ZOOM_LIMITS.min, zoom));
}
