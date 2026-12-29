const { addEventListener, dispatchEvent } = EventTarget.prototype;
const NativeCustomEvent = CustomEvent;

export const { parse: parseJson, stringify: stringifyJson } = JSON;

export function listen<K extends keyof WindowEventMap>(
  target: EventTarget,
  type: K,
  handler: (event: WindowEventMap[K]) => void,
): void {
  addEventListener.call(target, type, handler as EventListener, true);
}

export function listenForText(name: string, handler: (text: string) => void, once = false): void {
  addEventListener.call(
    window,
    name,
    (event) => {
      event.stopImmediatePropagation();
      handler((event as CustomEvent<string>).detail);
    },
    { once },
  );
}

export function sendText(name: string, text: string): void {
  dispatchEvent.call(window, new NativeCustomEvent(name, { detail: text }));
}
