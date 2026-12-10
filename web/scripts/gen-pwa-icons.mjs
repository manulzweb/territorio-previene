/* global URL, Buffer, process, console */
/**
 * Renders the PNG icons the PWA manifest, iOS and push notifications need from public/favicon.svg.
 * Run: node scripts/gen-pwa-icons.mjs   (needs Chromium: PW_CHROMIUM_PATH or Playwright's own).
 * Icons are committed; rerun only when the brand mark changes.
 */
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8').trim();
const out = new URL('../public/icons/', import.meta.url);
mkdirSync(out, { recursive: true });
const BG = '#0b2e3a';
const dataUrl = (markup) => `data:image/svg+xml;base64,${Buffer.from(markup).toString('base64')}`;

// Full-bleed square (no transparent corners): maskable icons and the iOS home screen icon.
const inner = svg
  .replace(/^<svg[^>]*>/, '')
  .replace(/<\/svg>$/, '')
  .replace(/<rect[^>]*\/>/, '');
const bleed = (scale) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" fill="${BG}"/>` +
  `<g transform="translate(${24 - 24 * scale} ${24 - 24 * scale}) scale(${scale})">${inner}</g></svg>`;
// Android status bar badge: white silhouette of the roof on transparent.
const badge =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><path d="M7 27 24 10.5 41 27" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 37c4.5-5 9-5 13.5 0s9 5 13.5 0 6-3.8 8-1.7" fill="none" stroke="#fff" stroke-width="4.4" stroke-linecap="round"/></svg>';

const files = [
  ['icon-192.png', svg, 192],
  ['icon-512.png', svg, 512],
  ['icon-maskable-512.png', bleed(1), 512],
  ['apple-touch-icon.png', bleed(1), 180],
  ['badge-72.png', badge, 72],
];

const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined });
try {
  for (const [name, markup, size] of files) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    // The SVG has no intrinsic size, so it fills the viewport.
    await page.goto(dataUrl(markup));
    writeFileSync(
      new URL(name, out),
      await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } }),
    );
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(`Wrote ${files.length} icons to public/icons/`);
