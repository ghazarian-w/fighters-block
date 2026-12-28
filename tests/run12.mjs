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
const expForLevel = (level) => { if (level <= 1) return 0; const t = 37 * (level - 1) + 11; return Math.max(0, Math.ceil((t * t - 633) / 128)); };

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
const savedState = (w) => JSON.parse(w.localStorage.getItem('fightersblock.v1') || '{}');
const flush = (w) => w.dispatchEvent(new w.Event('beforeunload'));
function fireInput(w, editor, value, inputType, data) {
  editor.value = value;
  try { editor.selectionStart = value.length; editor.selectionEnd = value.length; } catch {}
  let ev;
  try { ev = new w.InputEvent('input', { bubbles: true, inputType, data }); }
  catch { ev = new w.Event('input', { bubbles: true }); }
  if (ev.inputType === undefined) { Object.defineProperty(ev, 'inputType', { value: inputType }); }
  if (ev.data === undefined) { Object.defineProperty(ev, 'data', { value: data }); }
  editor.dispatchEvent(ev);
}
function sessSeed(over = {}) {
  return {
    version: 1, wins: 0, fighters: over.fighters || {}, settings: {}, text: over.text ?? '',
    session: {
      heroId: 'red', monsterId: 'ink-slime', mode: 'words', goal: 500,
      baseline: '', baselineCount: 0, textLength: 0,
      activeMs: 0, clockStarted: false, correctNow: 0,
      keyCorrect: 0, keyWrong: 0, corrections: 0,
      progress: 0, heroHp: 100, hpCap: 100, trait: null, typeKind: 'wpm',
      revives: 0, rebootUsed: false,
      phase: 'fighting', paused: false, acknowledged: true, syllableOverrides: {},
      ...(over.session || {})
    }
  };
}
function clickHeroByLabel($, label) {
  const btn = [...$('heroGrid').children].find((b) => (b.getAttribute('aria-label') || '').includes(label));
  if (btn) btn.click();
  return btn;
}
function startFightUI(w, $, goal) {
  if (goal !== undefined) $('goalInput').value = String(goal);
  $('fightForm').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
}

// ---------- Roster order + trait card lines ----------
{
  const { d, $ } = makeDom(null);
  d.querySelector('[data-track="typing"]').click();
  const labels = [...$('heroGrid').children].map((b) => b.getAttribute('aria-label'));
  check('typing order: Terminal, Typist free; Stenographer 3rd at Lv7', labels[0] === 'The Terminal Operator' && labels[1] === 'The Typist' && labels[2].includes('total Typing level 7'), JSON.stringify(labels.slice(0, 3)));
  d.querySelector('[data-track="prose"]').click();
  check('Red card shows Vitality gated at hero level 5', $('heroDetail').textContent.includes('Vitality') && $('heroDetail').textContent.includes('unlocks at hero level 5'), $('heroDetail').textContent.slice(0, 200));
}
{
  const { d, $ } = makeDom({ version: 1, wins: 0, fighters: { red: { exp: expForLevel(5) } }, settings: {}, session: null, text: '' });
  check('Red at level 5: trait shown without lock note', $('heroDetail').textContent.includes('Vitality') && !$('heroDetail').textContent.includes('unlocks at hero level 5'), $('heroDetail').textContent.slice(0, 200));
}

// ---------- HP caps via startFight snapshot ----------
{
  const { w, $ } = makeDom({ version: 1, wins: 0, fighters: { red: { exp: expForLevel(5) } }, settings: {}, session: null, text: '' });
  startFightUI(w, $);
  flush(w);
  const s = savedState(w).session;
  check('Red L5 fight starts at 125 HP (trait active)', s && s.heroHp === 125 && s.hpCap === 125 && s.trait === 'vitality125', JSON.stringify(s && { hp: s.heroHp, cap: s.hpCap, trait: s.trait }));
}
{
  const { w, $ } = makeDom(null);
  startFightUI(w, $);
  flush(w);
  const s = savedState(w).session;
  check('Red L1 fight starts at 100 HP (trait not yet unlocked)', s && s.heroHp === 100 && !s.trait, JSON.stringify(s && { hp: s.heroHp, trait: s.trait }));
}

// ---------- Captain Outline headstart ----------
{
  const { w, d, $ } = makeDom({ version: 1, wins: 0, fighters: { 'captain-outline': { exp: expForLevel(10) } }, settings: {}, session: null, text: '' });
  clickHeroByLabel($, 'Captain Outline');
  startFightUI(w, $, 100);
  flush(w);
  const s = savedState(w).session;
  check('Captain Outline L10 starts at 10% progress', s && s.progress === 10 && s.trait === 'headstart10', `progress=${s && s.progress}`);
  fireInput(w, $('editor'), 'hello', 'insertText', 'hello');
  flush(w);
  check('Captain Outline: first word damages immediately (10+1)', savedState(w).session.progress === 11, `progress=${savedState(w).session.progress}`);
}

// ---------- Regen2 (Quin) vs normal heal ----------
for (const [trait, expectHp, label] of [['regen2', 52, 'Quin trait heals +2'], [null, 51, 'no trait heals +1']]) {
  const { w, $ } = makeDom(sessSeed({ session: { heroId: 'quin', heroHp: 50, trait } }));
  fireInput(w, $('editor'), 'x', 'insertText', 'x');
  flush(w);
  check(label, savedState(w).session.heroHp === expectHp, `hp=${savedState(w).session.heroHp}`);
}

// ---------- Ghostwriter sentences mode (UI) ----------
{
  const { w, $ } = makeDom(null);
  clickHeroByLabel($, 'Ghostwriter');
  $('editor').value = 'One. Two.';
  startFightUI(w, $, 3);
  check('sentences fight started', !$('fightView').hidden && savedState(w).session === null || !$('fightView').hidden);
  fireInput(w, $('editor'), 'One. Two. Three', 'insertText', ' Three');
  // fireInput replaced whole value at once; progress should still be 0 without terminator
  fireInput(w, $('editor'), 'One. Two. Three.', 'insertText', '.');
  flush(w);
  const s = savedState(w).session;
  check('sentences mode counts only finished sentences', s && s.progress === 1, `progress=${s && s.progress}`);
}

// ---------- Sappho fragments mode (UI) ----------
{
  const { w, d, $ } = makeDom({ version: 1, wins: 0, fighters: { sappho: { exp: expForLevel(2) } }, settings: {}, session: null, text: '' });
  d.querySelector('[data-track="poetry"]').click();
  clickHeroByLabel($, 'Sappho');
  $('editor').value = 'one two three four five six seven';
  startFightUI(w, $, 2);
  fireInput(w, $('editor'), 'one two three four five six seven\nshort line', 'insertText', '\nshort line');
  flush(w);
  let s = savedState(w).session;
  check('fragments: short line counts', s && s.progress === 1, `progress=${s && s.progress}`);
  fireInput(w, $('editor'), 'one two three four five six seven\nshort line\na very long line with far too many words in it', 'insertText', '\na very long line with far too many words in it');
  flush(w);
  s = savedState(w).session;
  check('fragments: long line does not count', s && s.progress === 1, `progress=${s && s.progress}`);
}

// ---------- Guillotine censor mode (UI) ----------
{
  const { w, d, $ } = makeDom({ version: 1, wins: 0, fighters: {}, settings: {}, session: null, text: '' });
  d.querySelector('[data-track="editing"]').click();
  clickHeroByLabel($, 'Miss Guillotine');
  $('editor').value = 'alpha beta gamma delta';
  startFightUI(w, $, 2);
  fireInput(w, $('editor'), 'alpha gamma delta', 'deleteContentBackward', null);
  flush(w);
  let s = savedState(w).session;
  check('censor: one deletion = 1 progress', s && s.progress === 1, `progress=${s && s.progress}`);
  fireInput(w, $('editor'), 'alpha gamma delta extra', 'insertText', ' extra');
  flush(w);
  s = savedState(w).session;
  check('censor: addition does not progress', s && s.progress === 1, `progress=${s && s.progress}`);
}

// ---------- Editing trait hooks (session seeds) ----------
{
  const { w, $ } = makeDom(sessSeed({ text: 'alpha beta gamma', session: { heroId: 'professor-strunk', mode: 'edit', goal: 50, baseline: 'alpha beta gamma', baselineCount: 3, trait: 'deletionsDouble' } }));
  fireInput(w, $('editor'), 'alpha gamma', 'deleteContentBackward', null);
  flush(w);
  check('Strunk: deletion counts double', savedState(w).session.progress === 2, `progress=${savedState(w).session.progress}`);
}
{
  const { w, $ } = makeDom(sessSeed({ text: 'a b c', session: { heroId: 'margin', mode: 'edit', goal: 50, baseline: 'a b c', baselineCount: 3, heroHp: 50, trait: 'bothWaysHeal' } }));
  fireInput(w, $('editor'), 'a b ', 'deleteContentBackward', null);
  flush(w);
  check('Margin: deletion heals +1', savedState(w).session.heroHp === 51, `hp=${savedState(w).session.heroHp}`);
}
{
  const keep = Array.from({length: 10}, (_, i) => 'k' + i);
  const drop = Array.from({length: 10}, (_, i) => 'd' + i);
  const words = [];
  for (let i = 0; i < 10; i++) { words.push(keep[i], drop[i]); }
  words.push('end');
  const baseline = words.join(' ');
  const { w, $ } = makeDom(sessSeed({ text: baseline, session: { heroId: 'chekhov', mode: 'edit', goal: 50, baseline, baselineCount: 21, heroHp: 50, trait: 'actPayoff' } }));
  const ed = $('editor');
  let cur = baseline;
  for (let i = 0; i < 10; i++) {
    cur = cur.replace(' d' + i + ' ', ' ');
    fireInput(w, ed, cur, 'deleteContentBackward', null);
  }
  flush(w);
  const s = savedState(w).session;
  check('Chekhov: 10th change pays +1 progress & +5 HP', s && s.progress === 11 && s.heroHp === 55, `progress=${s && s.progress} hp=${s && s.heroHp}`);
}

// ---------- Poetry line-event traits (session seeds) ----------
{
  const { w, $ } = makeDom(sessSeed({ session: { heroId: 'wren', mode: 'lines', goal: 20, baseline: '', baselineCount: 0, trait: 'stanzaBonus' } }));
  const ed = $('editor');
  fireInput(w, ed, 'one\n', 'insertText', 'one\n');
  fireInput(w, ed, 'one\ntwo\n', 'insertText', 'two\n');
  fireInput(w, ed, 'one\ntwo\nthree\n', 'insertText', 'three\n');
  fireInput(w, ed, 'one\ntwo\nthree\nfour\n', 'insertText', 'four\n');
  flush(w);
  check('Wren: 4th line grants stanza bonus (4+1)', savedState(w).session.progress === 5, `progress=${savedState(w).session.progress}`);
}
{
  const { w, $ } = makeDom(sessSeed({ session: { heroId: 'emily-dickinson', mode: 'lines', goal: 20, baseline: '', baselineCount: 0, trait: 'dashDouble' } }));
  fireInput(w, $('editor'), 'a dash \u2014 here\n', 'insertText', 'a dash \u2014 here\n');
  flush(w);
  check('Emily: em-dash line counts double', savedState(w).session.progress === 2, `progress=${savedState(w).session.progress}`);
}

// ---------- Typing: CPM goal UI, Programmer, AI Assistant, Typist, Hacker ----------
{
  const { w, d, $ } = makeDom({ version: 1, wins: 0, fighters: { stenographer: { exp: expForLevel(2) } }, settings: {}, session: null, text: '' });
  d.querySelector('[data-track="typing"]').click();
  clickHeroByLabel($, 'Stenographer');
  check('Stenographer goal is CPM', $('goalUnit').textContent.includes('characters per minute') && $('goalInput').value === '250', `${$('goalUnit').textContent}/${$('goalInput').value}`);
}
{
  const baseline = 'word '.repeat(200);
  const { w } = makeDom(sessSeed({ text: baseline.slice(0, 10), session: { heroId: 'programmer', mode: 'type', goal: 40, baseline, baselineCount: 200, textLength: baseline.length, activeMs: 60000, clockStarted: true, correctNow: 10, progress: 10, heroHp: 50, trait: 'correctionHeal' } }));
  const ed = w.document.getElementById('editor');
  fireInput(w, ed, 'x', 'insertText', 'x');
  fireInput(w, ed, '', 'deleteContentBackward', null);
  flush(w);
  check('Programmer: correction heals +1', savedState(w).session.heroHp === 51, `hp=${savedState(w).session.heroHp}`);
}
{
  const baseline = 'Hi. Yo';
  const { w } = makeDom(sessSeed({ session: { heroId: 'ai-assistant', mode: 'type', goal: 40, baseline, baselineCount: 2, textLength: baseline.length, heroHp: 50, trait: 'sentenceHeal' } }));
  const ed = w.document.getElementById('editor');
  fireInput(w, ed, 'H', 'insertText', 'H');
  fireInput(w, ed, 'Hi', 'insertText', 'i');
  fireInput(w, ed, 'Hi.', 'insertText', '.');
  flush(w);
  check('AI Assistant: sentence completion heals +6 (plus word +2)', savedState(w).session.heroHp === 58, `hp=${savedState(w).session.heroHp}`);
}
{
  const baseline = 'word '.repeat(200);
  const { w } = makeDom(sessSeed({ text: baseline.slice(0, 10), session: { heroId: 'typist', monsterId: 'grasping-grimoire', mode: 'type', goal: 40, baseline, baselineCount: 200, textLength: baseline.length, activeMs: 60000, clockStarted: true, correctNow: 10, trait: 'idleNoDouble' } }));
  await wait(1750);
  flush(w);
  const hp = savedState(w).session.heroHp;
  check('Typist: idle doubling suppressed below pace', hp !== null && hp > 98, `hp=${hp}`);
}
{
  const baseline = 'word '.repeat(200);
  const { w } = makeDom(sessSeed({ text: baseline.slice(0, 10), session: { heroId: 'hacker', mode: 'type', goal: 40, baseline, baselineCount: 200, textLength: baseline.length, activeMs: 60000, clockStarted: true, correctNow: 10, trait: 'armor75' } }));
  await wait(1400);
  flush(w);
  const hp = savedState(w).session.heroHp;
  check('Hacker: takes 25% less damage (1.0 -> 0.75)', hp !== null && hp > 99 && hp < 99.5, `hp=${hp}`);
}

// ---------- Morse transform + Closed Claw paste (UI) ----------
{
  const { w, d, $ } = makeDom({ version: 1, wins: 0, fighters: { 'telegraph-operator': { exp: expForLevel(2) } }, settings: {}, session: null, text: '' });
  d.querySelector('[data-track="typing"]').click();
  clickHeroByLabel($, 'Telegraph Operator');
  $('editor').value = 'SOS';
  startFightUI(w, $);
  flush(w);
  const s = savedState(w).session;
  check('Telegraph: target translated to Morse', s && s.baseline === '... --- ...', `baseline=${s && s.baseline}`);
}
{
  const { w } = makeDom(sessSeed({ session: { heroId: 'closed-claw', mode: 'type', goal: 40, baseline: 'hello world', baselineCount: 2, textLength: 11, trait: 'pasteAllow' } }));
  const ed = w.document.getElementById('editor');
  fireInput(w, ed, 'hello world', 'insertFromPaste', 'hello world');
  flush(w);
  const s = savedState(w).session;
  check('Closed Claw: paste allowed and wins', s && s.phase === 'won', `phase=${s && s.phase}`);
}

// ---------- GLaDOS binary transform ----------
{
  const { w, d, $ } = makeDom({ version: 1, wins: 0, fighters: { glados: { exp: expForLevel(2) } }, settings: {}, session: null, text: '' });
  w.confirm = () => true;
  d.querySelector('[data-track="editing"]').click();
  clickHeroByLabel($, 'G.L.A.D.O.S.');
  $('editor').value = 'Hi';
  startFightUI(w, $);
  flush(w);
  const s = savedState(w).session;
  check('GLaDOS: text converted to binary at fight start', s && s.baseline.includes('01001000'), `baseline=${s && JSON.stringify(s.baseline).slice(0, 80)}`);
}
{
  const { w, d, $ } = makeDom({ version: 1, wins: 0, fighters: { glados: { exp: expForLevel(2) } }, settings: {}, session: null, text: '' });
  w.confirm = () => false;
  d.querySelector('[data-track="editing"]').click();
  clickHeroByLabel($, 'G.L.A.D.O.S.');
  $('editor').value = 'Hi';
  startFightUI(w, $);
  check('GLaDOS: cancelling the warning aborts the fight', $('fightView').hidden === true);
}

// ---------- Fatal-blow traits (timed ticks) ----------
{
  const { w } = makeDom(sessSeed({ text: 'a b c', session: { heroId: 'albus', mode: 'edit', goal: 50, baseline: 'a b c', baselineCount: 3, heroHp: 1, trait: 'restart100' } }));
  await wait(2400); // editing ink-slime ticks at 2000ms
  flush(w);
  const s = savedState(w).session;
  const ed = w.document.getElementById('editor');
  check('Albus: fatal blow restarts at 100 HP with counter + fade', s && s.heroHp === 100 && s.revives === 1 && ed.style.opacity === '0.85', `hp=${s && s.heroHp} revives=${s && s.revives} opacity=${ed.style.opacity}`);
}
{
  const baseline = 'word '.repeat(200);
  const { w } = makeDom(sessSeed({ text: baseline.slice(0, 10), session: { heroId: 'sysadmin', mode: 'type', goal: 40, baseline, baselineCount: 200, textLength: baseline.length, activeMs: 60000, clockStarted: true, correctNow: 10, progress: 10, heroHp: 0.5, trait: 'reboot25' } }));
  await wait(1500);
  flush(w);
  const s = savedState(w).session;
  check('SysAdmin: fatal blow reboots to 25 HP once', s && s.heroHp === 25 && s.rebootUsed === true, `hp=${s && s.heroHp} used=${s && s.rebootUsed}`);
}

// ---------- Mary Sue effortless (damage + EXP) ----------
{
  const { w } = makeDom(sessSeed({ session: { heroId: 'mary-sue', mode: 'words', goal: 2, baseline: '', baselineCount: 0, text: 'one', trait: 'effortless' } }));
  const ed = w.document.getElementById('editor');
  fireInput(w, ed, 'one two', 'insertText', ' two');
  flush(w);
  const st = savedState(w);
  check('Mary Sue: double EXP on win (2 words -> 4 EXP)', st.fighters['mary-sue'] && st.fighters['mary-sue'].exp === 4, JSON.stringify(st.fighters['mary-sue']));
}

// ---------- Lord Vlad invulnerable + critic bubble ----------
{
  const { w, $ } = makeDom(sessSeed({ text: 'hello world', session: { heroId: 'lord-vlad', mode: 'lines', goal: 20, baseline: '', baselineCount: 0, heroHp: 50, trait: 'criticInvuln' } }));
  await wait(1400); // let a monster tick land (1000ms) and the bubble timer (1200ms) fire
  flush(w);
  const s = savedState(w).session;
  const bubble = $('criticBubble');
  check('Lord Vlad: takes no damage', s && s.heroHp === 50, `hp=${s && s.heroHp}`);
  check('Lord Vlad: critic bubble shows a quip', bubble && !bubble.hidden && bubble.textContent.length > 3, `hidden=${bubble && bubble.hidden} text=${bubble && bubble.textContent}`);
}

// ---------- Rose interval display on monster card ----------
{
  const { w, d, $ } = makeDom({ version: 1, wins: 0, fighters: { 'rose-lightseer': { exp: expForLevel(10) } }, settings: {}, session: null, text: '' });
  clickHeroByLabel($, 'Rose');
  check('Rose card interval reflects foresight (1.0s -> 1.3s)', $('monsterDetail').textContent.includes('every 1.3s'), $('monsterDetail').textContent.slice(0, 140));
}


// ---------- Binary editing hurts the monster + Censor heal inversion ----------
{
  const { w, $ } = makeDom(sessSeed({ text: '01001000\n01101001', session: { heroId: 'glados', mode: 'edit', goal: 10, baseline: '01001000\n01101001', baselineCount: 2, trait: 'binaryTransform' } }));
  fireInput(w, $('editor'), '11001000\n01101001', 'insertText', '1');
  flush(w);
  check('GLaDOS binary: flipping a bit damages the monster', savedState(w).session.progress >= 1, `progress=${savedState(w).session.progress}`);
}
{
  const { w, $ } = makeDom(sessSeed({ text: 'alpha beta gamma', session: { heroId: 'madame-guillotine', mode: 'censor', goal: 50, baseline: 'alpha beta gamma', baselineCount: 0, heroHp: 50, trait: 'modeCensor' } }));
  const ed = $('editor');
  fireInput(w, ed, 'alpha beta gamma delta', 'insertText', ' delta');
  flush(w);
  check('Censor: inserting does not heal', savedState(w).session.heroHp === 50, `hp=${savedState(w).session.heroHp}`);
  fireInput(w, ed, 'alpha beta ', 'deleteContentBackward', null);
  flush(w);
  check('Censor: deleting heals per character (11 chars)', savedState(w).session.heroHp === 61, `hp=${savedState(w).session.heroHp}`);
}

console.log(fails === 0 ? 'ALL PASS' : `${fails} FAILURES`);
process.exit(fails ? 1 : 0);
