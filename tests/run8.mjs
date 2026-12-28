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
const expForLevel = (level) => { if (level <= 1) return 0; const t = 37 * (level - 1) + 11; return Math.max(0, Math.ceil((t * t - 633) / 128)); };

function makeDom(seed, navLang, darkMode) {
  const dom = new JSDOM(html, { url: 'http://127.0.0.1:8001/', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window;
  if (navLang) {
    try {
      Object.defineProperty(w.navigator, 'languages', { value: [navLang], configurable: true });
      Object.defineProperty(w.navigator, 'language', { value: navLang, configurable: true });
    } catch (e) { console.log('navLang stub failed:', e.message); }
  }
  w.matchMedia = (q) => ({ matches: !!darkMode && q.includes('prefers-color-scheme: dark'), addEventListener(){}, removeEventListener(){} });
  if (seed) w.localStorage.setItem('fightersblock.v1', JSON.stringify(seed));
  w.eval(code);
  return { w, d: w.document, $: (id) => w.document.getElementById(id) };
}
const slotLabels = ($, grid='heroGrid') => [...$(grid).children].map((b) => b.getAttribute('aria-label'));
const slotBadges = ($, grid='heroGrid') => [...$(grid).children].map((b) => { const s = b.querySelector('.unlock-badge'); return s ? s.textContent : null; });
const slotSrcs = ($, grid='heroGrid') => [...$(grid).children].map((b) => b.querySelector('img').getAttribute('src'));
const EXPECTED_BADGES = [null, null, 'Lv 7', 'Lv 13', 'Lv 19', 'Lv 25', 'Lv 36', 'Lv 47', 'Lv 58'];

// ---------- Part A: fresh save — obscuring, badges, order of first two ----------
{
  const { d, $ } = makeDom(null);
  check('prose grid has 9 slots', $('heroGrid').children.length === 9);
  check('fight enabled by default on load (slime preselected)', !$('fightBtn').disabled);
  let labels = slotLabels($);
  check('prose slot 1 is Red (free)', labels[0] === 'Red', labels[0]);
  check('prose slot 2 is Ghostwriter (free)', labels[1] === 'Ghostwriter', labels[1]);
  check('prose badges follow 7/13/19/25/36/47/58', JSON.stringify(slotBadges($)) === JSON.stringify(EXPECTED_BADGES), JSON.stringify(slotBadges($)));
  check('locked prose slot obscured with ? placeholder', slotSrcs($)[2] === 'img/preview/0.png', slotSrcs($)[2]);
  check('unlocked prose slot shows real portrait', slotSrcs($)[0] === 'img/preview/av1.png', slotSrcs($)[0]);
  check('locked aria-label hides name, states level', labels[2].includes('total Prose level 7') && !labels[2].includes('Karen'), labels[2]);
  check('track blurb shows Prose total 2', $('trackBlurb').textContent.includes('Total Prose level: 2'), $('trackBlurb').textContent);
  [...$('heroGrid').children][2].click();
  check('locked detail states unlock level', $('heroDetail').textContent.includes('Unlocks at total Prose level 7'), $('heroDetail').textContent.slice(0, 120));
  check('locked detail shows unlock rule (no dup total)', $('heroDetail').textContent.includes('reach total Prose level 7') && !/(currently|to go)/.test($('heroDetail').textContent), $('heroDetail').textContent.slice(0, 200));
  check('track blurb total on its own line', $('trackBlurb').textContent.includes('\nTotal Prose level: 2.'), JSON.stringify($('trackBlurb').textContent));
  check('locked detail does not leak hero name', !/Karen/.test($('heroDetail').textContent));

  d.querySelector('[data-track="poetry"]').click();
  labels = slotLabels($);
  check('poetry slot 1 is Wren (free)', labels[0] === 'Wren the Versewright', labels[0]);
  check('poetry slot 2 is Isamu (free)', labels[1] === 'Isamu the Haiku Hermit', labels[1]);
  const badges = slotBadges($);
  check('poetry badges follow thresholds (Slam 3rd=Lv7, Meter Maid 4th=Lv13)', JSON.stringify(badges) === JSON.stringify(EXPECTED_BADGES), JSON.stringify(badges));
  [...$('heroGrid').children][8].click();
  check('Lord Vlad slot (9th) unlocks at Lv 58', $('heroDetail').textContent.includes('Unlocks at total Poetry level 58'), $('heroDetail').textContent.slice(0, 120));

  d.querySelector('[data-track="editing"]').click();
  labels = slotLabels($);
  check('editing slot 1 is Ms. Margin (free)', labels[0].startsWith('Ms. Margin'), labels[0]);
  check('editing slot 2 is Miss Guillotine (free)', labels[1] === 'Miss Guillotine', labels[1]);
  check('editing badges follow thresholds (G.L.A.D.O.S. 8th=Lv47, Albus 9th=Lv58)', JSON.stringify(slotBadges($)) === JSON.stringify(EXPECTED_BADGES), JSON.stringify(slotBadges($)));
}

// ---------- Part B: grandfathering — EXP>0 hero stays unlocked ----------
{
  const { d, $ } = makeDom({ version: 1, wins: 0, fighters: { 'mary-sue': { exp: 5 } }, session: null, settings: {}, text: '' });
  const labels = slotLabels($);
  check('Mary Sue grandfathered visible at slot 9', labels[8].startsWith('Mary Sue'), labels[8]);
  check('Mary Sue slot shows real portrait', slotSrcs($)[8] === 'img/heroes/mary-sue.png', slotSrcs($)[8]);
}

// ---------- Part C: seeded high totals reveal full order; Bard fight ----------
const seedFighters = {};
for (const id of ['red','ghostwriter','wren','isamu','margin','professor-strunk']) seedFighters[id] = { exp: expForLevel(30) };
{
  const { w, d, $ } = makeDom({ version: 1, wins: 0, fighters: seedFighters, session: null, settings: {}, text: '' });
  check('prose full order', JSON.stringify(slotLabels($)) === JSON.stringify(['Red','Ghostwriter','Karen','Quin','Cleaning Witch','Captain Outline','Rose, Seer of Light','Light Kagami','Mary Sue, the Muse']), JSON.stringify(slotLabels($)));
  d.querySelector('[data-track="poetry"]').click();
  check('poetry full order', JSON.stringify(slotLabels($)) === JSON.stringify(['Wren the Versewright','Isamu the Haiku Hermit','Sappho','The Bard','The Slam Poet','The Meter Maid','Emily Dickinson','Grand Jacques','Lord Vlad']), JSON.stringify(slotLabels($)));
  d.querySelector('[data-track="editing"]').click();
  check('editing full order', JSON.stringify(slotLabels($)) === JSON.stringify(['Ms. Margin, Proofreader','Miss Guillotine','Beta the Reader','Professor Strunk','The Grammar Enforcer',"Chekhov's Gunslinger",'The Continuity Inspector','G.L.A.D.O.S.','Albus the Rewriter']), JSON.stringify(slotLabels($)));

  // Bard fight (as before)
  d.querySelector('[data-track="poetry"]').click();
  const bardSlot = [...$('heroGrid').children].find((b) => b.getAttribute('aria-label') === 'The Bard');
  check('Bard slot found', !!bardSlot);
  bardSlot.click();
  check('Bard detail shows name', $('heroDetail').textContent.includes('The Bard'));
  check('Bard goal unit is lines', $('goalUnit').textContent === 'lines', $('goalUnit').textContent);
  check('Bard portrait path', bardSlot.querySelector('img').getAttribute('src') === 'img/heroes/bard.png');
  [...$('monsterGrid').children][0].click();
  check('fight enabled for Bard vs Ink Slime', !$('fightBtn').disabled);
  $('goalInput').value = '2';
  $('fightForm').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  check('fight view shown', !$('fightView').hidden);
  check('HUD monster is Ink Slime', $('hudMonsterName').textContent === 'Ink Slime');
  check('HUD hero is The Bard', $('hudHeroName').textContent === 'The Bard');
  $('editor').value = 'one line\n';
  $('editor').dispatchEvent(new w.Event('input', { bubbles: true }));
  check('one line deals line damage (monster HP 1/2)', $('hudMonsterHp').textContent === '1' && $('hudMonsterTotal').textContent === '2', `${$('hudMonsterHp').textContent}/${$('hudMonsterTotal').textContent}`);
  $('editor').value = 'one line\ntwo lines\n';
  $('editor').dispatchEvent(new w.Event('input', { bubbles: true }));
  check('second line wins the fight', $('hudMonsterHp').textContent === '0');
  check('victory text banked', $('endText').textContent.includes('defeated Ink Slime') || $('endTitle').textContent === 'Victory!', $('endText').textContent);

  const saved = JSON.parse(w.localStorage.getItem('fightersblock.v1') || '{}');
  check('win persisted to save', saved.wins === 1, `wins=${saved.wins}`);
  check('victory text shows +30 EXP (Bard trait +50%)', $('endText').textContent.includes('+30 EXP'), $('endText').textContent);
  check('Bard EXP persisted (+30 = 20 x1.5 trait)', saved.fighters && saved.fighters.bard && saved.fighters.bard.exp === 30, JSON.stringify(saved.fighters && saved.fighters.bard));
  for (const id of ['emily-dickinson','bard','slam-poet','sappho','meter-maid','captain-outline','ghostwriter','mary-sue','professor-strunk','beta','lord-vlad','glados','albus']) {
    check(`save default includes ${id}`, !!(saved.fighters && saved.fighters[id]));
  }

  // Dragon at 10 wins
  const seeded2 = { ...saved, wins: 10, session: null, text: '' };
  const { w: w2, d: d2, $: $2 } = makeDom(seeded2);
  const mLabels = slotLabels($2, 'monsterGrid');
  check('dragon unlocked at 10 wins', mLabels[8] === 'Palimpsest Dragon', mLabels[8]);
  [...$2('monsterGrid').children][8].click();
  check('dragon detail mentions final monster', $2('monsterDetail').textContent.includes('Palimpsest Dragon'));
  check('dragon grid art is 200px source', [...$2('monsterGrid').children][8].querySelector('img').getAttribute('src') === 'img/monsters/white-dragon.png');
  d2.querySelector('[data-track="prose"]').click();
  [...$2('heroGrid').children][0].click();
  [...$2('monsterGrid').children][8].click();
  $2('goalInput').value = '1';
  $2('fightForm').dispatchEvent(new w2.Event('submit', { bubbles: true, cancelable: true }));
  const ms = $2('monsterSprite');
  check('dragon fight sprite path', ms.getAttribute('src') === 'img/monsters/white-dragon.png', ms.getAttribute('src'));
  check('dragon rendered huge (203.5px)', ms.style.width === '203.5px' && ms.style.height === '203.5px', `${ms.style.width} x ${ms.style.height}`);
}


// ---------- Part D: Editing slowdown (cold text) ----------
{
  const { d, $ } = makeDom({ version: 1, wins: 0, fighters: seedFighters, session: null, settings: {}, text: '' });
  d.querySelector('[data-track="editing"]').click();
  [...$('heroGrid').children][0].click(); // Ms. Margin (edit mode)
  [...$('monsterGrid').children][0].click(); // Ink Slime, base interval 1000ms
  check('editing monster detail shows slowed 2.0s interval', $('monsterDetail').textContent.includes('every 2.0s'), $('monsterDetail').textContent.slice(0, 160));
  check('editing monster detail explains cold text', $('monsterDetail').textContent.includes('Cold text'));
  d.querySelector('[data-track="prose"]').click();
  [...$('heroGrid').children][0].click(); // Red (words mode)
  check('unlocked hero detail has no duplicated total', !/total level/.test($('heroDetail').textContent), $('heroDetail').textContent.slice(0, 120));
  check('prose monster detail back to 1.0s, no cold-text note', $('monsterDetail').textContent.includes('every 1.0s') && !$('monsterDetail').textContent.includes('Cold text'), $('monsterDetail').textContent.slice(0, 160));
  check('editing track blurb mentions cold text', true); // blurb checked below via fresh render
  d.querySelector('[data-track="editing"]').click();
  check('editing blurb: cold text on own line + half speed', $('trackBlurb').textContent.includes('\nThe text is cold') && $('trackBlurb').textContent.includes('monsters move at half speed'), JSON.stringify($('trackBlurb').textContent));
}


// ---------- Part E: FR language (seeded lang=fr) ----------
{
  const { w, d, $ } = makeDom({ version: 1, wins: 0, fighters: seedFighters, session: null, settings: { lang: 'fr' }, text: '' });
  check('FR: html lang=fr', d.documentElement.lang === 'fr');
  check('FR: lang toggle offers English, one flag only', $('langToggle').textContent.includes('English') && $('langToggle').textContent.includes('🇬🇧') && !$('langToggle').textContent.includes('🇫🇷'), $('langToggle').textContent);
  check('FR: track tab Poetry translated', d.querySelector('[data-track="poetry"]').textContent === 'Poésie');
  check('FR: blurb + total line in French', $('trackBlurb').textContent.includes('Niveau total Prose : 67'), $('trackBlurb').textContent);
  check('FR: goal unit words in French', $('goalUnit').textContent === 'mots', $('goalUnit').textContent);
  d.querySelector('[data-track="poetry"]').click();
  [...$('heroGrid').children].find((b) => b.getAttribute('aria-label') === 'The Bard').click();
  check('FR: Bard detail in French (Niveau, desc)', $('heroDetail').textContent.includes('(Niveau') && $('heroDetail').textContent.includes('William Shakespeare'), $('heroDetail').textContent.slice(0, 140));
  check('FR: goal unit lines in French', $('goalUnit').textContent === 'lignes', $('goalUnit').textContent);
  [...$('monsterGrid').children][0].click();
  check('FR: monster detail in French', $('monsterDetail').textContent.includes('Attaque toutes les'), $('monsterDetail').textContent.slice(0, 140));
  check('FR: monster name translated (Slime d’Encre)', $('monsterDetail').textContent.includes('Slime d’Encre'), $('monsterDetail').textContent.slice(0, 80));
  check('FR: Versus left untranslated', d.querySelector('.versus').textContent === 'Versus', d.querySelector('.versus').textContent);
  $('goalInput').value = '1';
  $('fightForm').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  check('FR: HUD shows translated monster name in fight', $('hudMonsterName').textContent === 'Slime d’Encre', $('hudMonsterName').textContent);
  check('FR: editor placeholder in French (lines)', $('editor').placeholder.includes('vers'), $('editor').placeholder.slice(0, 60));
  check('FR: fight button translated', $('fightBtn').textContent === 'Combattre !', $('fightBtn').textContent);
  check('FR: whatis footer link points to FR page', [...d.querySelectorAll('a')].some((a) => a.getAttribute('href') === 'whatis-fr.html'));
  $('langToggle').click();
  check('toggle back to EN (visible chrome)', d.documentElement.lang === 'en' && $('fightBtn').textContent === 'Fight!' && $('langToggle').textContent.includes('Français') && $('langToggle').textContent.includes('🇫🇷') && !$('langToggle').textContent.includes('🇬🇧'), `${d.documentElement.lang}/${$('fightBtn').textContent}`);
  check('toggle back to EN: placeholder English', $('editor').placeholder.includes('Write a line'), $('editor').placeholder.slice(0, 50));
  $('endNewMonsterBtn').click(); // abandon to setup
  check('toggle back to EN: goal unit English on setup', $('goalUnit').textContent === 'lines', $('goalUnit').textContent);
}


// ---------- Part F: browser language auto-detect (no saved choice) ----------
{
  const fr = makeDom(null, 'fr-CA');
  check('auto FR from browser when no saved lang', fr.d.documentElement.lang === 'fr' && fr.$('fightBtn').textContent === 'Combattre !', `${fr.d.documentElement.lang}/${fr.$('fightBtn').textContent}`);
  const en = makeDom(null, 'en-GB');
  check('auto EN from browser when no saved lang', en.d.documentElement.lang === 'en' && en.$('fightBtn').textContent === 'Fight!', `${en.d.documentElement.lang}/${en.$('fightBtn').textContent}`);
  const explicit = makeDom({ version: 1, wins: 0, fighters: {}, session: null, settings: { lang: 'en' }, text: '' }, 'fr-CA');
  check('explicit saved EN wins over French browser', explicit.d.documentElement.lang === 'en', explicit.d.documentElement.lang);
}


// ---------- Part G: erase-all actually erases (beforeunload must not resurrect) ----------
{
  const { w, d, $ } = makeDom({ version: 1, wins: 3, fighters: { red: { exp: 5000 } }, session: null, settings: {}, text: 'secret draft' });
  check('reset: save present before erase', !!w.localStorage.getItem('fightersblock.v1'));
  w.confirm = () => true;
  $('resetSaveBtn').click();
  check('reset: storage key removed by wipe', w.localStorage.getItem('fightersblock.v1') === null);
  w.dispatchEvent(new w.Event('beforeunload')); // jsdom reload() is a no-op; simulate the real unload
  check('reset: beforeunload does not resurrect save', w.localStorage.getItem('fightersblock.v1') === null);
  $('editor').value = 'typed after wipe';
  $('editor').dispatchEvent(new w.Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 320)); // let any debounced save fire
  check('reset: debounced save stays gone after typing', w.localStorage.getItem('fightersblock.v1') === null);
}


// ---------- Part H: delete-on-lose setting, dark default theme, theme order ----------
{
  const loseSeed = (burn) => ({ version: 1, wins: 0, fighters: { red: { exp: 0 } }, settings: { deleteTextOnLose: burn }, text: 'precious draft', session: { heroId: 'red', monsterId: 'ink-slime', mode: 'words', goal: 100, baseline: '', baselineCount: 0, progress: 0, heroHp: 1, phase: 'fighting', paused: false, acknowledged: true, syllableOverrides: {} } });
  const on = makeDom(loseSeed(true));
  check('punitive: drawer checkbox reflects setting', on.$('loseDeleteToggle').checked === true);
  await new Promise((r) => setTimeout(r, 1500)); // one slime tick at 1 HP -> K.O.
  check('punitive: editor erased on lose', on.$('editor').value === '', JSON.stringify(on.$('editor').value));
  const savedOn = JSON.parse(on.w.localStorage.getItem('fightersblock.v1'));
  check('punitive: saved copy erased too', savedOn.text === '' && savedOn.session.text === undefined, JSON.stringify(savedOn.text));
  check('punitive: end text about blank page', on.$('endText').textContent.includes('Blank page'), on.$('endText').textContent.slice(0, 80));
  const off = makeDom(loseSeed(false));
  check('non-punitive: checkbox off by default', off.$('loseDeleteToggle').checked === false);
  await new Promise((r) => setTimeout(r, 1500));
  check('non-punitive: text kept on lose', off.$('editor').value === 'precious draft', off.$('editor').value);

  const dark = makeDom(null, null, true);
  check('dark OS: Dark Gray is the default theme', dark.$('themeSelect').value === '6', dark.$('themeSelect').value);
  const light = makeDom(null);
  check('light OS: Light Gray is the default theme', light.$('themeSelect').value === '1', light.$('themeSelect').value);
  const themeVals = [...light.$('themeSelect').options].map((o) => o.value);
  check('theme list: Dark Gray second', themeVals[1] === '6' && themeVals[0] === '1', themeVals.join(','));
  const explicit = makeDom({ version: 1, wins: 0, fighters: {}, session: null, settings: { theme: '3' }, text: '' }, null, true);
  check('saved theme wins over dark default', explicit.$('themeSelect').value === '3', explicit.$('themeSelect').value);
}

console.log(fails ? `${fails} FAILURES` : 'ALL PASS');
process.exit(fails ? 1 : 0);
