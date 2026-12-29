interface Window {
  rateChanges: number;
  media: HTMLMediaElement;
  closedRoot: ShadowRoot;
  seen: string[];
  output: { rms(): number; peak(): number };
}
