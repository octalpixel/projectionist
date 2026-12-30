import { ToOffscreenSchema, type SoundLevel, type ToOffscreen } from '../shared/protocol';
import { listenTo } from '../shared/runtime';
import { createSoundGraph, type SoundGraph } from './graph';

type Capture = { stream: MediaStream; graph: SoundGraph };

export function startOffscreenSound(): void {
  const context = new AudioContext();
  const captures = new Map<number, Capture>();

  const start = async (tabId: number, streamId: string, level: SoundLevel): Promise<void> => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId } } as MediaTrackConstraints,
    });
    const graph = createSoundGraph(context, context.createMediaStreamSource(stream));
    graph.apply(level);
    captures.set(tabId, { stream, graph });
  };

  const run = async (message: ToOffscreen): Promise<void> => {
    switch (message.type) {
      case 'offscreen.start':
        return start(message.tabId, message.streamId, message.level);
      case 'offscreen.level':
        return captures.get(message.tabId)?.graph.apply(message.level);
      case 'offscreen.stop':
        for (const track of captures.get(message.tabId)?.stream.getTracks() ?? []) track.stop();
        captures.delete(message.tabId);
    }
  };

  listenTo('offscreen', ToOffscreenSchema, (message, _sender, respond) => {
    void run(message).then(
      () => respond(true),
      (error: unknown) => {
        respond(false);
        throw error;
      },
    );
    return true;
  });
}
