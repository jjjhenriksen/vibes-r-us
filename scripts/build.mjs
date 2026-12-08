import { build as viteBuild } from 'vite';
import { build as bundle } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { loadBrand } from './deployment-config.mjs';
const brand = await loadBrand(process.env.VIBES_BRAND_FILE);
// The Worker uses the same operating hours as the frontend; the logo is already in PAGE.
const workerBrand = { schedule: brand.schedule };
const manifestPath = process.env.VIBES_HOSTING_MANIFEST;
const manifest = manifestPath ? await readFile(manifestPath, 'utf8') : null;
if (manifest !== null) JSON.parse(manifest);
await viteBuild();
let page = await readFile('dist/index.html', 'utf8');
const favicon = (await readFile('assets/icon.svg')).toString('base64');
page = page.replace(/<link rel="icon"[^>]*>/, `<link rel="icon" href="data:image/svg+xml;base64,${favicon}" type="image/svg+xml"/>`);
const jsPath = page.match(/<script[^>]+src="([^"]+)"[^>]*><\/script>/)?.[1];
const cssPath = page.match(/<link[^>]+href="([^"]+\.css)"[^>]*>/)?.[1];
if (!jsPath || !cssPath) throw new Error('Missing frontend assets.');
const js = (await readFile('dist' + jsPath, 'utf8')).replace(/<\/script/gi, '<\\/script');
const css = await readFile('dist' + cssPath, 'utf8');
page = page.replace(/<script[^>]+src="[^"]+"[^>]*><\/script>/, () => `<script type="module" nonce="__CSP_NONCE__">${js}</script>`).replace(/<link[^>]+href="[^"]+\.css"[^>]*>/, () => `<style>${css}</style>`);
await writeFile('worker/page.generated.js', `export const PAGE = ${JSON.stringify(page)};\n`);
await mkdir('dist/server', { recursive: true });
await bundle({ entryPoints: ['worker/index.js'], outfile: 'dist/server/index.js', bundle: true, format: 'esm', platform: 'browser', target: 'es2022', minify: true, define: { __VIBES_BRAND__: JSON.stringify(workerBrand) } });
if (manifest !== null) {
  await mkdir('dist/.openai', { recursive: true });
  await writeFile('dist/.openai/hosting.json', manifest);
}
