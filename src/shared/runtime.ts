import * as v from 'valibot';

const receiverOf = (input: unknown): unknown =>
  typeof input === 'object' && input !== null ? Reflect.get(input, 'to') : undefined;

export function listenTo<Message>(
  receiver: 'background' | 'offscreen' | 'frame',
  schema: v.BaseSchema<unknown, Message, v.BaseIssue<unknown>>,
  handle: (
    message: Message,
    sender: chrome.runtime.MessageSender,
    respond: (reply?: unknown) => void,
  ) => boolean | void,
): void {
  chrome.runtime.onMessage.addListener((input: unknown, sender, respond) => {
    if (receiverOf(input) !== receiver) return;
    return handle(v.parse(schema, input), sender, respond);
  });
}
