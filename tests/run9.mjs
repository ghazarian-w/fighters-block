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
  w.matchMedia = (q) => ({ matches: false, addEventListener(){}, removeEventListener(){} });
  if (seed) w.localStorage.setItem('fightersblock.v1', JSON.stringify(seed));
  w.eval(code);
  return { w, d: w.document, $: (id) => w.document.getElementById(id) };
}

async function importViaSetup($, w, name, text) {
  const input = $('setupImportInput');
  const file = { name, text: async () => text };
  try { Object.defineProperty(input, 'files', { value: [file], configurable: true }); }
  catch { input.files = [file]; }
  input.dispatchEvent(new w.Event('change', { bubbles: true }));
  await wait(30);
}

function savedState(w) {
  return JSON.parse(w.localStorage.getItem('fightersblock.v1') || '{}');
}

// ---------- Editing track setup import ----------
{
  const { w, d, $ } = makeDom(null);
  check('setup import hidden on Prose', $('setupImportPanel').hidden === true);
  d.querySelector('[data-track="editing"]').click();
  check('setup import visible on Editing', $('setupImportPanel').hidden === false);
  check('Editing setup import button label', $('setupImportBtn').textContent === 'Import the draft to rework', $('setupImportBtn').textContent);
  check('Editing status starts empty', $('setupImportStatus').textContent.includes('No draft yet'), $('setupImportStatus').textContent);
  await importViaSetup($, w, 'draft.txt', 'Hello brave new draft\nSecond line.');
  check('Editing import fills editor/state text', $('editor').value.includes('Hello brave new draft') && savedState(w).text.includes('Hello brave new draft'));
  check('Editing status names ready draft', $('setupImportStatus').textContent.includes('Draft ready') && $('setupImportStatus').textContent.includes('draft.txt'), $('setupImportStatus').textContent);
  $('goalInput').value = '3';
  $('fightForm').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  check('Editing imported draft starts fight', !$('fightView').hidden);
  check('Editing baseline is imported draft', savedState(w).session && savedState(w).session.baseline.includes('Hello brave new draft'), savedState(w).session && savedState(w).session.baseline);
  check('Editing diff view visible', $('diffView').hidden === false);
}

// ---------- Typing track: first action on the site ----------
{
  const { w, d, $ } = makeDom(null);
  d.querySelector('[data-track="typing"]').click();
  check('setup import visible on Typing', $('setupImportPanel').hidden === false);
  check('Typing setup import button label', $('setupImportBtn').textContent === 'Import the text to type', $('setupImportBtn').textContent);
  check('Typing status starts empty', $('setupImportStatus').textContent.includes('No text yet'), $('setupImportStatus').textContent);
  await importViaSetup($, w, 'practice.txt', 'abc def');
  check('Typing import stored before fight', savedState(w).text === 'abc def' && $('editor').value === 'abc def');
  check('Typing status names ready text', $('setupImportStatus').textContent.includes('Text ready') && $('setupImportStatus').textContent.includes('practice.txt') && $('setupImportStatus').textContent.includes('7 character'), $('setupImportStatus').textContent);
  $('goalInput').value = '40';
  $('fightForm').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  await wait(10);
  const saved = savedState(w);
  check('Typing imported text starts fight', !$('fightView').hidden);
  check('Typing target panel visible', $('typeTarget').hidden === false);
  check('Typing fight starts from blank editor', $('editor').value === '', JSON.stringify($('editor').value));
  check('Typing session baseline is imported text', saved.session && saved.session.mode === 'type' && saved.session.baseline === 'abc def' && saved.session.textLength === 7, JSON.stringify(saved.session));
  check('Typing target text displayed', $('typeTargetText').textContent.includes('abc def'), $('typeTargetText').textContent);
}

// ---------- French setup import labels/status ----------
{
  const { w, d, $ } = makeDom(null, 'fr-CA');
  d.querySelector('[data-track="typing"]').click();
  check('FR Typing setup import button label', $('setupImportBtn').textContent === 'Importer le texte à taper', $('setupImportBtn').textContent);
  await importViaSetup($, w, 'texte.txt', 'bonjour monde');
  check('FR Typing status ready in French', $('setupImportStatus').textContent.includes('Texte prêt') && $('setupImportStatus').textContent.includes('texte.txt'), $('setupImportStatus').textContent);
}

console.log(fails ? `${fails} FAILURES` : 'ALL PASS');
process.exit(fails ? 1 : 0);
