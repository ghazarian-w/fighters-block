import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
const R = fileURLToPath(new URL('../', import.meta.url));
const html = fs.readFileSync(R + 'index.html', 'utf8').replace(/<script type="module"[^>]*><\/script>/, '');
const strip = (s) => s.replace(/import\s*\{[\s\S]*?\}\s*from\s*"[^"]+";/g, '').replace(/^export\s+/gm, '');
const code = [
  strip(fs.readFileSync(R + 'js/text.js', 'utf8')),
  strip(fs.readFileSync(R + 'js/data.js', 'utf8')),
  strip(fs.readFileSync(R + 'js/store.js', 'utf8')),
  strip(fs.readFileSync(R + 'js/state.js', 'utf8')),
  strip(fs.readFileSync(R + 'js/dom.js', 'utf8')),
  strip(fs.readFileSync(R + 'js/toast.js', 'utf8')),
  strip(fs.readFileSync(R + 'js/persistence.js', 'utf8')),
  strip(fs.readFileSync(R + 'js/i18n.js', 'utf8')),
  strip(fs.readFileSync(R + 'js/critic.js', 'utf8')),
  strip(fs.readFileSync(R + 'js/progression.js', 'utf8')),
  strip(fs.readFileSync(R + 'js/setup.js', 'utf8')),
  strip(fs.readFileSync(R + 'js/fight.js', 'utf8')),
  strip(fs.readFileSync(R + 'js/app.js', 'utf8'))
].join('\n;\n');
let fails = 0;
const check = (name, cond, extra = '') => { console.log(cond ? 'ok  ' : 'FAIL', name, extra || ''); if (!cond) fails++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function makeDom(seed, navLang) {
  const dom = new JSDOM(html, { url: 'http://127.0.0.1:8001/', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window;
  if (navLang) {
    try {
      Object.defineProperty(w.navigator, 'languages', { value: [navLang], configurable: true });
      Object.defineProperty(w.navigator, 'language', { value: navLang, configurable: true });
    } catch (e) { console.log('navLang stub failed:', e.message); }
  }
  w.matchMedia = () => ({ matches: false, addEventListener(){}, removeEventListener(){} });
  if (seed) w.localStorage.setItem('fightersblock.v1', JSON.stringify(seed));
  w.eval(code);
  return { w, d: w.document, $: (id) => w.document.getElementById(id) };
}
function stubClipboard(w, readText) {
  Object.defineProperty(w.navigator, 'clipboard', { value: { readText }, configurable: true });
}
const savedState = (w) => JSON.parse(w.localStorage.getItem('fightersblock.v1') || '{}');

// .md accepted by setup + fight file inputs
{
  const { $ } = makeDom(null);
  check('setup file input accepts .md', $('setupImportInput').getAttribute('accept').includes('.md'), $('setupImportInput').getAttribute('accept'));
  check('fight file input accepts .md', $('importInput').getAttribute('accept').includes('.md'), $('importInput').getAttribute('accept'));
  check('setup file input still accepts .txt', $('setupImportInput').getAttribute('accept').includes('.txt'));
}

// Typing: clipboard text imported before first fight
{
  const { w, d, $ } = makeDom(null);
  d.querySelector('[data-track="typing"]').click();
  stubClipboard(w, async () => 'clip typed words');
  $('setupClipboardBtn').click();
  await wait(40);
  check('Typing clipboard import stored', savedState(w).text === 'clip typed words' && $('editor').value === 'clip typed words');
  check('Typing clipboard status labelled', $('setupImportStatus').textContent.includes('Text ready from clipboard'), $('setupImportStatus').textContent);
  $('goalInput').value = '40';
  $('fightForm').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  await wait(10);
  const s = savedState(w).session;
  check('Typing clipboard text becomes target', !$('fightView').hidden && s && s.mode === 'type' && s.baseline === 'clip typed words' && $('editor').value === '', JSON.stringify(s));
}

// Empty clipboard must not erase an already-imported text
{
  const { w, d, $ } = makeDom(null);
  d.querySelector('[data-track="typing"]').click();
  const input = $('setupImportInput');
  Object.defineProperty(input, 'files', { value: [{ name: 'keep.md', text: async () => '# Keep me' }], configurable: true });
  input.dispatchEvent(new w.Event('change', { bubbles: true }));
  await wait(40);
  check('.md file import works on setup', savedState(w).text === '# Keep me' && $('setupImportStatus').textContent.includes('keep.md'), $('setupImportStatus').textContent);
  stubClipboard(w, async () => '');
  $('setupClipboardBtn').click();
  await wait(40);
  check('empty clipboard leaves ready text intact', savedState(w).text === '# Keep me' && $('editor').value === '# Keep me');
}

// Blocked clipboard: fallback paste box appears and manual paste imports
{
  const { w, d, $ } = makeDom(null);
  d.querySelector('[data-track="editing"]').click();
  stubClipboard(w, async () => { throw new Error('denied'); });
  $('setupClipboardBtn').click();
  await wait(40);
  check('blocked clipboard reveals paste fallback', $('setupPasteInput').hidden === false && $('setupPasteNote').hidden === false);
  $('setupPasteInput').value = 'fallback draft words';
  $('setupPasteInput').dispatchEvent(new w.Event('input', { bubbles: true }));
  await wait(20);
  check('fallback paste imports draft', savedState(w).text === 'fallback draft words' && $('setupImportStatus').textContent.includes('Draft ready from clipboard'), $('setupImportStatus').textContent);
  check('fallback box cleared/hidden after import', $('setupPasteInput').hidden === true && $('setupPasteInput').value === '');
}

// French clipboard label/status
{
  const { w, d, $ } = makeDom(null, 'fr-CA');
  d.querySelector('[data-track="typing"]').click();
  check('FR clipboard button label', $('setupClipboardBtn').textContent === 'Importer depuis le presse-papiers', $('setupClipboardBtn').textContent);
  stubClipboard(w, async () => 'bonjour monde');
  $('setupClipboardBtn').click();
  await wait(40);
  check('FR clipboard status', $('setupImportStatus').textContent.includes('Texte prêt depuis le presse-papiers'), $('setupImportStatus').textContent);
}

console.log(fails ? `${fails} FAILURES` : 'ALL PASS');
process.exit(fails ? 1 : 0);
