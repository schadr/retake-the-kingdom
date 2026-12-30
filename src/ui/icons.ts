// SPDX-License-Identifier: GPL-3.0-only

/**
 * Small crisp inline SVG emblems with zero external asset or network dependencies.
 */
export function createGateCrestSvg(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 64 48');
  svg.setAttribute('width', '64');
  svg.setAttribute('height', '48');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('crest-svg');

  const path = (d: string, attrs: Record<string, string>): SVGPathElement => {
    const el = document.createElementNS(ns, 'path');
    el.setAttribute('d', d);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, v);
    }
    return el;
  };

  // Dwarven diamond crown flanked by stylized gatehouse pilasters
  svg.append(
    path('M4 42 H60', { stroke: 'currentColor', 'stroke-width': '2', fill: 'none', opacity: '0.65' }),
    path('M14 42 V18 L24 10 H40 L50 18 V42', {
      stroke: 'currentColor',
      'stroke-width': '2',
      fill: 'rgba(232, 162, 62, 0.08)',
    }),
    path('M22 42 V22 L28 17 H36 L42 22 V42', {
      stroke: 'currentColor',
      'stroke-width': '1.6',
      fill: 'none',
      opacity: '0.85',
    }),
    path('M32 42 V17', { stroke: 'currentColor', 'stroke-width': '1.4', opacity: '0.75' }),
    path('M32 23 L37 29 L32 35 L27 29 Z', {
      fill: 'currentColor',
      opacity: '0.9',
    }),
    path('M8 42 V25 H12 V42 M52 42 V25 H56 V42', {
      stroke: 'currentColor',
      'stroke-width': '1.5',
      fill: 'none',
      opacity: '0.55',
    }),
  );

  return svg;
}

export function createDiamondBulletSvg(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 12 12');
  svg.setAttribute('width', '10');
  svg.setAttribute('height', '10');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('menu-diamond');

  const polygon = document.createElementNS(ns, 'polygon');
  polygon.setAttribute('points', '6,1 11,6 6,11 1,6');
  polygon.setAttribute('fill', 'currentColor');
  svg.append(polygon);
  return svg;
}
