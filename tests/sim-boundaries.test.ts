// SPDX-License-Identifier: GPL-3.0-only
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const SIM_DIR = resolve(process.cwd(), 'src/sim');

function listTsFiles(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listTsFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.ts')) {
      files.push(full);
    }
  }
  return files;
}

describe('sim architectural boundaries (ADR 0001)', () => {
  it('contains zero DOM, Canvas, WebGL, PixiJS, persistence, or UI imports', () => {
    const files = listTsFiles(SIM_DIR);
    expect(files.length).toBeGreaterThan(0);

    const forbiddenImports = [
      /from\s+['"]pixi\.js['"]/,
      /from\s+['"]\.\.\/render\b/,
      /from\s+['"]\.\.\/ui\b/,
      /from\s+['"]\.\.\/persistence\b/,
    ];
    const forbiddenGlobals = [
      /\bwindow\b/,
      /\bdocument\b/,
      /\bHTMLElement\b/,
      /\bHTMLCanvasElement\b/,
      /\bCanvasRenderingContext2D\b/,
      /\bWebGLRenderingContext\b/,
      /\bWebGL2RenderingContext\b/,
      /\bindexedDB\b/,
      /\blocalStorage\b/,
      /\bnavigator\b/,
      /\brequestAnimationFrame\b/,
    ];

    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      // Strip single-line and block comments so architectural notes do not trigger false positives.
      const code = content
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');

      for (const pattern of forbiddenImports) {
        expect(code, `Forbidden import in ${file}: ${pattern}`).not.toMatch(pattern);
      }
      for (const pattern of forbiddenGlobals) {
        expect(code, `Forbidden browser/DOM global in ${file}: ${pattern}`).not.toMatch(pattern);
      }
    }
  });
});
