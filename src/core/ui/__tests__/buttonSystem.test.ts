// @vitest-environment node
import { describe, expect, it } from 'vitest';
import navIndicatorSource from '../../../components/ui/NavIndicatorGroup.tsx?raw';
import holdToDeleteSource from '../../../components/ui/HoldToDeleteButton.tsx?raw';

async function readIndexCss(): Promise<string> {
  const fsSpecifier = 'node:fs';
  const fsModule = (await import(/* @vite-ignore */ fsSpecifier)) as {
    readFileSync: (path: string, encoding: 'utf8') => string;
  };
  return fsModule.readFileSync('src/index.css', 'utf8');
}

describe('four-tier button system contract', () => {
  it('declares all five semantic button classes', async () => {
    const indexCss = await readIndexCss();
    const sectionMarker = '/* 全站四档分层微光弹压按钮体系 */';
    const sectionStart = indexCss.indexOf(sectionMarker);
    const buttonSection = sectionStart >= 0 ? indexCss.slice(sectionStart) : '';

    expect(sectionStart).toBeGreaterThanOrEqual(0);
    for (const cls of [
      '.ff-btn-cta',
      '.ff-btn-tactile',
      '.ff-btn-chip',
      '.ff-btn-card',
      '.ff-btn-icon',
    ]) {
      expect(buttonSection).toContain(cls);
    }
  });

  it('defines dual-theme adaptive glow and active tokens in both :root and light theme', async () => {
    const indexCss = await readIndexCss();
    const tokens = [
      '--btn-cta-active-bg',
      '--btn-glow-accent',
      '--btn-glow-emerald',
      '--btn-glow-rose',
      '--btn-glow-soft-accent',
      '--btn-glow-soft-emerald',
      '--btn-glow-soft-cyan',
      '--btn-glow-soft-rose',
      '--btn-glow-neutral',
      '--btn-card-glow',
    ];
    for (const token of tokens) {
      const matches = indexCss.match(new RegExp(`${token}:`, 'g')) ?? [];
      expect(matches.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('enforces hover isolation, focus-visible, disabled locks, reduced-motion, and forbids transition: all', async () => {
    const indexCss = await readIndexCss();
    const sectionMarker = '/* 全站四档分层微光弹压按钮体系 */';
    const sectionStart = indexCss.indexOf(sectionMarker);
    const buttonSection = sectionStart >= 0 ? indexCss.slice(sectionStart) : '';

    expect(buttonSection).toContain('@media (hover: hover) and (pointer: fine)');
    expect(buttonSection).toContain(':focus-visible');
    expect(buttonSection).toContain(':disabled');
    expect(buttonSection).toContain('@media (prefers-reduced-motion: reduce)');
    expect(buttonSection).not.toMatch(/transition\s*:\s*all\b/i);
  });

  it('keeps T4 physics-driven components exempt from ff-btn-* classes', () => {
    expect(navIndicatorSource).not.toContain('ff-btn-');
    expect(holdToDeleteSource).not.toContain('ff-btn-');
  });
});
