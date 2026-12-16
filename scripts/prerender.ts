import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';

// Renders the landing page to HTML after `vite build`, so search engines and
// AI crawlers that don't run JavaScript see its text instead of an empty page.
// The server sends dist/client/landing.html for "/" when it exists.
//
//   node scripts/prerender.ts   (the second half of npm run build)

const clientDir = fileURLToPath(new URL('../dist/client/', import.meta.url));
const outDir = fileURLToPath(new URL('../dist/prerender/', import.meta.url));

// Bundled for Node first: the page is written in TSX, which Node can't run.
await build({ logLevel: 'warn', build: { ssr: 'prerender.tsx', outDir, emptyOutDir: true } });
const { renderLanding } = (await import(pathToFileURL(`${outDir}prerender.js`).href)) as { renderLanding(): string };
const markup = renderLanding();
rmSync(outDir, { recursive: true, force: true });
// A broken render must fail the build rather than ship an empty page.
if (!markup.includes('<h1')) throw new Error('The pre-rendered landing page has no heading.');

const placeholder = '<div id="app"></div>';
const shell = readFileSync(`${clientDir}index.html`, 'utf8');
if (!shell.includes(placeholder)) throw new Error(`dist/client/index.html has no ${placeholder} to fill.`);
// A function, so a "$" in the page is not read as a replacement pattern.
writeFileSync(`${clientDir}landing.html`, shell.replace(placeholder, () => `<div id="app">${markup}</div>`));
console.log('Pre-rendered the landing page into dist/client/landing.html.');
