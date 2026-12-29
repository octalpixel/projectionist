import * as v from 'valibot';
import { listenForText, parseJson, sendText, stringifyJson } from './natives';

const HANDSHAKE = 'video-toolkit-handshake';

export type Channel<Outgoing> = { send(message: Outgoing): void };

type Schema<T> = v.BaseSchema<unknown, T, v.BaseIssue<unknown>>;

function connect<Outgoing, Incoming>(
  outgoing: string,
  incoming: string,
  schema: Schema<Incoming>,
  receive: (message: Incoming) => void,
): Channel<Outgoing> {
  listenForText(incoming, (text) => receive(v.parse(schema, parseJson(text))));
  return { send: (message) => sendText(outgoing, stringifyJson(message)) };
}

export function acceptChannel<Outgoing, Incoming>(
  schema: Schema<Incoming>,
  receive: (message: Incoming) => void,
  opened: (channel: Channel<Outgoing>) => void,
): void {
  const accept = (name: string) => opened(connect(`${name}-from-page`, `${name}-to-page`, schema, receive));
  listenForText(HANDSHAKE, accept, true);
}

export function openChannel<Outgoing, Incoming>(
  schema: Schema<Incoming>,
  receive: (message: Incoming) => void,
): Channel<Outgoing> {
  const name = Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => n.toString(36)).join('');
  const channel = connect<Outgoing, Incoming>(`${name}-to-page`, `${name}-from-page`, schema, receive);
  sendText(HANDSHAKE, name);
  return channel;
}
