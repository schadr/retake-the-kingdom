// SPDX-License-Identifier: GPL-3.0-only

export type MockEventListener = (event: MockEvent) => void;

export interface MockEvent {
  type: string;
  key?: string;
  target?: MockElement | null;
  defaultPrevented: boolean;
  preventDefault(): void;
}

export function createMockEvent(type: string, init: Partial<MockEvent> = {}): MockEvent {
  const event: MockEvent = {
    type,
    defaultPrevented: false,
    preventDefault() {
      event.defaultPrevented = true;
    },
    ...init,
  };
  return event;
}

export interface MockFile {
  name: string;
  text(): Promise<string>;
}

export class MockElement {
  readonly tagName: string;
  readonly namespaceURI: string;
  readonly style: Record<string, string> = {};
  readonly dataset: Record<string, string> = {};
  readonly children: MockElement[] = [];
  readonly attributes = new Map<string, string>();
  readonly listeners = new Map<string, Set<MockEventListener>>();
  readonly classList: {
    add: (...tokens: string[]) => void;
    remove: (...tokens: string[]) => void;
    contains: (token: string) => boolean;
  };

  parentNode: MockElement | null = null;
  id = '';
  hidden = false;
  disabled = false;
  type = '';
  accept = '';
  value = '';
  maxLength = -1;
  placeholder = '';
  htmlFor = '';
  min = '';
  max = '';
  step = '';
  checked = false;
  files: MockFile[] | null = null;
  href = '';
  download = '';
  tabIndex = 0;
  clientWidth = 1280;
  clientHeight = 720;

  private _className = '';
  private _textContent = '';
  private readonly ownerDocument: MockDocument;

  constructor(ownerDocument: MockDocument, tagName: string, namespaceURI: string) {
    this.ownerDocument = ownerDocument;
    this.tagName = tagName.toLowerCase();
    this.namespaceURI = namespaceURI;
    this.classList = {
      add: (...tokens: string[]) => {
        const current = new Set(this._className.split(/\s+/).filter(Boolean));
        for (const token of tokens) {
          if (token) {
            current.add(token);
          }
        }
        this._className = Array.from(current).join(' ');
      },
      remove: (...tokens: string[]) => {
        const removeSet = new Set(tokens);
        const remaining = this._className
          .split(/\s+/)
          .filter((token) => token.length > 0 && !removeSet.has(token));
        this._className = remaining.join(' ');
      },
      contains: (token: string) => this._className.split(/\s+/).filter(Boolean).includes(token),
    };
  }

  get className(): string {
    return this._className;
  }

  set className(value: string) {
    this._className = value;
  }

  get textContent(): string {
    if (this.children.length === 0) {
      return this._textContent;
    }
    return this._textContent + this.children.map((child) => child.textContent).join('');
  }

  set textContent(value: string) {
    this.children.length = 0;
    this._textContent = value;
  }

  get innerHTML(): string {
    return this.children.map((child) => child.outerHtmlSummary()).join('');
  }

  set innerHTML(value: string) {
    if (value === '') {
      for (const child of this.children) {
        child.parentNode = null;
      }
      this.children.length = 0;
      this._textContent = '';
    } else {
      this._textContent = value;
    }
  }

  private outerHtmlSummary(): string {
    return `<${this.tagName}>${this.textContent}</${this.tagName}>`;
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
    if (name === 'id') {
      this.id = value;
    } else if (name === 'class') {
      this._className = value;
    } else if (name === 'tabindex') {
      this.tabIndex = Number(value);
    } else if (name.startsWith('data-')) {
      const camel = name
        .slice(5)
        .replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
      this.dataset[camel] = value;
    }
  }

  getAttribute(name: string): string | null {
    if (name === 'id' && this.id) {
      return this.id;
    }
    if (name === 'class' && this._className) {
      return this._className;
    }
    return this.attributes.get(name) ?? null;
  }

  append(...nodes: Array<MockElement | string>): void {
    for (const node of nodes) {
      if (typeof node === 'string') {
        this._textContent += node;
      } else {
        if (node.parentNode) {
          node.remove();
        }
        node.parentNode = this;
        this.children.push(node);
      }
    }
  }

  appendChild(node: MockElement): MockElement {
    this.append(node);
    return node;
  }

  remove(): void {
    if (!this.parentNode) {
      return;
    }
    const idx = this.parentNode.children.indexOf(this);
    if (idx >= 0) {
      this.parentNode.children.splice(idx, 1);
    }
    this.parentNode = null;
  }

  addEventListener(type: string, listener: MockEventListener): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener);
  }

  removeEventListener(type: string, listener: MockEventListener): void {
    this.listeners.get(type)?.delete(listener);
  }

  dispatchEvent(event: MockEvent): boolean {
    if (event.target === undefined) {
      event.target = this;
    }
    const set = this.listeners.get(event.type);
    if (set) {
      for (const listener of Array.from(set)) {
        listener(event);
      }
    }
    return !event.defaultPrevented;
  }

  click(): void {
    if (this.tagName === 'input' && this.type === 'checkbox') {
      this.checked = !this.checked;
      this.dispatchEvent(createMockEvent('change', { target: this }));
      return;
    }
    this.dispatchEvent(createMockEvent('click', { target: this }));
    if (this.tagName === 'button' && this.type === 'submit') {
      const formId = this.getAttribute('form');
      const form = formId ? this.ownerDocument.getElementById(formId) : this.findAncestor('form');
      form?.dispatchEvent(createMockEvent('submit', { target: form }));
    }
  }

  focus(): void {
    this.ownerDocument.activeElement = this;
  }

  private findAncestor(tag: string): MockElement | null {
    let current = this.parentNode;
    while (current) {
      if (current.tagName === tag) {
        return current;
      }
      current = current.parentNode;
    }
    return null;
  }

  private matchesSimpleSelector(selector: string): boolean {
    const trimmed = selector.trim();
    if (!trimmed) {
      return false;
    }
    if (trimmed.startsWith('#')) {
      return this.id === trimmed.slice(1);
    }
    if (trimmed.startsWith('.')) {
      return this.classList.contains(trimmed.slice(1));
    }
    const attrEq = /^\[([a-zA-Z0-9_-]+)="([^"]*)"\]$/.exec(trimmed);
    if (attrEq) {
      const attrName = attrEq[1] ?? '';
      const expected = attrEq[2] ?? '';
      if (attrName.startsWith('data-')) {
        const camel = attrName
          .slice(5)
          .replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
        if (this.dataset[camel] === expected) {
          return true;
        }
      }
      return this.getAttribute(attrName) === expected;
    }
    const attrOnly = /^\[([a-zA-Z0-9_-]+)\]$/.exec(trimmed);
    if (attrOnly) {
      const attrName = attrOnly[1] ?? '';
      if (attrName.startsWith('data-')) {
        const camel = attrName
          .slice(5)
          .replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
        if (this.dataset[camel] !== undefined) {
          return true;
        }
      }
      return this.attributes.has(attrName);
    }
    const dotIdx = trimmed.indexOf('.');
    if (dotIdx > 0) {
      const tag = trimmed.slice(0, dotIdx).toLowerCase();
      const cls = trimmed.slice(dotIdx + 1);
      return this.tagName === tag && this.classList.contains(cls);
    }
    return this.tagName === trimmed.toLowerCase();
  }

  matches(selectorList: string): boolean {
    return selectorList
      .split(',')
      .some((part) => this.matchesSimpleSelector(part));
  }

  querySelector<T extends MockElement = MockElement>(selector: string): T | null {
    for (const child of this.children) {
      if (child.matches(selector)) {
        return child as T;
      }
      const nested = child.querySelector<T>(selector);
      if (nested) {
        return nested;
      }
    }
    return null;
  }

  querySelectorAll<T extends MockElement = MockElement>(selector: string): T[] {
    const results: T[] = [];
    for (const child of this.children) {
      if (child.matches(selector)) {
        results.push(child as T);
      }
      results.push(...child.querySelectorAll<T>(selector));
    }
    return results;
  }
}

export class MockDocument {
  readonly documentElement: MockElement;
  readonly body: MockElement;
  activeElement: MockElement | null = null;

  constructor() {
    this.documentElement = new MockElement(this, 'html', 'http://www.w3.org/1999/xhtml');
    this.body = new MockElement(this, 'body', 'http://www.w3.org/1999/xhtml');
    this.documentElement.append(this.body);
  }

  createElement(tagName: string): MockElement {
    return new MockElement(this, tagName, 'http://www.w3.org/1999/xhtml');
  }

  createElementNS(namespaceURI: string, tagName: string): MockElement {
    return new MockElement(this, tagName, namespaceURI);
  }

  getElementById(id: string): MockElement | null {
    return this.documentElement.querySelector(`#${id}`);
  }
}

export type MinimalStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export class MockWindow {
  innerWidth = 1280;
  innerHeight = 720;
  devicePixelRatio = 1;
  localStorage: MinimalStorage | undefined;
  matchMediaImpl: (query: string) => { matches: boolean; media: string };
  readonly listeners = new Map<string, Set<MockEventListener>>();

  constructor(options: { localStorage?: MinimalStorage; prefersReducedMotion?: boolean } = {}) {
    this.localStorage = options.localStorage;
    const reduced = options.prefersReducedMotion ?? false;
    this.matchMediaImpl = (query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)' ? reduced : false,
      media: query,
    });
  }

  matchMedia(query: string): { matches: boolean; media: string } {
    return this.matchMediaImpl(query);
  }

  addEventListener(type: string, listener: MockEventListener): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener);
  }

  removeEventListener(type: string, listener: MockEventListener): void {
    this.listeners.get(type)?.delete(listener);
  }

  dispatchEvent(event: MockEvent): boolean {
    const set = this.listeners.get(event.type);
    if (set) {
      for (const listener of Array.from(set)) {
        listener(event);
      }
    }
    return !event.defaultPrevented;
  }

  setTimeout(fn: () => void, ms?: number): ReturnType<typeof globalThis.setTimeout> {
    return globalThis.setTimeout(fn, ms);
  }
}

export interface InstalledMockDom {
  document: MockDocument;
  window: MockWindow;
  restore(): void;
}

export function installMockDom(
  options: { localStorage?: MinimalStorage; prefersReducedMotion?: boolean } = {},
): InstalledMockDom {
  const doc = new MockDocument();
  const win = new MockWindow(options);

  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevDocument = (globalThis as Record<string, unknown>).document;
  const prevLocalStorage = (globalThis as Record<string, unknown>).localStorage;

  (globalThis as Record<string, unknown>).window = win;
  (globalThis as Record<string, unknown>).document = doc;
  if (options.localStorage) {
    (globalThis as Record<string, unknown>).localStorage = options.localStorage;
  }

  return {
    document: doc,
    window: win,
    restore() {
      if (prevWindow === undefined) {
        delete (globalThis as Record<string, unknown>).window;
      } else {
        (globalThis as Record<string, unknown>).window = prevWindow;
      }
      if (prevDocument === undefined) {
        delete (globalThis as Record<string, unknown>).document;
      } else {
        (globalThis as Record<string, unknown>).document = prevDocument;
      }
      if (prevLocalStorage === undefined) {
        delete (globalThis as Record<string, unknown>).localStorage;
      } else {
        (globalThis as Record<string, unknown>).localStorage = prevLocalStorage;
      }
    },
  };
}
