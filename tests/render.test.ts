// SPDX-License-Identifier: GPL-3.0-only
import { afterEach, describe, expect, it, vi } from 'vitest';
import { worldPoint } from '../src/sim/index.js';
import { createMockEvent, installMockDom, type MockElement } from './helpers/mockDom.js';

const pixiMockState = vi.hoisted(() => ({
  initError: null as Error | null,
  onInitStart: null as (() => void) | null,
  apps: [] as Array<{
    initOptions: unknown;
    canvas: MockElement;
    tickerCallbacks: Array<(ticker: { deltaMS: number }) => void>;
    resizeCalls: Array<{ w: number; h: number }>;
    destroyCalls: Array<{ removeView: boolean; options: unknown }>;
    stageChildren: unknown[];
  }>,
  containers: [] as Array<{ children: unknown[] }>,
}));

vi.mock('pixi.js', () => {
  class MockGraphics {
    x = 0;
    y = 0;
    alpha = 1;
    destroyed = false;

    clear(): this {
      return this;
    }
    rect(): this {
      return this;
    }
    circle(): this {
      return this;
    }
    poly(): this {
      return this;
    }
    moveTo(): this {
      return this;
    }
    lineTo(): this {
      return this;
    }
    fill(): this {
      return this;
    }
    stroke(): this {
      return this;
    }
    destroy(): void {
      this.destroyed = true;
    }
  }

  class MockContainer {
    children: unknown[] = [];

    constructor() {
      pixiMockState.containers.push(this);
    }

    addChild(...items: unknown[]): this {
      this.children.push(...items);
      return this;
    }

    removeChildren(): Array<{ destroy?: () => void }> {
      const removed = this.children.splice(0, this.children.length);
      return removed as Array<{ destroy?: () => void }>;
    }
  }

  class MockApplication {
    canvas: MockElement;
    stage: MockContainer;
    renderer: { resize: (w: number, h: number) => void };
    ticker: { add: (fn: (ticker: { deltaMS: number }) => void) => void };
    private record: (typeof pixiMockState.apps)[number];

    constructor() {
      const doc = (globalThis as Record<string, unknown>).document as {
        createElement: (tag: string) => MockElement;
      };
      this.canvas = doc.createElement('canvas');
      this.stage = new MockContainer();
      const record: (typeof pixiMockState.apps)[number] = {
        initOptions: null,
        canvas: this.canvas,
        tickerCallbacks: [],
        resizeCalls: [],
        destroyCalls: [],
        stageChildren: this.stage.children,
      };
      this.record = record;
      pixiMockState.apps.push(record);

      this.renderer = {
        resize: (w: number, h: number) => {
          record.resizeCalls.push({ w, h });
        },
      };
      this.ticker = {
        add: (fn: (ticker: { deltaMS: number }) => void) => {
          record.tickerCallbacks.push(fn);
        },
      };
    }

    async init(options: unknown): Promise<void> {
      this.record.initOptions = options;
      pixiMockState.onInitStart?.();
      if (pixiMockState.initError) {
        throw pixiMockState.initError;
      }
    }

    destroy(removeView: boolean, options: unknown): void {
      this.record.destroyCalls.push({ removeView, options });
    }
  }

  return {
    Application: MockApplication,
    Container: MockContainer,
    Graphics: MockGraphics,
  };
});

import { createTopDownProjection, mountBackdrop } from '../src/render/index.js';

describe('top-down projection', () => {
  it('converts between world and screen coordinates cleanly', () => {
    const proj = createTopDownProjection({ tileSize: 32, originPx: 100, originPy: 200 });
    expect(proj.mode).toBe('top-down');
    expect(proj.worldToScreen(worldPoint(0, 0))).toEqual({ px: 100, py: 200 });
    expect(proj.worldToScreen(worldPoint(-1.5, 2.25))).toEqual({ px: 52, py: 272 });
    expect(proj.screenToWorld({ px: 52, py: 272 })).toEqual({ x: -1.5, y: 2.25 });
  });

  it('throws RangeError when tileSize is non-positive or non-finite', () => {
    expect(() => createTopDownProjection({ tileSize: 0, originPx: 0, originPy: 0 })).toThrow(
      RangeError,
    );
    expect(() => createTopDownProjection({ tileSize: -16, originPx: 0, originPy: 0 })).toThrow(
      RangeError,
    );
    expect(() =>
      createTopDownProjection({ tileSize: Number.NaN, originPx: 0, originPy: 0 }),
    ).toThrow(RangeError);
    expect(() =>
      createTopDownProjection({ tileSize: Number.POSITIVE_INFINITY, originPx: 0, originPy: 0 }),
    ).toThrow(RangeError);
  });
});

describe('backdrop renderer', () => {
  const prevResizeObserver = (globalThis as Record<string, unknown>).ResizeObserver;
  let cleanupDom: (() => void) | null = null;

  afterEach(() => {
    pixiMockState.initError = null;
    pixiMockState.onInitStart = null;
    pixiMockState.apps.length = 0;
    pixiMockState.containers.length = 0;
    cleanupDom?.();
    cleanupDom = null;
    if (prevResizeObserver === undefined) {
      delete (globalThis as Record<string, unknown>).ResizeObserver;
    } else {
      (globalThis as Record<string, unknown>).ResizeObserver = prevResizeObserver;
    }
  });

  it('falls back cleanly in headless Node environments without window or document', async () => {
    const host = { dataset: {} as Record<string, string> } as unknown as HTMLElement;
    const controller = await mountBackdrop(host, { reducedMotion: false, highContrast: false });
    expect(controller.mode).toBe('fallback');
    expect(host.dataset.renderer).toBe('fallback');
    expect(() => controller.updateOptions({ highContrast: true })).not.toThrow();
    expect(() => controller.destroy()).not.toThrow();
  });

  it('mounts PixiJS scene, handles ticker, resize, WebGL context loss/restore, and destroys cleanly', async () => {
    const dom = installMockDom();
    cleanupDom = dom.restore;

    const observedTargets: unknown[] = [];
    const resizeState: { cb: (() => void) | null } = { cb: null };
    let disconnectCount = 0;

    class MockResizeObserver {
      constructor(cb: () => void) {
        resizeState.cb = cb;
      }
      observe(target: unknown): void {
        observedTargets.push(target);
      }
      disconnect(): void {
        disconnectCount += 1;
      }
    }
    (globalThis as Record<string, unknown>).ResizeObserver = MockResizeObserver;

    const host = dom.document.createElement('div');
    host.clientWidth = 1024;
    host.clientHeight = 768;
    host.innerHTML = '<span>stale</span>';

    const controller = await mountBackdrop(host as unknown as HTMLElement, {
      reducedMotion: false,
      highContrast: false,
    });

    expect(controller.mode).toBe('pixijs');
    expect(host.dataset.renderer).toBe('pixijs');
    expect(host.children).toHaveLength(1);
    const canvas = host.children[0]!;
    expect(canvas.className).toBe('backdrop-canvas');
    expect(canvas.getAttribute('aria-hidden')).toBe('true');
    expect(observedTargets).toEqual([host]);

    const appRecord = pixiMockState.apps[0]!;
    expect(appRecord.tickerCallbacks).toHaveLength(1);
    const tick = appRecord.tickerCallbacks[0]!;

    // Container[1] is emberLayer (Container[0] is sceneRoot). 28 embers are added.
    const emberLayer = pixiMockState.containers[1]!;
    expect(emberLayer.children).toHaveLength(28);
    const firstEmber = emberLayer.children[0] as { x: number; y: number };
    const startY = firstEmber.y;

    // Animated tick moves embers upward
    tick({ deltaMS: 50 });
    expect(firstEmber.y).toBeLessThan(startY);

    // Repeated ticks cause embers to wrap around from top (< -12) back to bottom (height + 12)
    let wrapped = false;
    let prevY = firstEmber.y;
    for (let i = 0; i < 1000; i += 1) {
      tick({ deltaMS: 100 });
      if (firstEmber.y > prevY) {
        wrapped = true;
        break;
      }
      prevY = firstEmber.y;
    }
    expect(wrapped).toBe(true);

    // WebGL context loss and restoration toggles dataset and opacity
    const lostEvent = createMockEvent('webglcontextlost');
    canvas.dispatchEvent(lostEvent);
    expect(lostEvent.defaultPrevented).toBe(true);
    expect(host.dataset.renderer).toBe('fallback');
    expect(canvas.style.opacity).toBe('0');

    canvas.dispatchEvent(createMockEvent('webglcontextrestored'));
    expect(host.dataset.renderer).toBe('pixijs');
    expect(canvas.style.opacity).toBe('1');

    // ResizeObserver triggers resize only when host dimensions change
    resizeState.cb?.();
    expect(appRecord.resizeCalls).toHaveLength(0);

    host.clientWidth = 1440;
    host.clientHeight = 900;
    resizeState.cb?.();
    expect(appRecord.resizeCalls).toEqual([{ w: 1440, h: 900 }]);

    // Update options into reducedMotion + highContrast mode
    controller.updateOptions({ reducedMotion: true, highContrast: true });
    tick({ deltaMS: 16 });
    const sceneRoot = pixiMockState.containers[0]!;
    const glowLeft = sceneRoot.children[3] as { alpha: number };
    const glowRight = sceneRoot.children[4] as { alpha: number };
    expect(glowLeft.alpha).toBe(1);
    expect(glowRight.alpha).toBe(1);

    // Destroy cleans up listeners/observer and is idempotent
    controller.destroy();
    controller.destroy();
    expect(disconnectCount).toBe(1);
    expect(appRecord.destroyCalls).toHaveLength(1);
    expect(dom.window.listeners.get('resize')?.size ?? 0).toBe(0);
    expect(canvas.listeners.get('webglcontextlost')?.size ?? 0).toBe(0);
    expect(canvas.listeners.get('webglcontextrestored')?.size ?? 0).toBe(0);
  });

  it('falls back gracefully when PixiJS initialization fails', async () => {
    const dom = installMockDom();
    cleanupDom = dom.restore;
    pixiMockState.initError = new Error('WebGL unsupported');

    const host = dom.document.createElement('div');
    const controller = await mountBackdrop(host as unknown as HTMLElement, {
      reducedMotion: false,
      highContrast: false,
    });

    expect(controller.mode).toBe('fallback');
    expect(host.dataset.renderer).toBe('fallback');
    expect(pixiMockState.apps[0]?.destroyCalls).toHaveLength(1);
  });
});
