export type NetflixPlayer = {
  getCurrentTime(): number;
  seek(milliseconds: number): void;
};

type NetflixWindow = Window & {
  netflix?: {
    appContext?: {
      state?: {
        playerApp?: {
          getAPI?(): {
            videoPlayer?: {
              getAllPlayerSessionIds(): string[];
              getVideoPlayerBySessionId(id: string): NetflixPlayer | null;
            };
          };
        };
      };
    };
  };
};

export const isNetflix = (): boolean => /(^|\.)netflix\.com$/.test(location.hostname);

export function netflixPlayer(): NetflixPlayer | null {
  const { netflix } = window as NetflixWindow;
  const players = netflix?.appContext?.state?.playerApp?.getAPI?.().videoPlayer;
  const ids = players?.getAllPlayerSessionIds() ?? [];
  const id = ids.find((candidate) => candidate.startsWith('watch')) ?? ids[0];
  return id === undefined ? null : (players?.getVideoPlayerBySessionId(id) ?? null);
}
