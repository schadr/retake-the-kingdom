// SPDX-License-Identifier: GPL-3.0-only
import { Application, Container, Graphics } from 'pixi.js';
import { createPrng, worldPoint } from '../sim/index.js';
import { createTopDownProjection } from './projection.js';

export interface BackdropOptions {
  reducedMotion: boolean;
  highContrast: boolean;
}

export interface BackdropController {
  readonly mode: 'pixijs' | 'fallback';
  updateOptions(options: Partial<BackdropOptions>): void;
  destroy(): void;
}

interface EmberParticle {
  graphic: Graphics;
  baseX: number;
  y: number;
  speedY: number;
  driftAmp: number;
  driftFreq: number;
  phase: number;
  baseAlpha: number;
}

const PALETTE = {
  bgDeep: 0x0b0e12,
  bgDeepHighContrast: 0x050608,
  basaltDark: 0x141920,
  basaltMid: 0x1c232d,
  basaltLight: 0x262f3c,
  ironDark: 0x1e2228,
  ironEdge: 0x3b424d,
  bronzeDark: 0x4b351e,
  bronzeMid: 0x7c5426,
  amberGlow: 0xf09d35,
  amberCore: 0xffd07a,
  ember: 0xffa63f,
  seamLine: 0x0e1217,
} as const;

/**
 * Renders an atmospheric 2D subterranean scene of Vardun's sealed gatehouse
 * behind the starting page using PixiJS v8. Falls back cleanly to the CSS-only
 * atmosphere if WebGL/canvas initialization fails or is unavailable.
 */
export async function mountBackdrop(
  host: HTMLElement,
  initialOptions: BackdropOptions,
): Promise<BackdropController> {
  let options: BackdropOptions = { ...initialOptions };

  // Avoid failing loudly in headless or canvas-less environments.
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    host.dataset.renderer = 'fallback';
    return createFallbackController();
  }

  let app: Application | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let destroyed = false;

  const sceneRoot = new Container();
  const floorLayer = new Graphics();
  const archLayer = new Graphics();
  const gateLayer = new Graphics();
  const glowLeft = new Graphics();
  const glowRight = new Graphics();
  const emberLayer = new Container();
  const vignetteLayer = new Graphics();
  const embers: EmberParticle[] = [];

  let width = Math.max(host.clientWidth || window.innerWidth || 1280, 320);
  let height = Math.max(host.clientHeight || window.innerHeight || 720, 240);
  let elapsed = 0;

  const buildEmbers = (): void => {
    emberLayer.removeChildren().forEach((child) => child.destroy());
    embers.length = 0;

    const prng = createPrng('VARDUN-EMBERS');
    const count = 28;
    for (let i = 0; i < count; i += 1) {
      const g = new Graphics();
      const radius = 1.1 + prng.nextFloat() * 1.9;
      g.circle(0, 0, radius).fill({
        color: i % 3 === 0 ? PALETTE.amberCore : PALETTE.ember,
        alpha: 0.72,
      });

      const baseX = (0.14 + prng.nextFloat() * 0.72) * width;
      const y = prng.nextFloat() * height;
      g.x = baseX;
      g.y = y;

      const baseAlpha = 0.22 + prng.nextFloat() * 0.45;
      g.alpha = baseAlpha;

      emberLayer.addChild(g);
      embers.push({
        graphic: g,
        baseX,
        y,
        speedY: 9 + prng.nextFloat() * 18,
        driftAmp: 10 + prng.nextFloat() * 24,
        driftFreq: 0.35 + prng.nextFloat() * 0.65,
        phase: prng.nextFloat() * Math.PI * 2,
        baseAlpha,
      });
    }
  };

  const drawGlow = (
    target: Graphics,
    cx: number,
    cy: number,
    baseRadius: number,
    intensity: number,
  ): void => {
    target.clear();
    const rings = [
      { scale: 1.0, alpha: 0.035 * intensity, color: PALETTE.amberGlow },
      { scale: 0.7, alpha: 0.06 * intensity, color: PALETTE.amberGlow },
      { scale: 0.42, alpha: 0.1 * intensity, color: PALETTE.amberGlow },
      { scale: 0.2, alpha: 0.18 * intensity, color: PALETTE.amberCore },
      { scale: 0.055, alpha: 0.7 * intensity, color: PALETTE.amberCore },
    ];
    for (const ring of rings) {
      target.circle(cx, cy, baseRadius * ring.scale).fill({
        color: ring.color,
        alpha: ring.alpha,
      });
    }
  };

  const layoutScene = (): void => {
    const cx = width * 0.5;
    const floorHorizonY = height * 0.62;
    const gateW = Math.min(width * 0.46, 540);
    const gateH = Math.min(height * 0.58, 430);
    const gateTopY = floorHorizonY - gateH * 0.78;
    const gateBottomY = floorHorizonY + gateH * 0.08;
    const wallOpacity = options.highContrast ? 0.55 : 1.0;

    // Top-down flagstone grid in the foreground courtyard, mapped via the projection adapter.
    floorLayer.clear();
    floorLayer
      .rect(0, 0, width, height)
      .fill({ color: options.highContrast ? PALETTE.bgDeepHighContrast : PALETTE.bgDeep });

    const tileSize = Math.max(44, Math.round(Math.min(width, height) / 14));
    const projection = createTopDownProjection({
      tileSize,
      originPx: cx,
      originPy: floorHorizonY,
    });
    const cols = Math.ceil(width / tileSize / 2) + 2;
    const rows = Math.ceil((height - floorHorizonY) / tileSize) + 2;

    floorLayer
      .rect(0, floorHorizonY, width, height - floorHorizonY)
      .fill({ color: PALETTE.basaltDark, alpha: 0.88 * wallOpacity });

    for (let gy = 0; gy < rows; gy += 1) {
      for (let gx = -cols; gx <= cols; gx += 1) {
        const tl = projection.worldToScreen(worldPoint(gx, gy));
        const checkerboard = Math.abs(gx + gy) % 2 === 0;
        const distFade = Math.max(0.18, 1 - Math.abs(gx) / (cols + 1));
        floorLayer
          .rect(tl.px + 1, tl.py + 1, tileSize - 2, tileSize - 2)
          .fill({
            color: checkerboard ? PALETTE.basaltDark : PALETTE.basaltMid,
            alpha: (0.28 + distFade * 0.25) * wallOpacity,
          });
      }
    }

    // Carved dwarven highway causeway leading toward the gatehouse.
    const roadHalfTop = gateW * 0.28;
    const roadHalfBottom = Math.min(width * 0.42, gateW * 0.82);
    floorLayer
      .poly([
        cx - roadHalfTop,
        gateBottomY,
        cx + roadHalfTop,
        gateBottomY,
        cx + roadHalfBottom,
        height,
        cx - roadHalfBottom,
        height,
      ])
      .fill({ color: PALETTE.basaltMid, alpha: 0.72 * wallOpacity });

    floorLayer
      .moveTo(cx - roadHalfTop, gateBottomY)
      .lineTo(cx - roadHalfBottom, height)
      .moveTo(cx + roadHalfTop, gateBottomY)
      .lineTo(cx + roadHalfBottom, height)
      .stroke({ color: PALETTE.bronzeDark, width: 2, alpha: 0.55 * wallOpacity });

    // Vaulted cavern stone arches receding into depth.
    archLayer.clear();
    const archCount = 3;
    for (let i = 0; i < archCount; i += 1) {
      const span = gateW * (1.28 + i * 0.42);
      const thickness = Math.max(18, width * 0.025);
      const pillarTop = Math.max(0, gateTopY - i * 48 - 80);
      const leftX = cx - span * 0.5;
      const rightX = cx + span * 0.5;
      const alpha = (0.55 - i * 0.14) * wallOpacity;

      archLayer
        .rect(leftX - thickness, pillarTop, thickness, height - pillarTop)
        .fill({ color: PALETTE.basaltMid, alpha });
      archLayer
        .rect(rightX, pillarTop, thickness, height - pillarTop)
        .fill({ color: PALETTE.basaltMid, alpha });

      // Beveled dwarven keystone collar across pillar tops.
      archLayer
        .rect(leftX - thickness - 4, gateTopY + 12, thickness + 8, 12)
        .fill({ color: PALETTE.ironEdge, alpha: alpha * 0.7 });
      archLayer
        .rect(rightX - 4, gateTopY + 12, thickness + 8, 12)
        .fill({ color: PALETTE.ironEdge, alpha: alpha * 0.7 });
    }

    // Vardun's sealed gatehouse silhouette centered behind the main menu.
    gateLayer.clear();
    const framePad = Math.max(22, gateW * 0.08);
    const outerLeft = cx - gateW * 0.5 - framePad;
    const outerW = gateW + framePad * 2;
    const gateInnerH = gateBottomY - gateTopY;

    // Massive carved outer monolith.
    gateLayer
      .rect(outerLeft, gateTopY - framePad, outerW, gateInnerH + framePad)
      .fill({ color: PALETTE.basaltLight, alpha: 0.78 * wallOpacity })
      .stroke({ color: PALETTE.ironEdge, width: 2, alpha: 0.65 * wallOpacity });

    // Stepped angular dwarven lintel above the gate.
    gateLayer
      .poly([
        outerLeft - 24,
        gateTopY - framePad + 14,
        outerLeft + 18,
        gateTopY - framePad - 24,
        outerLeft + outerW - 18,
        gateTopY - framePad - 24,
        outerLeft + outerW + 24,
        gateTopY - framePad + 14,
      ])
      .fill({ color: PALETTE.ironDark, alpha: 0.92 * wallOpacity })
      .stroke({ color: PALETTE.bronzeMid, width: 2, alpha: 0.55 * wallOpacity });

    // Inner recessed doorway slab.
    const doorLeft = cx - gateW * 0.34;
    const doorW = gateW * 0.68;
    const doorTop = gateTopY + framePad * 0.45;
    const doorH = gateBottomY - doorTop;
    const chamfer = doorW * 0.14;

    gateLayer
      .poly([
        doorLeft + chamfer,
        doorTop,
        doorLeft + doorW - chamfer,
        doorTop,
        doorLeft + doorW,
        doorTop + chamfer * 0.85,
        doorLeft + doorW,
        gateBottomY,
        doorLeft,
        gateBottomY,
        doorLeft,
        doorTop + chamfer * 0.85,
      ])
      .fill({ color: PALETTE.ironDark, alpha: 0.96 })
      .stroke({ color: PALETTE.bronzeMid, width: 2.5, alpha: 0.72 * wallOpacity });

    // Center seal seam between the twin sealed gate leaves.
    gateLayer
      .moveTo(cx, doorTop)
      .lineTo(cx, gateBottomY)
      .stroke({ color: PALETTE.seamLine, width: 4, alpha: 0.95 });

    // Subtle geometric bronze bands & central diamond lock rune.
    for (const ratio of [0.28, 0.54, 0.8]) {
      const bandY = doorTop + doorH * ratio;
      gateLayer
        .moveTo(doorLeft + 8, bandY)
        .lineTo(doorLeft + doorW - 8, bandY)
        .stroke({ color: PALETTE.bronzeDark, width: 2, alpha: 0.7 * wallOpacity });
    }
    const lockY = doorTop + doorH * 0.54;
    const lockR = Math.max(16, Math.min(28, doorW * 0.08));
    gateLayer
      .poly([cx, lockY - lockR, cx + lockR, lockY, cx, lockY + lockR, cx - lockR, lockY])
      .fill({ color: PALETTE.bronzeDark, alpha: 0.85 * wallOpacity })
      .stroke({ color: PALETTE.amberGlow, width: 1.5, alpha: 0.65 * wallOpacity });

    // Twin wall braziers flanking Vardun's sealed gates.
    const brazierOffsetX = gateW * 0.5 + framePad * 0.95;
    const brazierY = doorTop + doorH * 0.44;
    for (const dir of [-1, 1]) {
      const bx = cx + dir * brazierOffsetX;
      // Iron sconce pedestal
      gateLayer
        .rect(bx - 10, brazierY, 20, gateBottomY - brazierY)
        .fill({ color: PALETTE.ironDark, alpha: 0.92 * wallOpacity })
        .stroke({ color: PALETTE.ironEdge, width: 1, alpha: 0.6 * wallOpacity });
      // Brazier bowl
      gateLayer
        .poly([
          bx - 18,
          brazierY - 6,
          bx + 18,
          brazierY - 6,
          bx + 12,
          brazierY + 8,
          bx - 12,
          brazierY + 8,
        ])
        .fill({ color: PALETTE.bronzeDark, alpha: 0.95 * wallOpacity })
        .stroke({ color: PALETTE.bronzeMid, width: 1.5, alpha: 0.8 * wallOpacity });
    }

    const glowRadius = Math.max(140, Math.min(width * 0.28, 300));
    const glowIntensity = options.highContrast ? 0.45 : 1.0;
    drawGlow(glowLeft, cx - brazierOffsetX, brazierY - 12, glowRadius, glowIntensity);
    drawGlow(glowRight, cx + brazierOffsetX, brazierY - 12, glowRadius, glowIntensity);

    // Subtle edge vignette to anchor UI readability.
    vignetteLayer.clear();
    const border = Math.min(width, height) * 0.14;
    vignetteLayer.rect(0, 0, width, border * 0.7).fill({ color: 0x05070a, alpha: 0.5 });
    vignetteLayer
      .rect(0, height - border * 0.9, width, border * 0.9)
      .fill({ color: 0x05070a, alpha: 0.62 });
  };

  try {
    app = new Application();
    await app.init({
      width,
      height,
      background: PALETTE.bgDeep,
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
      preference: 'webgl',
    });

    if (destroyed) {
      app.destroy(true, { children: true });
      return createFallbackController();
    }

    canvas = app.canvas;
    canvas.className = 'backdrop-canvas';
    canvas.setAttribute('aria-hidden', 'true');

    const handleContextLost = (event: Event): void => {
      event.preventDefault();
      host.dataset.renderer = 'fallback';
      if (canvas) {
        canvas.style.opacity = '0';
      }
    };

    const handleContextRestored = (): void => {
      host.dataset.renderer = 'pixijs';
      if (canvas) {
        canvas.style.opacity = '1';
      }
      layoutScene();
    };

    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    sceneRoot.addChild(floorLayer, archLayer, gateLayer, glowLeft, glowRight, emberLayer, vignetteLayer);
    app.stage.addChild(sceneRoot);

    layoutScene();
    buildEmbers();

    host.innerHTML = '';
    host.appendChild(canvas);
    host.dataset.renderer = 'pixijs';

    const resizeToHost = (): void => {
      if (!app || destroyed) {
        return;
      }
      const nextWidth = Math.max(host.clientWidth || window.innerWidth || 1280, 320);
      const nextHeight = Math.max(host.clientHeight || window.innerHeight || 720, 240);
      if (nextWidth === width && nextHeight === height) {
        return;
      }
      width = nextWidth;
      height = nextHeight;
      app.renderer.resize(width, height);
      layoutScene();
      buildEmbers();
    };

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(resizeToHost);
      resizeObserver.observe(host);
    }
    window.addEventListener('resize', resizeToHost);

    const tick = (ticker: { deltaMS: number }): void => {
      if (destroyed) {
        return;
      }
      if (options.reducedMotion) {
        glowLeft.alpha = 1;
        glowRight.alpha = 1;
        return;
      }

      const dt = Math.min(ticker.deltaMS, 100) / 1000;
      elapsed += dt;

      // Subtle torchlight flicker on the twin gatehouse braziers.
      glowLeft.alpha =
        0.86 + Math.sin(elapsed * 4.7) * 0.07 + Math.sin(elapsed * 11.3) * 0.04;
      glowRight.alpha =
        0.88 + Math.sin(elapsed * 5.2 + 1.4) * 0.065 + Math.cos(elapsed * 9.8) * 0.035;

      // Slow upward drift of warm embers and cavern dust.
      for (const ember of embers) {
        ember.y -= ember.speedY * dt;
        if (ember.y < -12) {
          ember.y = height + 12;
        }
        ember.graphic.y = ember.y;
        ember.graphic.x =
          ember.baseX + Math.sin(elapsed * ember.driftFreq + ember.phase) * ember.driftAmp;
        ember.graphic.alpha =
          ember.baseAlpha * (0.68 + 0.32 * Math.sin(elapsed * 1.9 + ember.phase));
      }
    };

    app.ticker.add(tick);

    return {
      mode: 'pixijs',
      updateOptions(next: Partial<BackdropOptions>): void {
        options = { ...options, ...next };
        layoutScene();
      },
      destroy(): void {
        if (destroyed) {
          return;
        }
        destroyed = true;
        window.removeEventListener('resize', resizeToHost);
        resizeObserver?.disconnect();
        if (canvas) {
          canvas.removeEventListener('webglcontextlost', handleContextLost);
          canvas.removeEventListener('webglcontextrestored', handleContextRestored);
        }
        app?.destroy(true, { children: true });
        app = null;
      },
    };
  } catch {
    app?.destroy(true, { children: true });
    host.dataset.renderer = 'fallback';
    return createFallbackController();
  }
}

function createFallbackController(): BackdropController {
  return {
    mode: 'fallback',
    updateOptions(): void {
      // CSS atmosphere updates via data attributes on <html>.
    },
    destroy(): void {
      // No WebGL resources to dispose.
    },
  };
}
