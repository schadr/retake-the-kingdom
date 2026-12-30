// SPDX-License-Identifier: GPL-3.0-only
import type { ViewMode, WorldPoint } from '../sim/index.js';

export interface ScreenPoint {
  readonly px: number;
  readonly py: number;
}

/**
 * Swappable view-projection interface kept strictly inside the rendering layer.
 * v1 provides a 2D top-down orthogonal projection; an isometric 2:1 adapter can
 * implement the same interface later without touching simulation logic.
 */
export interface ViewProjection {
  readonly mode: ViewMode;
  worldToScreen(point: WorldPoint): ScreenPoint;
  screenToWorld(screen: ScreenPoint): WorldPoint;
}

export interface TopDownProjectionOptions {
  readonly tileSize: number;
  readonly originPx: number;
  readonly originPy: number;
}

export function createTopDownProjection(options: TopDownProjectionOptions): ViewProjection {
  const { tileSize, originPx, originPy } = options;
  if (!Number.isFinite(tileSize) || tileSize <= 0) {
    throw new RangeError(`Expected positive finite tileSize, received ${tileSize}`);
  }

  return {
    mode: 'top-down',
    worldToScreen(point: WorldPoint): ScreenPoint {
      return {
        px: originPx + point.x * tileSize,
        py: originPy + point.y * tileSize,
      };
    },
    screenToWorld(screen: ScreenPoint): WorldPoint {
      return {
        x: (screen.px - originPx) / tileSize,
        y: (screen.py - originPy) / tileSize,
      };
    },
  };
}
