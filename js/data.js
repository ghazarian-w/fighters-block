/**
 * data.js — the whole game's content registry.
 *
 * Adding a hero or a monster = adding one entry here (+ dropping art into
 * img/). Everything else (grids, unlocks, behaviours, damage) is driven
 * by these tables.
 *
 * Tracks:
 *   prose   — count words, reach the goal            (original mode)
 *   poetry  — count lines, reach the goal
 *   haiku   — every 5-7-5 stanza is one hit
 *   editing — damage = words added/removed vs. the original text
 *
 * Monster behaviours (tick policies in app.js):
 *   steady           attacks on a fixed interval, whatever you do
 *   pauseWhileTyping only attacks when you haven't typed for a moment
 *   idleStrikes      hits twice as hard after you've been idle a while
 *   enrage           attacks faster and faster as its HP falls
 */

/* ------------------------------ tracks ------------------------------ */

export const TRACKS = [
  { id: "prose",   label: "Prose",   labelFr: "Prose",   mode: "words", unit: "words",
    blurb: "The classic fight. Every word you write hurts the monster.",
    blurbFr: "Le combat classique. Chaque mot que vous écrivez blesse le monstre." },
  { id: "poetry",  label: "Poetry",  labelFr: "Poésie",  mode: "lines", unit: "lines",
    blurb: "For verse: damage is dealt per line, not per word.",
    blurbFr: "Pour les vers : les dégâts se comptent par ligne, pas par mot." },
  { id: "editing", label: "Editing", labelFr: "Édition", mode: "edit",  unit: "changes",
    blurb: "Rework existing text. New words glow green, deletions red.\nThe text is cold, so monsters move at half speed here.",
    blurbFr: "Retravaillez un texte existant. Les nouveautés brillent en vert, les suppressions en rouge.\nLe texte est froid, alors les monstres avancent deux fois moins vite ici." },
  { id: "typing", label: "Typing", labelFr: "Dactylographie", mode: "type", unit: "wpm",
    blurb: "Type the text exactly, against the clock. Paste is disabled — your fingers do the work.",
    blurbFr: "Tapez le texte exactement, contre la montre. Le collage est désactivé — à vos doigts de jouer." },
];

/* ------------------------------ heroes ------------------------------ */
/* 9 slots per track (3×3). Locked slots reuse the "?" silhouette.      */
/* `filter` recolours the base sprite so new heroes can ship before    */
/* dedicated art exists — drop a real sprite in img/set/<id>.gif and   */
/* clear the filter when it's ready.                                   */

const HERO_BASE = {
  red:     { preview: "img/preview/av1.png", sprite: "img/set/novice-mage.gif", magicSet: "red" },
  quin:    { preview: "img/preview/av2.png", sprite: "img/set/quin.gif",        magicSet: "quin" },
  karen:   { preview: "img/preview/av3.png", sprite: "img/set/karen.gif",       magicSet: "karen" },
  selphie: { preview: "img/preview/av4.png", sprite: "img/set/selphie.gif",     magicSet: "selphie" },
};

export const HEROES = [
  /* ---- Prose track ---- */
  { id: "red", track: "prose", trait: "vitality125", traitLevel: 5, name: "Red", ...HERO_BASE.red,
    desc: "A mage from Somewhereshire; rumors say she's trying to hunt a certain carnivore prowling these parts.", descFr: "Une mage venue de Somewhereshire ; la rumeur prétend qu’elle chasse un certain carnivore qui rôde dans le coin.",
    unlock: null },
  { id: "ghostwriter", track: "prose", trait: "modeSentences", mode: "sentences", name: "Ghostwriter",
    preview: "img/heroes/ghostwriter.png", sprite: "img/heroes/ghostwriter.png", magicSet: "ghostwriter",
    desc: "You've read his books. He got none of the credit. A sheet-ghost with a quill and a manuscript, forever finishing other people's sentences.", descFr: "Vous avez lu ses livres. Il n’a eu aucun crédit. Un fantôme en drap, plume et manuscrit en main, il termine éternellement les phrases des autres.",
    unlock: null },
  { id: "karen", track: "prose", trait: "exp50", name: "Karen", ...HERO_BASE.karen,
    desc: "Nearfield's premier bookkeeper, noodle connoisseur, and dragon slayer. Eternally beautiful.", descFr: "La meilleure comptable de Nearfield, connaisseuse de nouilles et tueuse de dragons. Éternellement magnifique.",
    unlock: null },
  { id: "quin", track: "prose", trait: "regen2", traitLevel: 10, name: "Quin", ...HERO_BASE.quin,
    desc: "A scribe returning from the great NaNoWriMo Festival, famous for being an ambidextrous dual-wielder.", descFr: "Un scribe de retour du grand festival NaNoWriMo, célèbre pour manier deux armes, une dans chaque main.",
    unlock: null },
  { id: "selphie", track: "prose", trait: "enrageHalf", traitLevel: 10, name: "Cleaning Witch", ...HERO_BASE.selphie,
    desc: "The worst kind of witch ever. Victimizer of fire demons and heart-eating wizards everywhere.", descFr: "La pire sorte de sorcière qui soit. Elle martyrise les démons de feu et les sorciers mangeurs de cœurs partout où ils se trouvent.",
    unlock: null },
  { id: "captain-outline", track: "prose", trait: "headstart10", traitLevel: 10, name: "Captain Outline",
    preview: "img/heroes/captain-outline.png", sprite: "img/heroes/captain-outline.png", magicSet: "captain-outline",
    desc: "Every adventure charted, colour-coded and tabbed before departure. Tabs for the tabs. He has never once been surprised, and intends to keep it that way.", descFr: "Chaque aventure est cartographiée, codée par couleurs et rangée dans des onglets avant le départ. Des onglets pour les onglets. Il n’a jamais été surpris une seule fois, et il compte bien que ça dure.",
    unlock: null },
  { id: "rose-lightseer", track: "prose", trait: "interval133", traitLevel: 10, name: "Rose, Seer of Light",
    preview: "img/heroes/rose-lightseer.png", sprite: "img/heroes/rose-lightseer.png", magicSet: "rose-lightseer",
    desc: "A fanfiction writer turned minor god, in the gold robe of her aspect with its sun blazing on her chest. Knits her weapons, sees every timeline, and has strong opinions about your ship. Writes you into the story \u2014 the story fights back.", descFr: "Une auteure de fanfiction devenue divinité mineure, dans la robe dorée de son Aspect avec son soleil qui brûle sur sa poitrine. Elle tricote ses armes, voit toutes les lignes temporelles et a des opinions très arrêtées sur vos navires. Elle vous écrit dans l’histoire — l’histoire riposte.",
    unlock: null },
  { id: "light-kagami", track: "prose", trait: "idleNoDouble", traitLevel: 10, name: "Light Kagami",
    preview: "img/heroes/light-kagami.png", sprite: "img/heroes/light-kagami.png", magicSet: "light-kagami",
    desc: "An honour-roll student with a black notebook and a permanent smirk. He kills monsters the polite way: by writing their names down first. He has already written yours. He is doing you the courtesy of waiting. (Also: an apple a day.)", descFr: "Un élève modèle au carnet noir et au sourire permanent. Il tue les monstres poliment : en écrivant d’abord leur nom. Il a déjà écrit le vôtre. Il vous fait la courtoisie d’attendre. (Et une pomme par jour, aussi.)",
    unlock: null },
  { id: "mary-sue", track: "prose", trait: "effortless", name: "Mary Sue, the Muse",
    preview: "img/heroes/mary-sue.png", sprite: "img/heroes/mary-sue.png", magicSet: "mary-sue",
    desc: "Suspiciously perfect, effortlessly radiant, annoyingly good at everything. Battles fought near her tend to resolve themselves. Inspiration incarnate \u2014 do not tell her we said incarnate, she will embroider it.", descFr: "Suspectement parfaite, rayonnante sans effort, agaçamment douée pour tout. Les combats menés près d’elle ont tendance à se résoudre tout seuls. L’incarnation de l’inspiration — surtout ne lui dites pas qu’on a dit « incarnation », elle va le broder.",
    unlock: null },

  /* ---- Poetry track: lines, and one haiku specialist ---- */
  { id: "wren", track: "poetry", trait: "stanzaBonus", traitLevel: 5, name: "Wren the Versewright", mode: "lines",
    preview: HERO_BASE.quin.preview, sprite: HERO_BASE.quin.sprite,
    magicSet: "quin", filter: "hue-rotate(130deg) saturate(1.3)",
    desc: "Counts in lines, thinks in stanzas. Damage dealt per line written \u2014 quality of the verse is, mercifully, not judged.", descFr: "Il compte en vers, il pense en strophes. Les dégâts se comptent par ligne écrite — la qualité du vers, heureusement, n’est pas jugée.",
    unlock: null },
  { id: "isamu", track: "poetry", trait: "modeHaiku", name: "Isamu the Haiku Hermit", mode: "haiku",
    preview: HERO_BASE.selphie.preview, sprite: HERO_BASE.selphie.sprite,
    magicSet: "selphie", filter: "hue-rotate(190deg) saturate(1.4)",
    desc: "Five, seven, five \u2014 or it doesn't count. Each true haiku strikes the monster. Use the syllable counter and correct it by hand when it lies.", descFr: "Cinq, sept, cinq — sinon ça ne compte pas. Chaque haïku véritable frappe le monstre. Utilisez le compteur de syllabes et corrigez-le à la main quand il ment.",
    unlock: null },
  { id: "slam-poet", track: "poetry", trait: "none", name: "The Slam Poet",
    preview: "img/heroes/slam-poet.png", sprite: "img/heroes/slam-poet.png", magicSet: "slam-poet",
    desc: "Backwards beret, microphone always on. Counts finger-snaps per line and quietly judges your outfit. The audience snaps when the monster falls \u2014 that is the rule.", descFr: "Béret à l’envers, micro toujours ouvert. Il compte les claquements de doigts par ligne et juge votre tenue en silence. Le public claque des doigts quand le monstre tombe — c’est la règle.",
    unlock: null },
  { id: "meter-maid", track: "poetry", trait: "pauseHalf", traitLevel: 5, name: "The Meter Maid",
    preview: "img/heroes/meter-maid.png", sprite: "img/heroes/meter-maid.png", magicSet: "meter-maid",
    desc: "Traffic cop of iambic pentameter. Ticket pad out, whistle ready: she fines every wrong-footed line on sight. Your meter has been parked illegally.", descFr: "Agente de la circulation de l’iambe pentamètre. Carnet de contraventions en main, sifflet prêt : elle verbalise à vue tout vers qui boite. Votre mètre était garé en infraction.",
    unlock: null },
  { id: "emily-dickinson", track: "poetry", trait: "dashDouble", traitLevel: 5, name: "Emily Dickinson",
    preview: "img/heroes/emily-dickinson.png", sprite: "img/heroes/emily-dickinson.png", magicSet: "emily-dickinson",
    desc: "Amherst's finest recluse. Wrote some 1,800 poems, published almost none, scribbled on envelopes and paper scraps, and weaponised the em-dash. Attacks from inside her room, tied with string.", descFr: "La recluse la plus célèbre d’Amherst. Quelque 1 800 poèmes écrits, presque aucun publié, griffonnés sur des enveloppes et des bouts de papier, et le tiret cadratin porté aux nues. Elle attaque depuis sa chambre, ses poèmes liés avec de la ficelle.",
    unlock: null },
  { id: "bard", track: "poetry", trait: "exp50", name: "The Bard",
    preview: "img/heroes/bard.png", sprite: "img/heroes/bard.png", magicSet: "bard",
    desc: "William Shakespeare: ruff collar, skull tucked under one arm, inventing words faster than anyone can keep up, and smug about it. Patron saint of the sonnet and the rhyming couplet.", descFr: "William Shakespeare : col fraise, crâne sous un bras, il invente des mots plus vite que quiconque ne peut suivre, et il s’en rengorge. Saint patron du sonnet et du distique rimé.",
    unlock: null },
  { id: "sappho", track: "poetry", trait: "modeFragments", mode: "fragments", name: "Sappho",
    preview: "img/heroes/sappho.png", sprite: "img/heroes/sappho.png", magicSet: "sappho",
    desc: "Ancient Greek lyric legend whose poems survive in fragments \u2014 literal shards of papyrus. Fights in beautiful broken pieces, lyre in hand, a couple of thousand years early and still winning.", descFr: "Légende de la lyrique grecque antique dont les poèmes ne survivent qu’en fragments — de véritables éclats de papyrus. Elle combat en beaux morceaux brisés, lyre en main, deux mille ans d’avance et toujours gagnante.",
    unlock: null },
  { id: "brel", track: "poetry", trait: "vitality150", traitLevel: 10, name: "Grand Jacques",
    preview: "img/heroes/brel.png", sprite: "img/heroes/brel.png", magicSet: "brel",
    desc: "Grand Jacques: Jacques Brel, the Belgian chansonnier who built cathedrals out of breath and consonants. Sings like every verse is a storm about to break \u2014 vintage microphone in one hand, the other conducting the weather.", descFr: "Grand Jacques : Jacques Brel, le chansonnier belge qui a bâti des cathédrales avec du souffle et des consonnes. Il chante comme si chaque couplet était un orage sur le point d’éclater — micro vintage dans une main, l’autre dirige la météo.",
    unlock: null },
  { id: "lord-vlad", track: "poetry", trait: "criticInvuln", name: "Lord Vlad",
    preview: "img/heroes/lord-vlad.png", sprite: "img/heroes/lord-vlad.png", magicSet: "lord-vlad",
    desc: "A villain. In a world that rewards soft language and managed appearances, he chooses severity on purpose. Noblesse oblige. He is forced to destroy with the truth anything that can be. Not because destruction is beautiful, but because denial is more corrosive than ruin. The mask is not hiding the character. The mask is the character.",
    descFr: "Un vilain. Dans un monde qui récompense le langage doux et les apparences maîtrisées, il choisit la sévérité à dessein. Noblesse oblige. Il est contraint de détruire par la vérité tout ce qui peut l’être. Non parce que la destruction est belle, mais parce que le déni est plus corrosif que la ruine. Le masque ne cache pas le personnage. Le masque est le personnage.",
    unlock: null },

  /* ---- Editing track: rework existing text ---- */
  { id: "margin", track: "editing", trait: "bothWaysHeal", traitLevel: 5, name: "Ms. Margin, Proofreader", mode: "edit",
    preview: HERO_BASE.karen.preview, sprite: HERO_BASE.karen.sprite,
    magicSet: "karen", filter: "hue-rotate(230deg) saturate(1.2)",
    desc: "Every word you add or cut fights back against the monster. Import a draft, then rework it: additions glow green, deletions red.", descFr: "Chaque mot que vous ajoutez ou supprimez riposte contre le monstre. Importez un brouillon, puis retravaillons-le : les ajouts brillent en vert, les suppressions en rouge.",
    unlock: null },
  { id: "professor-strunk", track: "editing", trait: "deletionsDouble", traitLevel: 10, name: "Professor Strunk",
    preview: "img/heroes/professor-strunk.png", sprite: "img/heroes/professor-strunk.png", magicSet: "professor-strunk",
    desc: "Stern grammarian whose pocket watch is engraved OMIT NEEDLESS WORDS. Ruler at the ready for knuckles, commas and dangling modifiers \u2014 all of which he considers the same offence.", descFr: "Grammairien sévère dont la montre de poche est gravée « OMIT NEEDLESS WORDS » (omettez les mots inutiles). Règle prête pour les jointures, les virgules et les participes pendants — trois délits à ses yeux identiques.",
    unlock: null },
  { id: "beta", track: "editing", trait: "exp50", name: "Beta the Reader",
    preview: "img/heroes/beta.png", sprite: "img/heroes/beta.png", magicSet: "beta",
    desc: "Magnifying glass permanently attached. Sticky notes on everything, including the sticky notes. Will absolutely leave feedback on paragraphs you deleted years ago.", descFr: "Loupe attachée en permanence. Des notes autocollantes partout, y compris sur les notes autocollantes. Il laissera sans aucun doute des commentaires sur des paragraphes supprimés il y a des années.",
    unlock: null },
  { id: "grammar-enforcer", track: "editing", trait: "pauseHalf", traitLevel: 10, name: "The Grammar Enforcer",
    preview: "img/heroes/grammar-enforcer.png", sprite: "img/heroes/grammar-enforcer.png", magicSet: "grammar-enforcer",
    desc: "Sergeant S.S. \u2014 Sentence Sniper. (The S.S. stands for Sentence Sniper. Definitely not that S.S.) He corrects grammar at red-pen point, armband caret and all. Dangling modifiers will be detained.", descFr: "Sergente S.S. — Sniper de Phrases. (Les S.S. signifient Sniper de Phrases. Absolument pas cet autre S.S.) Elle corrige la grammaire au stylo rouge, caret de brassard compris. Les participes pendants seront arrêtés.",
    unlock: null },
  { id: "chekhov", track: "editing", trait: "actPayoff", traitLevel: 5, name: "Chekhov's Gunslinger",
    preview: "img/heroes/chekhov.png", sprite: "img/heroes/chekhov.png", magicSet: "chekhov",
    desc: "Every gun introduced in act one must fire by act three \u2014 that is the law he rides by. Bandolier loaded with plot points, revolver polished. Whatever you start, he makes sure you deliver.", descFr: "Chaque arme introduite au premier acte doit tirer au troisième — c’est la loi selon laquelle il chevauche. Bandoulière chargée de points d’intrigue, revolver poli. Tout ce que vous commencez, il veille à ce que vous le livriez.",
    unlock: null },
  { id: "madame-guillotine", track: "editing", trait: "modeCensor", mode: "censor", name: "Miss Guillotine",
    preview: "img/heroes/madame-guillotine.png", sprite: "img/heroes/madame-guillotine.png", magicSet: "madame-guillotine",
    desc: "Miss Guillotine edits by beheading. Bloated sentences, dangling clauses, adverbs seen loitering: off with their heads, cleanly, at neck level, with a tricolour ribbon for ceremony.", descFr: "Miss Guillotine édite en décapitant. Phrases enflées, propositions pendantes, adverbes en attente : qu’on leur coupe la tête, proprement, au niveau du cou, avec un ruban tricolore pour la cérémonie.",
    unlock: null },
  { id: "continuity-inspector", track: "editing", trait: "enrageHalf", traitLevel: 10, name: "The Continuity Inspector",
    preview: "img/heroes/continuity-inspector.png", sprite: "img/heroes/continuity-inspector.png", magicSet: "continuity-inspector",
    desc: "Patrolling your timeline with clipboard and badge. Resurrected characters, swords teleporting between hands, seasons changing mid-scene: all ticketed on the spot.", descFr: "Il patrouille votre ligne temporelle, bloc-notes et badge en main. Personnages ressuscités, épées qui changent de main en pleine scène, saisons qui basculent au milieu d’une scène : le tout verbalisé sur place.",
    unlock: null },
  { id: "glados", track: "editing", trait: "binaryTransform", name: "G.L.A.D.O.S.",
    preview: "img/heroes/glados.png", sprite: "img/heroes/glados.png", magicSet: "glados",
    desc: "Genial Literary Assistant, Designed for Optimal Stories. A tin-can cinema robot with bolts through its head and a lit core where its heart should be. It has read every draft you have ever written. Write, or die. (The nameplate is counting.)", descFr: "Assistante Littéraire Géniale, Optimisée pour des Récits Durables. Un robot-cinéma en fer-blanc avec des boulons traversant la tête et un cœur lumineux là où le cœur devrait être. Elle a lu chacun des brouillons que vous avez un jour écrits. Écrivez, ou mourez. (La plaque compte.)",
    unlock: null },
  { id: "albus", track: "editing", trait: "restart100", name: "Albus the Rewriter",
    preview: "img/heroes/albus.png", sprite: "img/heroes/albus.png", magicSet: "albus",
    desc: "Albus went back in time and redid the whole adventure a few times until it worked.", descFr: "Albus est retourné dans le passé et a refait toute l’aventure quelques fois jusqu’à ce que ça marche.",
    unlock: null },
  { id: "typist", track: "typing", trait: "idleNoDouble", traitLevel: 5, name: "The Typist", mode: "type",
    preview: "img/heroes/typist.png", sprite: "img/heroes/typist.png", magicSet: "typist",
    desc: "Her typewriter has never jammed, her grammar has never slipped. She takes dictation at the speed of thought and files everything twice.", descFr: "Sa machine à écrire ne s’est jamais bloquée, sa grammaire jamais fautive. Elle prend la dictée à la vitesse de la pensée et classe tout en double.",
    unlock: null },
  { id: "terminal-operator", track: "typing", trait: "vitality125", traitLevel: 5, name: "The Terminal Operator", mode: "type",
    preview: "img/heroes/terminal-operator.png", sprite: "img/heroes/terminal-operator.png", magicSet: "terminal-operator",
    desc: "Glass eyes glued to green text, headset clamped on: she talks to the mainframe so you don’t have to.", descFr: "Les yeux rivés au texte vert, casque vissé : elle parle au mainframe pour que vous n’ayez pas à le faire.",
    unlock: null },
  { id: "programmer", track: "typing", trait: "correctionHeal", traitLevel: 10, name: "The Programmer", mode: "type",
    preview: "img/heroes/programmer.png", sprite: "img/heroes/programmer.png", magicSet: "programmer",
    desc: "Compiles at dawn, debugs at midnight. Her keyboard is worn smooth in the shape of her intentions.", descFr: "Compile à l’aube, débogue à minuit. Son clavier est poli à la forme de ses intentions.",
    unlock: null },
  { id: "stenographer", track: "typing", trait: "cpmMode", name: "The Stenographer", mode: "type",
    preview: "img/heroes/stenographer.png", sprite: "img/heroes/stenographer.png", magicSet: "stenographer",
    desc: "Fingers flying over twin keys, every syllable on paper before it’s finished being said. Courtrooms fear her most.", descFr: "Doigts volants sur les doubles touches, chaque syllabe sur le papier avant la fin de la phrase. Les tribunaux la craignent le plus.",
    unlock: null },
  { id: "telegraph-operator", track: "typing", trait: "morseTransform", name: "The Telegraph Operator", mode: "type",
    preview: "img/heroes/telegraph-operator.png", sprite: "img/heroes/telegraph-operator.png", magicSet: "telegraph-operator",
    desc: "Morse by the mile: dots and dashes faster than gossip travels. If it arrives garbled, it wasn’t him — it was the weather.", descFr: "Le morse à la chaîne : points et traits plus vite que les ragots. Si ça arrive brouillé, ce n’est pas lui — c’est la météo.",
    unlock: null },
  { id: "sysadmin", track: "typing", trait: "reboot25", traitLevel: 10, name: "The SysAdmin", mode: "type",
    preview: "img/heroes/sysadmin.png", sprite: "img/heroes/sysadmin.png", magicSet: "sysadmin",
    desc: "She has turned it off and on again ten thousand times, and it has worked ten thousand times. Do not interrupt the reboot.", descFr: "Elle l’a éteint et rallumé dix mille fois, et ça a marché dix mille fois. N’interrompez pas le redémarrage.",
    unlock: null },
  { id: "hacker", track: "typing", trait: "armor75", traitLevel: 10, name: "The Hacker", mode: "type",
    preview: "img/heroes/hacker.png", sprite: "img/heroes/hacker.png", magicSet: "hacker",
    desc: "Face half-lit by scrolling code, fingers drumming countdowns. Everything is a locked door; she just hasn’t met the right one.", descFr: "Visage à moitié éclairé par du code qui défile, doigts tambourinant des comptes à rebours. Tout est une porte verrouillée ; elle n’a simplement pas encore rencontré la bonne.",
    unlock: null },
  { id: "ai-assistant", track: "typing", trait: "sentenceHeal", traitLevel: 10, name: "The AI Assistant", mode: "type",
    preview: "img/heroes/ai-assistant.png", sprite: "img/heroes/ai-assistant.png", magicSet: "ai-assistant",
    desc: "It transcribes, translates and finishes your sentences — politely, instantly, and with unsettling handwriting. Your move.", descFr: "Elle transcrit, traduit et termine vos phrases — poliment, instantanément, avec une écriture troublante. À vous de jouer.",
    unlock: null },
  { id: "closed-claw", track: "typing", trait: "pasteAllow", name: "Closed Claw", mode: "type",
    preview: "img/heroes/closed-claw.png", sprite: "img/heroes/closed-claw.png", magicSet: "closed-claw",
    desc: "A crab with eight legs, two very confident claws and absolutely no respect for the home row. It automates the typing, documents the automation, then asks whether you'd like a summary. It types faster with claws than you do with hands.", descFr: "Un crabe à huit pattes, deux pinces très sûres d’elles et aucun respect pour la rangée de départ. Il automatise la frappe, documente l’automatisation, puis vous demande si vous voulez un résumé. Il tape plus vite avec ses pinces que vous avec vos mains.",
    unlock: null },
];

/** Total-level unlocks by position within a track (0-based index into the
 *  track's hero list). The first two heroes are free; the rest unlock as the
 *  summed levels of the track's unlocked heroes grow. The gaps widen because
 *  each newly unlocked hero starts at level 1 and immediately adds 1 to the
 *  total: 2 (the free heroes) + 5 earned = 7, then +6 each (5 earned + 1 from
 *  the new hero) up to 25, then +11 each (10 earned + 1) up to 58. */
export const TRACK_UNLOCK_TOTALS = [0, 0, 7, 13, 19, 25, 36, 47, 58];

/** Roster order per track (display order + unlock-threshold position).
 *  Unique-mode heroes sit early so their modes are reachable sooner. */
export const HERO_ORDER = {
  prose: ["red", "ghostwriter", "karen", "quin", "selphie", "captain-outline", "rose-lightseer", "light-kagami", "mary-sue"],
  poetry: ["wren", "isamu", "sappho", "bard", "slam-poet", "meter-maid", "emily-dickinson", "brel", "lord-vlad"],
  editing: ["margin", "madame-guillotine", "beta", "professor-strunk", "grammar-enforcer", "chekhov", "continuity-inspector", "glados", "albus"],
  typing: ["terminal-operator", "typist", "stenographer", "programmer", "sysadmin", "hacker", "ai-assistant", "telegraph-operator", "closed-claw"],
};
export function trackHeroes(track) {
  const list = HEROES.filter((h) => h.track === track);
  const ord = HERO_ORDER[track];
  if (!ord) return list;
  const sorted = ord.map((id) => list.find((h) => h.id === id)).filter(Boolean);
  return [...sorted, ...list.filter((h) => !ord.includes(h.id))];
}
export function heroTrackIndex(hero) { return hero ? trackHeroes(hero.track).indexOf(hero) : -1; }
export function heroUnlockTotal(hero) {
  const i = heroTrackIndex(hero);
  return i >= 0 ? (TRACK_UNLOCK_TOTALS[i] || 0) : 0;
}

/** Pad each track out to the full 3×3 grid with locked silhouettes. */
function padTrack(track, slots = 9) {
  const real = trackHeroes(track);
  const pad = [];
  for (let i = real.length; i < slots; i += 1) {
    pad.push({ id: `locked-${track}-${i}`, track, name: "?", locked: true,
      preview: "img/preview/0.png", desc: "This hero has yet to answer the call. Keep an eye out for newcomers in development.", descFr: "Ce héros n’a pas encore répondu à l’appel. Gardez l’œil ouvert pour les nouveaux venus en développement." });
  }
  return [...real, ...pad];
}
export const HERO_GRID = { prose: padTrack("prose"), poetry: padTrack("poetry"), editing: padTrack("editing"), typing: padTrack("typing") };

export function heroById(id) { return HEROES.find((h) => h.id === id) || null; }

/** Effective counting mode for a hero (track heroes inherit the track mode). */
export function heroMode(hero) {
  if (!hero) return "words";
  if (hero.mode) return hero.mode;
  return TRACKS.find((t) => t.id === hero.track)?.mode || "words";
}

/* ------------------------------ monsters ------------------------------ */
/* 9 slots. `interval`/`damage` are the monster's own base values; the  */
/* settings panel multiplies them (see app.js).                          */

export const MONSTERS = [
  { id: "ink-slime", name: "Ink Slime", nameFr: "Slime d’Encre", behavior: "steady", typeScale: 0.75,
    preview: "img/monsters/ink-slime.png", sprite: "img/monsters/ink-slime.png", attackSprite: null,
    interval: 1000, damage: 1, winsToUnlock: 0,
    desc: "A spilled pot that learned ambition. Slow even by slime standards \u2014 it oozes toward you leaving half-finished sentences in its wake.", descFr: "Un pot renversé qui a appris l’ambition. Lent même pour un slime — il avance vers vous en laissant des phrases à moitié finies dans son sillage." },
  { id: "eraser-serpent", name: "Eraser Serpent", nameFr: "Serpent-Gomme", behavior: "pauseWhileTyping", typeScale: 0.9,
    preview: "img/monsters/eraser-serpent.png", sprite: "img/monsters/eraser-serpent.png", attackSprite: null,
    interval: 900, damage: 2, winsToUnlock: 0,
    desc: "Half snake, half pencil: a yellow pencil-body with a pink eraser for a tail and strong opinions about your first drafts. It strikes when your typing pauses, which is exactly when it does its rubbing-out.", descFr: "Moitié serpent, moitié crayon : un corps de crayon jaune avec une gomme rose en guise de queue et des opinions très arrêtées sur vos premiers brouillons. Il attaque quand votre frappe fait une pause, exactement le moment où il efface." },
  { id: "purple-griffin", name: "Purple Griffin", nameFr: "Griffon Violet", behavior: "enrage", typeScale: 0.8,
    preview: "img/monsters/purple-griffin.png", sprite: "img/monsters/purple-griffin.png", attackSprite: null,
    interval: 1900, damage: 2, winsToUnlock: 1, scale: 1.2,
    desc: "Violet feathers, a lion's muscle, talons like punctuation. Wounded pride makes it faster \u2014 the closer to defeat, the more furiously it swoops.", descFr: "Plumes violettes, muscles de lion, serres comme de la ponctuation. Un orgueil blessé l’accélère — plus il approche de la défaite, plus il fond furieusement." },
  { id: "notablock", name: "Not-A-Block", nameFr: "Pas-Un-Bloc", behavior: "steady", typeScale: 1.0,
    preview: "img/preview/m1.png", sprite: "img/1-1.gif", attackSprite: "img/1-2.gif",
    interval: 500, damage: 1, winsToUnlock: 2,
    desc: "A native of the Blocky Woods, this oblong has been ostracized all its life for its strange appearance. Attacks at a steady pace, typing or not.", descFr: "Originaire des Bois Blocs, cet oblong a été ostracisé toute sa vie à cause de son apparence étrange. Il attaque à un rythme régulier, que vous tapiez au clavier ou non." },
  { id: "grasping-grimoire", name: "Grasping Grimoire", nameFr: "Grimoire Saisissant", behavior: "idleStrikes", typeScale: 1.0,
    preview: "img/monsters/grasping-grimoire.png", sprite: "img/monsters/grasping-grimoire.png", attackSprite: null,
    interval: 1100, damage: 2, winsToUnlock: 3,
    desc: "A well-thumbed grimoire that grew a hand, and the hand grabbed a dagger on its way out. The hand does the fighting now, reaching further every moment you stall \u2014 its blows double in force after a few idle seconds.", descFr: "Un grimoire bien feuilleté qui s’est fait pousser une main, et la main a attrapé une dague en sortant. La main combat désormais, s’allongeant à chaque instant où vous hésitez — ses coups doublent de force après quelques secondes d’inactivité." },
  { id: "tall-dark-stranger", name: "Tall Dark Stranger", nameFr: "Grand Étranger Sombre", behavior: "idleStrikes", typeScale: 1.15,
    preview: "img/monsters/tall-dark-stranger.png", sprite: "img/monsters/tall-dark-stranger.png", attackSprite: null,
    interval: 1500, damage: 3, winsToUnlock: 5,
    desc: "Very tall. Very black. Very wiggly. It stands perfectly still while you're writing, then somehow appears much closer when you stop. Its blows double in force after a few idle seconds \u2014 keep moving.", descFr: "Très grand. Très noir. Très sinueux. Il reste parfaitement immobile pendant que vous écrivez, puis apparaît mystérieusement beaucoup plus près quand vous vous arrêtez. Ses coups doublent de force après quelques secondes d’inactivité — continuez." },
  { id: "paper-golem", name: "Paper Golem", nameFr: "Golem de Papier", behavior: "steady", typeScale: 1.25,
    preview: "img/monsters/paper-golem.png", sprite: "img/monsters/paper-golem.png", attackSprite: null,
    interval: 1300, damage: 5, winsToUnlock: 6,
    desc: "Built from rejected drafts and crumpled first attempts, held together by tape and spite. Slow, stubborn, and entirely unbothered by your deadline. Steady, heavy blows, typing or not.", descFr: "Bâti de brouillons rejetés et de premières tentatives froissées, tenu ensemble par du scotch et de la rancœur. Lent, têtu, et totalement indifférent à vos échéances. Coups lourds et réguliers, que vous tapiez au clavier ou non." },
  { id: "dark-knight", name: "Ink Knight", nameFr: "Chevalier d’Encre", behavior: "pauseWhileTyping", typeScale: 1.2,
    preview: "img/monsters/ink-knight.png", sprite: "img/monsters/ink-knight.png", attackSprite: null,
    interval: 800, damage: 4, winsToUnlock: 7,
    desc: "Armour black as a margin note, sword a sharpened quill. Honor-bound, he waits until your fingers still before he strikes \u2014 keep typing and he can only glare. Hits like a falling inkpot when he does strike.", descFr: "Armure noire comme une note en marge, épée en plume aiguisée. Lié par l’honneur, il attend que vos doigts s’arrêtent pour frapper — tapez encore et il ne peut que vous fusiller du regard. Il frappe comme un encrier qui tombe quand il frappe enfin." },
  { id: "palimpsest-dragon", name: "Palimpsest Dragon", nameFr: "Dragon Palimpseste", behavior: "enrage", typeScale: 0.9,
    preview: "img/monsters/white-dragon.png", sprite: "img/monsters/white-dragon.png", attackSprite: null,
    interval: 2200, damage: 4, winsToUnlock: 10, scale: 1.85,
    desc: "Snow-white and covered in somebody else's writing \u2014 centuries of notes, margins and marginalia, scrawled across its scales. It has read everything you have ever written, and it did not enjoy it. The more you write against it, the faster it swoops. Absolutely unfair, by design: the final monster.", descFr: "Blanc comme neige et couvert des écrits de quelqu’un d’autre — des siècles de notes, de marges et d’annotations griffonnés sur ses écailles. Il a lu tout ce que vous avez un jour écrit, et il n’a pas aimé. Plus vous écrivez contre lui, plus il fond vite. Injuste par conception : le monstre final." },
];

function padMonsters(slots = 9) {
  const pad = [];
  for (let i = MONSTERS.length; i < slots; i += 1) {
    pad.push({ id: `locked-monster-${i}`, name: "?", locked: true,
      preview: "img/preview/0.png",
      desc: "This monster has yet to be discovered. Keep an eye out for newcomers in development.", descFr: "Ce monstre n’a pas encore été découvert. Gardez l’œil ouvert pour les nouveaux venus en développement." });
  }
  return [...MONSTERS, ...pad];
}
export const MONSTER_GRID = padMonsters();

export function monsterById(id) { return MONSTERS.find((m) => m.id === id) || null; }

export const BEHAVIOR_NOTES = {
  steady: "Steady attacks, typing or not.",
  pauseWhileTyping: "Pauses its attacks while you're typing.",
  idleStrikes: "Hits twice as hard when you've gone idle.",
  enrage: "Attacks faster as its HP falls.",
};

export const BEHAVIOR_NOTES_FR = {
  steady: "Attaques régulières, que vous tapiez au clavier ou non.",
  pauseWhileTyping: "Fait une pause dans ses attaques pendant que vous tapez.",
  idleStrikes: "Frappe deux fois plus fort quand vous êtes inactif.",
  enrage: "Attaque de plus en plus vite à mesure que ses PV chutent.",
};

export const BEHAVIOR_NOTES_TYPE = {
  steady: "In Typing fights: attacks on schedule, whatever your pace.",
  pauseWhileTyping: "In Typing fights: attacks only while your average WPM is below the target.",
  idleStrikes: "In Typing fights: attacks on schedule, but hits twice as hard while your average WPM is below the target.",
  enrage: "In Typing fights: attacks faster as its HP falls.",
};

export const BEHAVIOR_NOTES_TYPE_FR = {
  steady: "En dactylographie : attaques régulières, quelle que soit votre allure.",
  pauseWhileTyping: "En dactylographie : attaque seulement quand votre moyenne en WPM est sous l’objectif.",
  idleStrikes: "En dactylographie : attaques régulières, mais deux fois plus fort quand votre moyenne en WPM est sous l’objectif.",
  enrage: "En dactylographie : attaque de plus en plus vite à mesure que ses PV chutent.",
};

/* ------------------------------ themes ------------------------------ */
/* Preserved from the original changeColor(): paper/ink/page + backdrop. */

export const THEMES = {
  "1": { label: "Light Gray", labelFr: "Gris clair", paper: "#ffffff", ink: "#000000", page: "#eeeeee", bg: "img/bg2.png" },
  "2": { label: "Midnight", labelFr: "Minuit",   paper: "#1a1334", ink: "#999ca7", page: "#26294a", bg: "img/bg6.png" },
  "3": { label: "Bamboo", labelFr: "Bambou",     paper: "#5a8a81", ink: "#ccf2ff", page: "#51574a", bg: "img/bg3.png" },
  "4": { label: "Latte",      paper: "#eeeade", ink: "#4c3f37", page: "#d5c6b0", bg: "img/bg5.png" },
  "5": { label: "Sea Foam", labelFr: "Écume de mer",   paper: "#e0ecf4", ink: "#4d004b", page: "#9ebcda", bg: "img/bg1.png" },
  "6": { label: "Dark Gray", labelFr: "Gris foncé",  paper: "#222222", ink: "#eeeeee", page: "#333333", bg: "img/bg4.png" },
  "7": { label: "Mainframe",  paper: "#000000", ink: "#3cff00", page: "#1a1717", bg: "img/hacked.png" },
  "8": { label: "Hydrangea", labelFr: "Hortensia",  paper: "#5e3e67", ink: "#ffc759", page: "#90748a", bg: "img/spooked.png" },
};

/* ------------------------------ settings ------------------------------ */

export const THEME_ORDER = ["1", "6", "2", "3", "4", "5", "7", "8"]; // Dark Gray second

export const SPEED_OPTIONS = [
  { value: "4",    label: "Pathetic (monster ×4 slower)", labelFr: "Pathétique (monstre ×4 plus lent)" },
  { value: "2",    label: "Slow (monster ×2 slower)", labelFr: "Lent (monstre ×2 plus lent)" },
  { value: "1",    label: "Moderate", labelFr: "Modéré" },
  { value: "0.5",  label: "Speedy (monster ×2 faster)", labelFr: "Rapide (monstre ×2 plus rapide)" },
  { value: "0.25", label: "Turret Gun (monster ×4 faster)", labelFr: "Tourelle (monstre ×4 plus rapide)" },
];

export const ATTACK_OPTIONS = [
  { value: "0.5", label: "Miniscule (½ damage)", labelFr: "Minuscule (½ dégâts)" },
  { value: "1",   label: "Unimpressive", labelFr: "Peu impressionnant" },
  { value: "1.5", label: "Strong (×1.5 damage)", labelFr: "Fort (×1,5 dégâts)" },
  { value: "2",   label: "Hulk (×2 damage)", labelFr: "Hulk (×2 dégâts)" },
  { value: "3",   label: "Exterminator (×3 damage)", labelFr: "Exterminateur (×3 dégâts)" },
];

export const FONT_OPTIONS = [
  { value: "'Roboto', sans-serif",        label: "Roboto" },
  { value: "'Anonymous Pro', monospace",  label: "Anonymous Pro" },
  { value: "'Merriweather', serif",       label: "Merriweather" },
  { value: "'Indie Flower', cursive",     label: "Indie Flower" },
  { value: "'Muli', sans-serif",          label: "Muli" },
];

export const SIZE_OPTIONS = [
  { value: "14px", label: "Small", labelFr: "Petit" },
  { value: "17px", label: "Medium", labelFr: "Moyen" },
  { value: "20px", label: "Large", labelFr: "Grand" },
  { value: "24px", label: "Larger", labelFr: "Plus grand" },
  { value: "28px", label: "Huge", labelFr: "Énorme" },
];

/** Editing is slower, deliberate work compared with drafting — and the text
 *  is cold. In edit fights every monster's attack interval is multiplied by
 *  this factor (half as many attacks), so editing isn't fought at drafting pace. */
export const MONSTER_EDIT_INTERVAL_MULT = 2;

export const GOAL_HINTS = {
  words: { unit: "words",   label: "words",   labelFr: "mots",   suggested: "500", expPerUnit: 1 },
  lines: { unit: "lines",   label: "lines",   labelFr: "lignes", suggested: "20", expPerUnit: 10 },
  haiku: { unit: "haikus",  label: "haikus (5-7-5)", labelFr: "haïkus (5-7-5)", suggested: "3", expPerUnit: 10 },
  edit:  { unit: "changes", label: "word changes", labelFr: "changements de mots", suggested: "50", expPerUnit: 1 },
  type:  { unit: "wpm",     label: "words per minute", labelFr: "mots par minute", suggested: "40", expPerUnit: 1 },
  sentences: { unit: "sentences", label: "sentences", labelFr: "phrases", suggested: "60", expPerUnit: 8 },
  fragments: { unit: "short lines", label: "short lines (5 words or fewer)", labelFr: "lignes courtes (5 mots ou moins)", suggested: "15", expPerUnit: 10 },
  censor: { unit: "deletions", label: "word deletions", labelFr: "mots supprimés", suggested: "50", expPerUnit: 1 },
  typecpm: { unit: "cpm",   label: "characters per minute", labelFr: "caractères par minute", suggested: "250", expPerUnit: 1 },
};

/* Hero traits: one per hero (or a unique mode). `traitLevel` on the hero says
 * at which hero level the trait wakes up (absent = 1, i.e. free). The fight
 * engine snapshots the active trait into the session at Fight! time. */
export const TRAITS = {
  vitality125: { name: "Vitality", nameFr: "Vitalité", desc: "HP cap 125.", descFr: "PV max 125." },
  vitality150: { name: "Storm lungs", nameFr: "Poumons de tempête", desc: "HP cap 150.", descFr: "PV max 150." },
  exp50: { name: "Fast learner", nameFr: "Apprentissage rapide", desc: "+50% EXP from every win.", descFr: "+50 % d’EXP par victoire." },
  regen2: { name: "Dual-wielder", nameFr: "Deux mains", desc: "Heals +2 HP per keystroke inserted instead of +1.", descFr: "Soigne +2 PV par frappe insérée au lieu de +1." },
  enrageHalf: { name: "Douse", nameFr: "Éteindre", desc: "Monsters that speed up as they get weaker do so half as fast against you.", descFr: "Les monstres qui accélèrent en s’affaiblissant le font deux fois moins vite contre vous." },
  headstart10: { name: "Headstart", nameFr: "Avance", desc: "Begins the fight at 10% of the goal.", descFr: "Commence le combat à 10 % de l’objectif." },
  interval133: { name: "Foresight", nameFr: "Prescience", desc: "The monster attacks about 25% less often.", descFr: "Le monstre attaque environ 25 % moins souvent." },
  idleNoDouble: { name: "Patient", nameFr: "Patient", desc: "Monsters never hit harder while you're idle.", descFr: "Les monstres ne frappent jamais plus fort pendant vos temps morts." },
  effortless: { name: "Effortless", nameFr: "Sans effort", desc: "Takes half damage, gains double EXP.", descFr: "Subit moitié de dégâts, gagne double d’EXP." },
  stanzaBonus: { name: "Stanzas", nameFr: "Strophes", desc: "Every 4th completed line grants +1 bonus progress.", descFr: "Chaque 4e ligne terminée donne +1 de progression bonus." },
  pauseHalf: { name: "Ticketed", nameFr: "Verbalisé", desc: "Monsters that attack during your pauses deal half damage.", descFr: "Les monstres qui attaquent pendant vos pauses infligent moitié de dégâts." },
  dashDouble: { name: "Em-dash", nameFr: "Tiret cadratin", desc: "A line containing an em-dash (—) counts double progress.", descFr: "Une ligne contenant un tiret cadratin (—) compte double." },
  criticInvuln: { name: "Critic", nameFr: "Critique", desc: "Takes no damage. Criticises your text in little bubbles while you write.", descFr: "Ne subit aucun dégât. Critique votre texte dans des bulles pendant que vous écrivez." },
  bothWaysHeal: { name: "Both ways", nameFr: "Dans les deux sens", desc: "Deletions heal +1 HP each, just like additions.", descFr: "Les suppressions soignent +1 PV chacune, comme les ajouts." },
  deletionsDouble: { name: "Omit needless words", nameFr: "Omettez les mots inutiles", desc: "Deletions count double progress.", descFr: "Les suppressions comptent double en progression." },
  actPayoff: { name: "Act-three payoff", nameFr: "Conclusion de l’acte III", desc: "Every 10th word-change grants +1 bonus progress and +5 HP.", descFr: "Chaque 10e changement de mot donne +1 de progression bonus et +5 PV." },
  binaryTransform: { name: "Machine code", nameFr: "Code machine", desc: "Converts your text to binary when the fight starts. Save your text first!", descFr: "Convertit votre texte en binaire au début du combat. Sauvez votre texte d’abord !" },
  restart100: { name: "Change the world", nameFr: "Changer le monde", desc: "Every fatal blow restores 100 HP instead — but the text fades a little more each time.", descFr: "Chaque coup fatal restaure 100 PV — mais le texte s’estompe un peu plus à chaque fois." },
  none: { name: "Lame", nameFr: "Nul", desc: "No effect. None whatsoever.", descFr: "Aucun effet. Aucun, vraiment." },
  correctionHeal: { name: "Debugger", nameFr: "Débogage", desc: "Correcting a mistake heals +1 HP.", descFr: "Corriger une erreur soigne +1 PV." },
  reboot25: { name: "Reboot", nameFr: "Redémarrage", desc: "Once per fight, a fatal blow restores 25 HP instead of ending the fight.", descFr: "Une fois par combat, un coup fatal restaure 25 PV au lieu de terminer le combat." },
  armor75: { name: "Firewall", nameFr: "Pare-feu", desc: "Takes 25% less damage.", descFr: "Subit 25 % de dégâts en moins." },
  sentenceHeal: { name: "Finishes your sentences", nameFr: "Termine vos phrases", desc: "Completing a sentence ( . ! ? ) while typing heals +6 HP.", descFr: "Terminer une phrase ( . ! ? ) en dactylographie soigne +6 PV." },
  morseTransform: { name: "Telegram", nameFr: "Télégramme", desc: "Translates the text to Morse code before you type it.", descFr: "Traduit le texte en code morse avant que vous le tapiez." },
  pasteAllow: { name: "The secret", nameFr: "Le secret", desc: "Paste is allowed in the typing box. Yes, really.", descFr: "Le collage est autorisé dans la zone de frappe. Oui, vraiment." },
  cpmMode: { name: "Noise machine", nameFr: "Machine à bruit", desc: "Unique mode: pace is measured in characters per minute instead of words per minute.", descFr: "Mode unique : l’allure se mesure en caractères par minute au lieu de mots par minute." },
  healWord1: { name: "Twin keys", nameFr: "Touches jumelles", desc: "Heals +1 HP per finished word (monster damage scales to match).", descFr: "Soigne +1 PV par mot terminé (les dégâts du monstre s’ajustent en conséquence)." },
  healWord4: { name: "Claws", nameFr: "Pinces", desc: "Heals +4 HP per finished word (monster damage scales to match).", descFr: "Soigne +4 PV par mot terminé (les dégâts du monstre s’ajustent en conséquence)." },
  modeSentences: { name: "Unique mode: Sentences", nameFr: "Mode unique : Phrases", desc: "Progress counts finished sentences instead of words.", descFr: "La progression compte les phrases terminées au lieu des mots." },
  modeHaiku: { name: "Unique mode: Haiku", nameFr: "Mode unique : Haïku", desc: "Only true 5-7-5 haikus count as progress.", descFr: "Seuls les haïkus 5-7-5 véritables comptent." },
  modeFragments: { name: "Unique mode: Fragments", nameFr: "Mode unique : Fragments", desc: "Only short lines (5 words or fewer) count as progress.", descFr: "Seules les lignes courtes (5 mots ou moins) comptent." },
  modeCensor: { name: "Unique mode: Censor", nameFr: "Mode unique : Censeur", desc: "Only deletions count as progress; additions are ignored.", descFr: "Seules les suppressions comptent ; les ajouts sont ignorés." },
};
