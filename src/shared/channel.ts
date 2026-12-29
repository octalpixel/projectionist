import * as v from 'valibot';

const HANDSHAKE = 'video-toolkit-handshake';

export type Channel<Outgoing> = { send(message: Outgoing): void };

type Schema<T> = v.BaseSchema<unknown, T, v.BaseIssue<unknown>>;

const dispatch = window.dispatchEvent.bind(window);
const listen = window.addEventListener.bind(window);
const PageEvent = CustomEvent;
const { parse, stringify } = JSON;

function connect<Outgoing, Incoming>(
  name: string,
  direction: { out: string; in: string },
  schema: Schema<Incoming>,
  receive: (message: Incoming) => void,
): Channel<Outgoing> {
  listen(`${name}-${direction.in}`, (event) => {
    event.stopImmediatePropagation();
    receive(v.parse(schema, parse((event as CustomEvent<string>).detail)));
  });
  return {
    send: (message) => {
      dispatch(new PageEvent(`${name}-${direction.out}`, { detail: stringify(message) }));
    },
  };
}

export function acceptChannel<Outgoing, Incoming>(
  schema: Schema<Incoming>,
  receive: (message: Incoming) => void,
  opened: (channel: Channel<Outgoing>) => void,
): void {
  listen(
    HANDSHAKE,
    (event) => {
      event.stopImmediatePropagation();
      const name = (event as CustomEvent<string>).detail;
      opened(connect(name, { out: 'from-page', in: 'to-page' }, schema, receive));
    },
    { once: true },
  );
}

export function openChannel<Outgoing, Incoming>(
  schema: Schema<Incoming>,
  receive: (message: Incoming) => void,
): Channel<Outgoing> {
  const name = Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => n.toString(36)).join('');
  const channel = connect<Outgoing, Incoming>(
    name,
    { out: 'to-page', in: 'from-page' },
    schema,
    receive,
  );
  dispatch(new PageEvent(HANDSHAKE, { detail: name }));
  return channel;
}
