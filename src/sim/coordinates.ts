// SPDX-License-Identifier: GPL-3.0-only

/**
 * Canonical projection-agnostic logical world coordinate.
 * Pixel scaling, camera tilt, and diamond/isometric transforms belong strictly
 * in the rendering adapter (see docs/adr/0001-platform-selection.md).
 */
export interface WorldPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * Integer logical tile coordinate within The Underways grid.
 */
export interface GridCoord {
  readonly x: number;
  readonly y: number;
}

export function worldPoint(x: number, y: number): WorldPoint {
  return { x, y };
}

export function gridCoord(x: number, y: number): GridCoord {
  return { x: Math.trunc(x), y: Math.trunc(y) };
}

export function addPoints(a: WorldPoint, b: WorldPoint): WorldPoint {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function toGridCoord(point: WorldPoint): GridCoord {
  return { x: Math.floor(point.x), y: Math.floor(point.y) };
}

export function manhattanDistance(a: GridCoord, b: GridCoord): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function euclideanDistance(a: WorldPoint, b: WorldPoint): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

export function pointsEqual(a: WorldPoint, b: WorldPoint): boolean {
  return a.x === b.x && a.y === b.y;
}

export function coordKey(coord: GridCoord): string {
  return `${coord.x},${coord.y}`;
}
