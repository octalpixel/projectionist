import type { Command, Focus } from '../shared/protocol';
import { listen } from '../shared/natives';
import { focusedElement } from '../video';

const KEY_COMMANDS: Readonly<Record<string, Command>> = {
  KeyS: { type: 'speed.step', direction: -1 },
  KeyD: { type: 'speed.step', direction: 1 },
  KeyR: { type: 'speed.reset' },
  KeyG: { type: 'speed.toggleFast' },
  KeyZ: { type: 'seek', seconds: -10 },
  KeyX: { type: 'seek', seconds: 10 },
  KeyP: { type: 'pip.toggle' },
  KeyA: { type: 'loop.mark' },
  Comma: { type: 'frame.step', direction: -1 },
  Period: { type: 'frame.step', direction: 1 },
};

const REPEATABLE: ReadonlySet<Command['type']> = new Set(['speed.step', 'seek', 'frame.step']);

const NON_TEXT_INPUTS = new Set(['button', 'checkbox', 'color', 'file', 'image', 'radio', 'range', 'reset', 'submit']);

const acceptsText = (element: Element | null): boolean => {
  if (element instanceof HTMLInputElement) return !NON_TEXT_INPUTS.has(element.type);
  if (element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) return true;
  if (element instanceof HTMLElement && element.isContentEditable) return true;
  return element?.getAttribute('role') === 'textbox';
};

const hasModifier = (event: KeyboardEvent): boolean =>
  event.ctrlKey || event.altKey || event.metaKey || event.shiftKey;

const swallow = (event: Event): void => {
  event.preventDefault();
  event.stopImmediatePropagation();
};

export function listenKeys(page: {
  focus(): Focus;
  run(command: Command): void;
  forward(command: Command): void;
}): void {
  const handled = new Set<string>();

  listen(window, 'keydown', (event) => {
    const command = KEY_COMMANDS[event.code];
    const focus = page.focus();
    if (!command || focus === 'none') return;
    if (event.isComposing || hasModifier(event) || acceptsText(focusedElement())) return;
    swallow(event);
    handled.add(event.code);
    if (event.repeat && !REPEATABLE.has(command.type)) return;
    if (focus === 'here') page.run(command);
    else page.forward(command);
  });

  listen(window, 'keyup', (event) => {
    if (handled.delete(event.code)) swallow(event);
  });
}
