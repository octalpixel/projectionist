const roots = new WeakMap<Element, ShadowRoot>();

export const shadowRootOf = (host: Element): ShadowRoot | null => roots.get(host) ?? host.shadowRoot;

export function watchShadowRoots(attached: (root: ShadowRoot) => void): void {
  Element.prototype.attachShadow = new Proxy(Element.prototype.attachShadow, {
    apply(attachShadow, host: Element, args: [ShadowRootInit]) {
      const root = Reflect.apply(attachShadow, host, args);
      roots.set(host, root);
      attached(root);
      return root;
    },
  });
}

export function focusedElement(): Element | null {
  let focused = document.activeElement;
  while (focused) {
    const inner: Element | null | undefined = shadowRootOf(focused)?.activeElement;
    if (!inner) return focused;
    focused = inner;
  }
  return null;
}
