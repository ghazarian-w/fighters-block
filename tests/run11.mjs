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
const savedState = (w) => JSON.parse(w.localStorage.getItem('fightersblock.v1') || '{}');
const slotLabels = ($) => [...$('heroGrid').children].map((b) => b.getAttribute('aria-label'));
const slotBadges = ($) => [...$('heroGrid').children].map((b) => { const s = b.querySelector('.unlock-badge'); return s ? s.textContent : null; });

function typeSeed(overrides = {}) {
  const baseline = overrides.baseline || 'one two three words for pace testing here';
  const typed = overrides.typed !== undefined ? overrides.typed : '';
  return {
    version: 1, wins: 0, fighters: {}, settings: overrides.settings || {}, text: typed,
    session: {
      heroId: 'typist', monsterId: 'ink-slime', mode: 'type', goal: 40,
      baseline, baselineCount: 7, textLength: baseline.length,
      activeMs: 0, clockStarted: false, correctNow: 0,
      keyCorrect: 0, keyWrong: 0, corrections: 0,
      progress: 0, heroHp: 100, phase: 'fighting', paused: false,
      acknowledged: true, syllableOverrides: {}, ...(overrides.session || {})
    }
  };
}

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

// ---------- Typing heroes ungated ----------
{
  const { w, d, $ } = makeDom(null);
  d.querySelector('[data-track="typing"]').click();
  const tLabels = slotLabels($);
  check('typing first two heroes free', tLabels[0] === 'The Terminal Operator' && tLabels[1] === 'The Typist', JSON.stringify(tLabels.slice(0,2)));
  check('typing later heroes gated by total level', !tLabels[2].includes('Programmer') && tLabels[2].includes('total Typing level 7') && tLabels[8].includes('total Typing level 58') && !tLabels[8].includes('Closed Claw'), JSON.stringify(tLabels));
  check('typing badges restored 7..58', JSON.stringify(slotBadges($)) === JSON.stringify([null,null,'Lv 7','Lv 13','Lv 19','Lv 25','Lv 36','Lv 47','Lv 58']), JSON.stringify(slotBadges($)));
  [...$('heroGrid').children][8].click();
  check('Closed Claw detail locked at 58 again', $('heroDetail').textContent.includes('Unlocks at total Typing level 58') && $('fightBtn').disabled, $('heroDetail').textContent.slice(0, 120));
  check('typing goal unit is wpm', $('goalUnit').textContent === 'words per minute', $('goalUnit').textContent);
  [...$('monsterGrid').children][1].click(); // Eraser Serpent (pauseWhileTyping)
  check('typing monster note is pace-based (pause)', $('monsterDetail').textContent.includes('only while your average WPM is below'), $('monsterDetail').textContent.slice(0, 160));
  [...$('monsterGrid').children][4].click(); // Grasping Grimoire (idleStrikes, locked by wins but note still shown)
  check('typing monster note is pace-based (creep)', $('monsterDetail').textContent.includes('twice as hard while your average WPM is below'), $('monsterDetail').textContent.slice(0, 180));
}

// ---------- Ghost text lives in the typing zone ----------
{
  const { w, $ } = makeDom(typeSeed({ baseline: 'abc def' }));
  check('typing fight resumes', !$('fightView').hidden);
  check('ghost text is inside editor stack before textarea', $('typeTarget').parentElement.classList.contains('editor-stack') && $('typeTarget').nextElementSibling === $('editor'));
  check('ghost text visible in typing mode', $('typeTarget').hidden === false);
  check('body has type-mode class', w.document.body.classList.contains('type-mode'));
  check('editor spellcheck off in typing', $('editor').spellcheck === false);
  check('editor autocomplete/autocorrect/autocapitalize off in typing', $('editor').getAttribute('autocomplete') === 'off' && $('editor').getAttribute('autocorrect') === 'off' && $('editor').getAttribute('autocapitalize') === 'off', `ac=${$('editor').getAttribute('autocorrect')} cap=${$('editor').getAttribute('autocapitalize')}`);
  check('ghost text shows target', $('typeTargetText').textContent.includes('abc def'), $('typeTargetText').textContent);
  check('untyped ghost chars are pale todo', !!$('typeTargetText').querySelector('.t-todo'));
  $('newMonsterBtn').click();
  check('editor input attrs restored back in setup', $('editor').spellcheck === true && $('editor').getAttribute('autocorrect') === null && $('editor').getAttribute('autocapitalize') === null && $('editor').getAttribute('autocomplete') === null, `sc=${$('editor').spellcheck}`);
}

// ---------- Mistake makes the target letter vanish until corrected ----------
{
  const { w, $ } = makeDom(typeSeed({ baseline: 'abc' }));
  const editor = $('editor');
  fireInput(w, editor, 'x', 'insertText', 'x');
  let miss = $('typeTargetText').querySelector('.t-miss');
  check('wrong char: target letter hidden as miss', !!miss && miss.textContent === 'a', $('typeTargetText').innerHTML);
  fireInput(w, editor, '', 'deleteContentBackward', null);
  miss = $('typeTargetText').querySelector('.t-miss');
  check('backspace: target letter reappears', !miss && $('typeTargetText').textContent.includes('a'), $('typeTargetText').innerHTML);
  fireInput(w, editor, 'a', 'insertText', 'a');
  const ok = $('typeTargetText').querySelector('.t-ok');
  check('corrected char shown as typed', !!ok && ok.textContent === 'a', $('typeTargetText').innerHTML);
}

// ---------- Healing only on finished words, +2 HP ----------
{
  const { w, $ } = makeDom(typeSeed({ baseline: 'one two', session: { heroHp: 50 } }));
  const editor = $('editor');
  const hp = () => { w.dispatchEvent(new w.Event('beforeunload')); return savedState(w).session.heroHp; };
  fireInput(w, editor, 'o', 'insertText', 'o');
  check('single correct char does not heal', hp() === 50, `hp=${hp()}`);
  fireInput(w, editor, 'on', 'insertText', 'n');
  fireInput(w, editor, 'one', 'insertText', 'e');
  check('finishing first word heals +2', hp() === 52, `hp=${hp()}`);
  fireInput(w, editor, 'one ', 'insertText', ' ');
  check('space after word does not heal again', hp() === 52, `hp=${hp()}`);
  fireInput(w, editor, 'one t', 'insertText', 't');
  check('partial second word does not heal', hp() === 52, `hp=${hp()}`);
  fireInput(w, editor, 'one tw', 'insertText', 'w');
  fireInput(w, editor, 'one two', 'insertText', 'o');
  check('finishing last word heals +2 more', hp() === 54, `hp=${hp()}`);
}

// ---------- Pace-based monster behaviour (damage scaled to goal pace) ----------
// Normal prose baseline: "word " x200 (1000 chars, 200 words, avg 5 chars/word).
// At goal 40 WPM: heal rate = 2 HP * (40*5/60 chars/s / 5 chars/word) = 1.33 HP/s.
async function paceCase(monsterId, typedLen, goal = 40, settings = {}) {
  const baseline = 'word '.repeat(200);
  const seed = typeSeed({ baseline, typed: baseline.slice(0, typedLen), settings, session: {
    monsterId, goal, activeMs: 60000, clockStarted: true, correctNow: typedLen, progress: typedLen,
  }});
  const { w, $ } = makeDom(seed);
  await wait(1750); // at least one tick (900/1000/1100ms intervals), before the second for 1100ms monsters
  w.dispatchEvent(new w.Event('beforeunload'));
  const s = savedState(w).session;
  return s ? s.heroHp : null;
}
{
  const slowPause = await paceCase('eraser-serpent', 10); // 2 WPM < 40: hits, scaled 2 * 0.54 = 1.08
  check('pause monster hits (scaled) while below pace', slowPause !== null && slowPause < 99.5 && slowPause > 97.5, `hp=${slowPause}`);
  const fastPause = await paceCase('eraser-serpent', 300); // 60 WPM > 40: cannot hit
  check('pause monster cannot hit above pace', fastPause === 100, `hp=${fastPause}`);
  const slowCreepHp = await paceCase('grasping-grimoire', 10); // below: double scaled hit ~2.93
  check('creep monster hits twice as hard below pace', slowCreepHp !== null && slowCreepHp > 96 && slowCreepHp < 98, `hp=${slowCreepHp}`);
  const fastCreepHp = await paceCase('grasping-grimoire', 300); // above: normal scaled hit ~1.47
  check('creep monster normal scaled damage above pace', fastCreepHp !== null && fastCreepHp > 98 && fastCreepHp < 99.5 && slowCreepHp < fastCreepHp, `hp=${fastCreepHp}`);
  const goal20Hp = await paceCase('ink-slime', 10, 20); // scale 0.5 -> 0.5 dmg/tick
  const goal40Hp = await paceCase('ink-slime', 10, 40); // scale 1.0 -> 1.0 dmg/tick
  check('same monster hits softer at a lower goal pace', goal20Hp !== null && goal40Hp !== null && goal20Hp > goal40Hp && goal40Hp > 98.5, `goal20=${goal20Hp} goal40=${goal40Hp}`);
  // Monster speed/attack settings are ignored in Typing: Turret+Hulk extremes
  // must produce the identical fight to defaults (same ticks, same damage).
  const extremeHp = await paceCase('ink-slime', 10, 40, { speedMul: '0.25', attackMul: '3' });
  const gentleHp = await paceCase('ink-slime', 10, 40, { speedMul: '4', attackMul: '0.5' });
  check('typing ignores monster speed/attack settings', extremeHp !== null && gentleHp !== null && Math.abs(extremeHp - goal40Hp) < 0.01 && Math.abs(gentleHp - goal40Hp) < 0.01, `default=${goal40Hp} turret+hulk=${extremeHp} pathetic+miniscule=${gentleHp}`);
}

// ---------- Setup card shows pace-scaled damage ----------
{
  const { w, d, $ } = makeDom(null);
  d.querySelector('[data-track="typing"]').click();
  check('typing monster card shows scaled damage + note', $('monsterDetail').textContent.includes('0.8 damage') && $('monsterDetail').textContent.includes('scale monster damage'), $('monsterDetail').textContent.slice(0, 160));
  $('goalInput').value = '20';
  $('goalInput').dispatchEvent(new w.Event('input', { bubbles: true }));
  check('lowering goal rescales displayed damage', $('monsterDetail').textContent.includes('0.4 damage'), $('monsterDetail').textContent.slice(0, 160));
}
{
  const seed = { version: 1, wins: 0, fighters: {}, settings: { speedMul: '0.25', attackMul: '3' }, text: '', session: null };
  const { d, $ } = makeDom(seed);
  d.querySelector('[data-track="typing"]').click();
  check('typing setup card ignores speed/attack extremes', $('monsterDetail').textContent.includes('every 1.0s') && $('monsterDetail').textContent.includes('0.8 damage') && $('monsterDetail').textContent.includes("don't apply"), $('monsterDetail').textContent.slice(0, 220));
}

// ---------- Goal wording: Typing says Maintain, other tracks keep Reach ----------
{
  const { w, d, $ } = makeDom(null);
  d.querySelector('[data-track="typing"]').click();
  check('typing goal wording is Maintain', $('goalVerb').textContent === 'Maintain' && $('goalSuffix').textContent === '.', `${$('goalVerb').textContent} ${$('goalUnit').textContent}${$('goalSuffix').textContent}`);
  d.querySelector('[data-track="prose"]').click();
  check('prose goal wording stays Reach...before', $('goalVerb').textContent === 'Reach' && $('goalSuffix').textContent.includes('before the monster'), `${$('goalVerb').textContent} ${$('goalUnit').textContent} ${$('goalSuffix').textContent}`);
}

// ---------- No instant boot: stopping under pace only costs HP ----------
{
  const baseline = 'x'.repeat(1000);
  const seed = typeSeed({ baseline, typed: 'x'.repeat(20), session: {
    goal: 40, activeMs: 60000, clockStarted: true, correctNow: 20, progress: 20,
  }});
  const { w, $ } = makeDom(seed);
  await wait(1350); // past the old 10s-style slow check territory (activeMs already 60s) + one slime tick
  w.dispatchEvent(new w.Event('beforeunload'));
  const s = savedState(w).session;
  check('under pace mid-text: still fighting, HP lost not booted', s && s.phase === 'fighting' && s.heroHp < 100, `phase=${s && s.phase} hp=${s && s.heroHp}`);
}

// ---------- Finishing below goal still wins, EXP reduced to actual average ----------
{
  const target = 'aaaa bbbb cccc dd'; // 17 chars in 60s = 3.4 -> rounds to 3 WPM
  const { w, $ } = makeDom(typeSeed({ baseline: target, typed: target, session: { goal: 40, activeMs: 60000, clockStarted: true } }));
  w.dispatchEvent(new w.Event('beforeunload'));
  const saved = savedState(w);
  check('finish below goal: win with EXP = actual average (3, not 40)', saved.session && saved.session.phase === 'won' && saved.fighters.typist.exp === 3 && saved.wins === 1, `phase=${saved.session && saved.session.phase} exp=${saved.fighters && saved.fighters.typist && saved.fighters.typist.exp} wins=${saved.wins}`);
}

// ---------- Special-character equivalences (curly/straight, dashes) ----------
{
  const target = 'l\u2019ami \u201cbonjour\u201d \u2014 ok';
  const typed = "l'ami \"bonjour\" - ok";
  const { w, $ } = makeDom(typeSeed({ baseline: target }));
  const editor = $('editor');
  fireInput(w, editor, 'l', 'insertText', 'l');
  fireInput(w, editor, "l'", 'insertText', "'");
  check('straight apostrophe counts for curly target', !$('typeTargetText').querySelector('.t-miss') && [...$('typeTargetText').querySelectorAll('.t-ok')].map((el) => el.textContent).join('').includes('\u2019'), $('typeTargetText').innerHTML.slice(0, 80));
  for (let i = 3; i <= typed.length; i++) {
    fireInput(w, editor, typed.slice(0, i), 'insertText', typed[i - 1]);
  }
  w.dispatchEvent(new w.Event('beforeunload'));
  const s = savedState(w).session;
  check('curly quotes + em dash typed straight completes the text', s && s.phase === 'won' && s.keyCorrect === typed.length && s.keyWrong === 0, `phase=${s && s.phase} correct=${s && s.keyCorrect} wrong=${s && s.keyWrong}`);
}

// ---------- Ellipsis equivalence: three dots <-> single ellipsis char ----------
{
  const t1 = 'wait\u2026 ok';
  const a = makeDom(typeSeed({ baseline: t1 }));
  const ed1 = a.$('editor');
  const typed1 = 'wait... ok';
  for (let i = 1; i <= typed1.length; i++) fireInput(a.w, ed1, typed1.slice(0, i), 'insertText', typed1[i - 1]);
  a.w.dispatchEvent(new a.w.Event('beforeunload'));
  const s1 = savedState(a.w).session;
  check('ellipsis char typed as three dots completes', s1 && s1.phase === 'won', `phase=${s1 && s1.phase} correct=${s1 && s1.keyCorrect} wrong=${s1 && s1.keyWrong}`);

  const t2 = 'wait... ok';
  const b = makeDom(typeSeed({ baseline: t2 }));
  const ed2 = b.$('editor');
  const typed2 = 'wait\u2026 ok';
  for (let i = 1; i <= typed2.length; i++) fireInput(b.w, ed2, typed2.slice(0, i), 'insertText', typed2[i - 1]);
  b.w.dispatchEvent(new b.w.Event('beforeunload'));
  const s2 = savedState(b.w).session;
  check('three dots typed as ellipsis char completes', s2 && s2.phase === 'won' && s2.keyWrong === 0, `phase=${s2 && s2.phase} correct=${s2 && s2.keyCorrect} wrong=${s2 && s2.keyWrong}`);
}

// ---------- Shortened typing tip (no EXP lecture) ----------
{
  const { w, d, $ } = makeDom(null);
  w.document.querySelector('[data-track="typing"]').click();
  const tip = $('goalHint').textContent;
  check('typing tip is short and EXP-free', tip.length < 190 && !tip.includes('EXP') && tip.includes('Maintain your WPM average'), tip);
}

// ---------- Rounded-WPM goal judgement (20 displayed vs target 20 must not lose) ----------
{
  // 17 correct chars in ~10.2s = ~19.9 raw WPM -> displays/judges as 20 (old raw comparison lost here).
  const target = 'aaaa bbbb cccc dd';
  // Seed with the text already fully (correctly) typed: resuming the fight judges
  // completion immediately at the seeded activeMs, with no simulated-keystroke overhead.
  const { w, $ } = makeDom(typeSeed({ baseline: target, typed: target, session: { goal: 20, activeMs: 10200, clockStarted: true } }));
  w.dispatchEvent(new w.Event('beforeunload'));
  const s = savedState(w).session;
  check('raw ~19.9 vs target 20 rounds to a win, not too-slow', s && s.phase === 'won' && $('endTitle').textContent === 'Victory!', `phase=${s && s.phase} title=${$('endTitle').textContent} text=${$('endText').textContent.slice(0,60)}`);
}

// ---------- Contact button + copy-address backup ----------
{
  const { w, d, $ } = makeDom(null);
  const mail = d.querySelector('a[href="mailto:neutral@lvswgh.be"]');
  check('contact mailto button present', !!mail && mail.textContent.includes('Contact'), mail && mail.textContent);
  let copied = null;
  Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async (t) => { copied = t; } }, configurable: true });
  $('copyEmailBtn').click();
  await wait(30);
  check('copy address button copies the email', copied === 'neutral@lvswgh.be' && $('toast').textContent.includes('neutral@lvswgh.be'), `copied=${copied} toast=${$('toast').textContent}`);
}

console.log(fails ? `${fails} FAILURES` : 'ALL PASS');
process.exit(fails ? 1 : 0);
