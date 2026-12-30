import {
  EncodedAudioPacketSource,
  EncodedPacketSink,
  EncodedVideoPacketSource,
  Mp4OutputFormat,
  Output,
  StreamTarget,
  WebMOutputFormat,
  type EncodedPacket,
  type InputAudioTrack,
  type InputVideoTrack,
  type StreamTargetChunk,
} from 'mediabunny';
import type { MediaFile, Playable } from './open-file';

const AHEAD_S = 10;
const FRAGMENT_S = 0.5;

type Track = InputVideoTrack | InputAudioTrack;

type Stream = { currentSound(): number; chooseSound(index: number): void };

const nextEvent = (target: EventTarget, type: string, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const done = (): void => {
      target.removeEventListener(type, done);
      signal?.removeEventListener('abort', done);
      resolve();
    };
    target.addEventListener(type, done);
    signal?.addEventListener('abort', done);
  });

const isBuffered = ({ buffered, currentTime }: HTMLMediaElement): boolean =>
  Array.from({ length: buffered.length }, (_, index) => index).some(
    (index) => buffered.start(index) <= currentTime && currentTime < buffered.end(index),
  );

async function writerFor(output: Output, track: Track): Promise<(packet: EncodedPacket) => Promise<void>> {
  if (track.isVideoTrack()) {
    const codec = await track.getCodec();
    const decoderConfig = await track.getDecoderConfig();
    if (!codec || !decoderConfig) throw new Error('The video track cannot be copied');
    const source = new EncodedVideoPacketSource(codec);
    output.addVideoTrack(source, { rotation: await track.getRotation() });
    return (packet) => source.add(packet, { decoderConfig });
  }
  if (!track.isAudioTrack()) throw new Error('Only video and audio tracks can be copied');
  const codec = await track.getCodec();
  const decoderConfig = await track.getDecoderConfig();
  if (!codec || !decoderConfig) throw new Error('The audio track cannot be copied');
  const source = new EncodedAudioPacketSource(codec);
  output.addAudioTrack(source);
  return (packet) => source.add(packet, { decoderConfig });
}

async function copyPackets(
  { track, container }: Playable<Track>,
  video: HTMLVideoElement,
  buffer: SourceBuffer,
  signal: AbortSignal,
): Promise<boolean> {
  const write = async ({ data }: StreamTargetChunk): Promise<void> => {
    if (signal.aborted) return;
    buffer.appendBuffer(data);
    await nextEvent(buffer, 'updateend');
  };
  const output = new Output({
    format:
      container === 'mp4'
        ? new Mp4OutputFormat({ fastStart: 'fragmented', minimumFragmentDuration: FRAGMENT_S })
        : new WebMOutputFormat({ appendOnly: true, minimumClusterDuration: FRAGMENT_S }),
    target: new StreamTarget(new WritableStream({ write })),
  });
  const addPacket = await writerFor(output, track);
  await output.start();
  const packets = new EncodedPacketSink(track);
  const first = (await packets.getKeyPacket(video.currentTime)) ?? (await packets.getFirstKeyPacket());
  if (!first) throw new Error('The track has no key packet');
  for await (const packet of packets.packets(first)) {
    while (!signal.aborted && packet.timestamp > video.currentTime + AHEAD_S) await nextEvent(video, 'timeupdate', signal);
    if (signal.aborted) {
      await output.cancel();
      return false;
    }
    await addPacket(packet);
  }
  await output.finalize();
  return !signal.aborted;
}

function createFeed(source: MediaSource, video: HTMLVideoElement, type: string, closed: AbortSignal) {
  const buffer = source.addSourceBuffer(type);
  let replaced = new AbortController();
  let complete = Promise.resolve(false);

  const refill = async (playable: Playable<Track>, before: Promise<boolean>, signal: AbortSignal): Promise<boolean> => {
    await before;
    if (signal.aborted) return false;
    if (buffer.buffered.length > 0) {
      buffer.remove(0, Number.POSITIVE_INFINITY);
      await nextEvent(buffer, 'updateend');
      if (signal.aborted) return false;
    }
    buffer.changeType(playable.type);
    return copyPackets(playable, video, buffer, signal);
  };

  return {
    complete: () => complete,
    start(playable: Playable<Track>): void {
      replaced.abort();
      replaced = new AbortController();
      complete = refill(playable, complete, AbortSignal.any([closed, replaced.signal]));
    },
  };
}

export async function openStream(
  video: HTMLVideoElement,
  { duration, picture, sounds }: MediaFile,
  startAt: number,
  signal: AbortSignal,
): Promise<Stream | null> {
  const source = new MediaSource();
  const address = URL.createObjectURL(source);
  video.src = address;
  video.currentTime = startAt;
  await nextEvent(source, 'sourceopen', signal);
  URL.revokeObjectURL(address);
  if (signal.aborted) return null;

  source.duration = duration;
  let current = 0;
  const pictureFeed = createFeed(source, video, picture.type, signal);
  const [firstSound] = sounds;
  const soundFeed = firstSound && createFeed(source, video, firstSound.type, signal);

  const endWhenComplete = async (): Promise<void> => {
    const feeds = [pictureFeed, soundFeed].filter((feed) => feed !== undefined);
    const running = feeds.map((feed) => feed.complete());
    const complete = (await Promise.all(running)).every(Boolean);
    const isCurrent = feeds.every((feed, index) => feed.complete() === running[index]);
    if (complete && isCurrent && !signal.aborted) source.endOfStream();
  };

  const startSound = (): void => {
    const sound = sounds[current];
    if (sound) soundFeed?.start(sound);
  };

  const startAll = (): void => {
    pictureFeed.start(picture);
    startSound();
    void endWhenComplete();
  };

  video.addEventListener('seeking', () => isBuffered(video) || startAll(), { signal });
  startAll();

  return {
    currentSound: () => current,
    chooseSound(index) {
      if (index === current) return;
      current = index;
      startSound();
      void endWhenComplete();
    },
  };
}
