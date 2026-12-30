export function formatOffset(seconds: number): string {
  const rounded = Math.round(seconds * 10) / 10;
  if (rounded === 0) return '0.0 s';
  return `${rounded < 0 ? '−' : '+'}${Math.abs(rounded).toFixed(1)} s`;
}
