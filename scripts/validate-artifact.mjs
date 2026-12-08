import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadBrand } from './deployment-config.mjs';

const dist = new URL('../dist/', import.meta.url);
const source = await readFile(new URL('server/index.js', dist), 'utf8');
const manifest = await readFile(new URL('.openai/hosting.json', dist), 'utf8').catch(error => {
  if (error.code === 'ENOENT') return null;
  throw error;
});
if (process.env.VIBES_HOSTING_MANIFEST) {
  assert.deepEqual(JSON.parse(manifest ?? 'null'), JSON.parse(await readFile(process.env.VIBES_HOSTING_MANIFEST, 'utf8')));
} else {
  assert.equal(manifest, null, 'Default build must not contain a hosting manifest');
}

// Use a data URL to force ESM parsing and check the rendered Worker page.
const moduleUrl = 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
const { default: worker } = await import(moduleUrl);
assert.equal(typeof worker?.fetch, 'function');
const response = await worker.fetch(new Request('https://example.invalid/'), {});
assert.equal(response.status, 200);
assert.match(response.headers.get('content-security-policy'), /script-src 'nonce-/);
const html = await response.text();
assert.match(html, /<title>Vibes-R-Us<\/title>/);
assert.match(html, /href="data:image\/svg\+xml;base64,/);
assert.doesNotMatch(html, /__CSP_NONCE__/);
const brand = await loadBrand(process.env.VIBES_BRAND_FILE);
if (brand.logo) assert.ok(html.includes(brand.logo.src), 'Configured logo must be embedded');
console.log('Worker, embedded frontend, and hosting manifest checked');
