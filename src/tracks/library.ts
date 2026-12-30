export function watchLibrary(name: string, found: (library: unknown) => void): void {
  let library: unknown;
  Object.defineProperty(window, name, {
    configurable: true,
    enumerable: true,
    get: () => library,
    set(value: unknown) {
      library = value;
      found(value);
    },
  });
}

export function watchCalls(type: unknown, method: string, called: (self: object, argument: unknown) => void): void {
  if (typeof type !== 'function') return;
  const prototype: object = type.prototype;
  const original: unknown = Reflect.get(prototype, method);
  if (typeof original !== 'function') return;
  const watched = new Proxy(original, {
    apply(target, self, args) {
      called(self, args[0]);
      return Reflect.apply(target, self, args);
    },
  });
  for (const [name, { value }] of Object.entries(Object.getOwnPropertyDescriptors(prototype))) {
    if (value === original) Reflect.set(prototype, name, watched);
  }
}
