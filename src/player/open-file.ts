import {
  ALL_FORMATS,
  BlobSource,
  Input,
  type InputAudioTrack,
  type InputVideoTrack,
} from 'mediabunny';
import { subtitlesInside, type SubtitleTrack } from '../subtitles';

const CONVERTED = { container: 'webm', type: 'audio/webm; codecs="opus"', converted: true } as const;

export type Playable<Track> = { track: Track; container: 'mp4' | 'webm'; type: string; converted: boolean };

export type Sound = Playable<InputAudioTrack> & { language: string; title: string };

export type MediaFile = {
  duration: number;
  picture: Playable<InputVideoTrack>;
  sounds: Sound[];
  subtitles: SubtitleTrack[];
};

export class UnplayableFile extends Error {}

async function playable<Track extends InputVideoTrack | InputAudioTrack>(track: Track): Promise<Playable<Track> | null> {
  const codec = await track.getCodecParameterString();
  if (!codec) return null;
  for (const container of ['mp4', 'webm'] as const) {
    const type = `${track.type}/${container}; codecs="${codec}"`;
    if (MediaSource.isTypeSupported(type)) return { track, container, type, converted: false };
  }
  return null;
}

async function playableSound(track: InputAudioTrack): Promise<Sound | null> {
  const sound = (await playable(track)) ?? ((await track.canDecode()) ? { track, ...CONVERTED } : null);
  if (!sound) return null;
  const language = await track.getLanguageCode();
  return { ...sound, language: language === 'und' ? '' : language, title: (await track.getName()) ?? '' };
}

const isFound = <Value>(value: Value | null): value is Value => value !== null;

const formatOf = async (track: InputVideoTrack | InputAudioTrack): Promise<string> =>
  String((await track.getCodec()) ?? (await track.getInternalCodecId()))
    .replace(/^[AV]_/, '')
    .toUpperCase();

export async function openFile(file: File): Promise<MediaFile> {
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  if (!(await input.canRead())) throw new UnplayableFile('This is not a video that can be read.');
  const pictureTracks = await input.getVideoTracks();
  const soundTracks = await input.getAudioTracks();
  const picture = (await Promise.all(pictureTracks.map(playable))).find(isFound);
  const sounds = (await Promise.all(soundTracks.map(playableSound))).filter(isFound);
  if (!picture) {
    const [track] = pictureTracks;
    throw new UnplayableFile(track ? `Chrome cannot play ${await formatOf(track)} video.` : 'This file has no video.');
  }
  const [track] = soundTracks;
  if (track && sounds.length === 0) throw new UnplayableFile(`Chrome cannot play ${await formatOf(track)} sound.`);
  return { duration: await input.computeDuration(), picture, sounds, subtitles: await subtitlesInside(file) };
}
