import { registerAc3Decoder } from '@mediabunny/ac3';
import { registerDtsDecoder } from '@mediabunny/dts';

export function registerDecoders(): void {
  for (const name of ['ac3', 'dts']) {
    Reflect.set(globalThis, Symbol.for(`@mediabunny/${name}:workerUrl`), `/mediabunny-${name}.worker.js`);
  }
  registerAc3Decoder();
  registerDtsDecoder();
}
