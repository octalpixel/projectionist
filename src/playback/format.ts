import type { Loop } from '../shared/protocol';

export function formatTime(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const rest = whole % 60;
  const pad = (value: number): string => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${minutes}:${pad(rest)}`;
}

export function loopLabel(loop: Loop | null): string {
  if (!loop) return 'Loop';
  if (loop.end === null) return `Loop from ${formatTime(loop.start)}`;
  return `Loop ${formatTime(loop.start)}–${formatTime(loop.end)}`;
}
