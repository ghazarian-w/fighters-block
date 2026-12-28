// ESM smoke test: import js/app.js as a real ES module (with jsdom
// globals) so missing/extra imports and module cycles surface as
// link/runtime errors. The run*.mjs suites concatenate the sources,
// which cannot catch import mistakes — this can.
import fs from 'node:fs';
import { JSDOM } from 'jsdom';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  .replace(/<script[^>]*><\/script>/g, '');
const dom = new JSDOM(html, { url: 'http://127.0.0.1:8001/', pretendToBeVisual: true });
const w = dom.window;
w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
if (w.HTMLElement && !w.HTMLElement.prototype.scrollIntoView) {
  w.HTMLElement.prototype.scrollIntoView = () => {};
}
for (const [k, v] of Object.entries({
  window: w, document: w.document, navigator: w.navigator,
  localStorage: w.localStorage, location: w.location,
})) {
  try { globalThis[k] = v; } catch { Object.defineProperty(globalThis, k, { value: v, configurable: true }); }
}
if (w.requestAnimationFrame) globalThis.requestAnimationFrame = w.requestAnimationFrame.bind(w);

await import(new URL('../js/app.js', import.meta.url));
console.log('ESM smoke OK');
process.exit(0); // app timers keep the event loop alive; exit explicitly
