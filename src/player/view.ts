import { button } from '../popup/elements';
import type { PrefsStore } from '../shared/prefs';
import type { Command, Snapshot } from '../shared/protocol';
import '../shared/look.css';
import { hideWhenIdle } from './awake';
import { createControls } from './controls';
import { create, picker } from './elements';
import { droppedFiles } from './files';
import { createPanels } from './panels';
import './player.css';
import { queuePanel, type QueueActions, type QueueItem } from './queue-panel';
import { speedPanel } from './speed-panel';
import { startScreen } from './start-screen';
import { tracksPanel } from './tracks-panel';

const NOTICE_MS = 6000;

type Actions = QueueActions & { add(files: File[]): void; next(): void };

type View = {
  video: HTMLVideoElement;
  notify(text: string): void;
  render(queue: QueueItem[], current: QueueItem | null): void;
};

const hasFiles = ({ dataTransfer }: DragEvent): boolean => dataTransfer?.types.includes('Files') ?? false;

export function createView(
  actions: Actions,
  run: (command: Command | null) => Promise<Snapshot | null>,
  prefs: PrefsStore,
): View {
  const video = create('video', '');
  video.autoplay = true;
  const files = picker('video/*,.mkv,.srt', actions.add);
  const folder = picker('', actions.add);
  folder.webkitdirectory = true;
  const addButtons = (): HTMLElement[] => [
    button('Add files', () => files.click()),
    button('Add folder', () => folder.click()),
  ];

  const play = (item: QueueItem): void => {
    panels.close();
    actions.play(item);
  };
  const queueMenu = queuePanel({ ...actions, play }, addButtons());
  const tracksMenu = tracksPanel(run, prefs);
  const menus = [queueMenu, tracksMenu, speedPanel(video, run)];
  const panels = createPanels(menus);
  const player = create('main', '');
  const controls = createControls(video, player, panels, menus, actions.next);
  const start = startScreen(addButtons());
  const notice = create('p', 'notice');
  notice.role = 'status';
  player.append(video, controls.element, ...menus.map(({ element }) => element), notice, start);
  document.body.append(player, files, folder);
  hideWhenIdle(video, controls.element, panels);
  video.addEventListener('playing', () => tracksMenu.element.hidden || tracksMenu.refresh());

  let clearing: ReturnType<typeof setTimeout> | undefined;
  const notify = (text: string): void => {
    notice.textContent = text;
    clearTimeout(clearing);
    clearing = setTimeout(() => notice.replaceChildren(), NOTICE_MS);
  };

  document.addEventListener('dragover', (event) => {
    event.preventDefault();
    document.documentElement.toggleAttribute('data-dropping', hasFiles(event));
  });
  document.addEventListener('dragleave', ({ relatedTarget }) => {
    if (!relatedTarget) document.documentElement.removeAttribute('data-dropping');
  });
  document.addEventListener('drop', async (event) => {
    event.preventDefault();
    document.documentElement.removeAttribute('data-dropping');
    if (event.dataTransfer) actions.add(await droppedFiles(event.dataTransfer));
  });

  return {
    video,
    notify,
    render(queue, current) {
      const isEmpty = queue.length === 0;
      start.hidden = !isEmpty;
      video.hidden = controls.element.hidden = isEmpty;
      queueMenu.render(queue, current);
      controls.render(current?.file.name ?? '', current !== null && current !== queue.at(-1));
      if (isEmpty) panels.close();
      else if (!current && queueMenu.element.hidden) panels.toggle(queueMenu);
      document.title = current?.file.name ?? 'Video player';
    },
  };
}
