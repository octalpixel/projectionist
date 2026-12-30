import type { Outcome } from '../shared/outcome';
import { formatTime } from './format';

const fileName = (time: number): string => {
  const title = document.title.replace(/[\\/:*?"<>|\s]+/g, ' ').trim() || 'Video';
  return `${title} ${formatTime(time).replaceAll(':', '.')}.png`;
};

const drawFrame = async (video: HTMLVideoElement): Promise<Blob> => {
  const canvas = new OffscreenCanvas(video.videoWidth, video.videoHeight);
  canvas.getContext('2d')?.drawImage(video, 0, 0);
  return canvas.convertToBlob();
};

export async function saveScreenshot(media: HTMLMediaElement): Promise<Outcome> {
  if (!(media instanceof HTMLVideoElement)) return null;
  if (media.mediaKeys) return { error: 'Not available for protected video.' };
  const link = document.createElement('a');
  link.download = fileName(media.currentTime);
  try {
    link.href = URL.createObjectURL(await drawFrame(media));
  } catch (error) {
    if (error instanceof DOMException && error.name === 'SecurityError') return { error: 'This site blocks screenshots.' };
    throw error;
  }
  link.click();
  URL.revokeObjectURL(link.href);
  return { badge: 'Screenshot saved' };
}
