interface Window {
  rateChanges: number;
  media: HTMLMediaElement;
  closedRoot: ShadowRoot;
  seen: string[];
  frameTimes: number[];
  output: { rms(): number; peak(): number };
  seeks: number[];
  wroteCurrentTime: boolean;
}
