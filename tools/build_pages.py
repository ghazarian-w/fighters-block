#!/usr/bin/env python3
"""Generate the static whatis/credits pages (EN + FR) from a single source.

The HTML skeleton (head, styles, layout) lives once per page type in
TEMPLATES; only the translated <main> bodies and titles differ per
language. This kills EN/FR structural drift: `python3 tools/build_pages.py`
rewrites whatis.html / whatis-fr.html / credits.html / credits-fr.html,
and `--check` (run in CI) fails if the committed pages differ from the
generated output or if the EN/FR bodies stop having the same structure
(same counts of headings, paragraphs and emphasized terms).

To edit the pages: change BODIES/TITLES below, run the script, commit
the regenerated HTML. Do not edit the .html files directly.
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILES = {("whatis", "en"): "whatis.html", ("whatis", "fr"): "whatis-fr.html",
         ("credits", "en"): "credits.html", ("credits", "fr"): "credits-fr.html"}
OTHER = {"en": ("fr", "Fran\u00e7ais"), "fr": ("en", "English")}

TEMPLATE_WHATIS = '<!DOCTYPE html>\n<html lang="%%LANG%%">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>%%TITLE%%</title>\n  <link rel="shortcut icon" type="image/png" href="img/favicon5.png">\n  <link rel="stylesheet" href="fonts/css/muli.css">\n  <link rel="stylesheet" href="fonts/css/chewy.css">\n  <link rel="stylesheet" href="fonts/css/merriweather.css">\n  <style>\n    body { margin: 0; padding: 0 20px 60px; background: #eee; color: #333;\n           font-family: Muli, system-ui, sans-serif; font-size: 19px; line-height: 1.55; }\n    main { max-width: 760px; margin: 0 auto; }\n    h1 { font-family: Chewy, cursive; margin: 48px 0 12px; font-size: 38px; }\n    h2 { font-family: Chewy, cursive; margin: 36px 0 8px; font-size: 27px; }\n    a { color: #c1272d; }\n    img.shot { display: block; max-width: 100%; border: 2px solid #777; margin: 18px 0; }\n    .fight-link { font-family: Chewy, cursive; font-size: 24px; }\n  </style>\n</head>\n<body>\n<main>\n  <p><a href="%%OTHER_HREF%%">%%OTHER_LABEL%%</a></p>\n%%BODY%%\n</main>\n</body>\n</html>\n'

TEMPLATE_CREDITS = '<!DOCTYPE html>\n<html lang="%%LANG%%">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>%%TITLE%%</title>\n  <link rel="shortcut icon" type="image/png" href="img/favicon5.png">\n  <link rel="stylesheet" href="fonts/css/muli.css">\n  <link rel="stylesheet" href="fonts/css/chewy.css">\n  <style>\n    body { margin: 0; padding: 0 20px 60px; background: #eee; color: #333;\n           font-family: Muli, system-ui, sans-serif; font-size: 19px; line-height: 1.55; }\n    main { max-width: 760px; margin: 0 auto; }\n    h1 { font-family: Chewy, cursive; margin: 48px 0 12px; font-size: 36px; }\n    a { color: #c1272d; }\n  </style>\n</head>\n<body>\n<main>\n  <p><a href="%%OTHER_HREF%%">%%OTHER_LABEL%%</a></p>\n%%BODY%%\n</main>\n</body>\n</html>\n'

TITLES = {
    ('whatis', 'en'): "What is Fighter's Block?",
    ('whatis', 'fr'): 'Qu’est-ce que Fighter’s Block ?',
    ('credits', 'en'): "Fighter's Block — Credits and Attributions",
    ('credits', 'fr'): 'Fighter’s Block — Crédits et attributions',
}

BODIES = {
    ('whatis', 'en'): '  <h1>What is Fighter’s Block?</h1>\n  <p>Fighter’s Block is a writing app that fights writer’s block and sheer laziness: rewards\n  for writing, punishments for stopping, wrapped in a turn-based RPG battle.</p>\n  <p>The monster deals continuous damage while you keep writing to heal and hurt it. Reach\n  your goal before your HP hits zero — refreshing mid-fight is fine; everything resumes\n  where you left off.</p>\n\n  <h1>How to play</h1>\n  <p>Pick a hero and a monster, enter a goal, click <strong>Fight!</strong> Writing hurts\n  the monster and heals you a little at a time — but only while the fight is running and\n  unpaused, so keep going.</p>\n\n  <h2>Four tracks</h2>\n  <p><strong>Prose</strong> — the classic fight: damage per word.</p>\n  <p><strong>Poetry</strong> — damage per line. Isamu the Haiku Hermit goes further: only a\n  true 5-7-5 haiku counts. The syllable counter estimates, and estimates can lie — correct\n  any line by hand.</p>\n  <p><strong>Editing</strong> — rework an existing draft: damage per word added or removed,\n  shown as a green/red diff. Editing is slower, colder work, so monsters attack at half\n  speed here.</p>\n  <p><strong>Typing</strong> — import a text (file or clipboard) and retype it exactly;\n  paste is disabled during the fight. Finishing a word heals +2 HP, and monsters judge\n  your WPM pace instead of your pauses — falling short of your goal only reduces EXP.</p>\n\n  <h1>Buttons</h1>\n  <p><strong>Pause</strong> — the monster stops; typing still hurts it but no longer heals\n  you. Ctrl+Alt+P, or just P when not typing. Opening Player, Settings or a file picker\n  auto-pauses too.</p>\n  <p><strong>Player</strong> — hero level and EXP, track unlock totals, wins, and options\n  for a new monster, copying your text, or erasing your save. <strong>Settings</strong> —\n  monster speed/attack multipliers (each monster keeps its character), fonts, sizes,\n  themes, text area.</p>\n  <p><strong>Focus</strong> — hides the stage and sprites, keeping just your text and the\n  HP bars. Ctrl+Alt+F, or F. <strong>Download / Import</strong> — save your writing as\n  .txt, or open a .txt/.md file into the editor (on the setup screen, Typing and Editing\n  also let you paste straight from your clipboard).</p>\n\n  <h1>Monsters</h1>\n  <p>They all fight differently: the Ink Slime, Not-A-Block and Paper Golem attack steadily;\n  the Eraser Serpent and Ink Knight strike when your typing pauses; the Grasping Grimoire\n  and Tall Dark Stranger creep closer while you’re idle, their blows doubling; the Purple\n  Griffin and Palimpsest Dragon speed up as they weaken. In Typing fights, the pause\n  and creep monsters key off your WPM pace instead of your pauses. Each setup card says how it\n  fights, and locked monsters unlock by winning fights.</p>\n\n  <h1>Sound interesting?</h1>\n  <p class="fight-link">Let’s <a href="index.html">FIGHT!</a></p>\n\n  <h2>Final notes</h2>\n  <p>Word counting works for English (and other space-separated languages) and Chinese.\n  Everything — text, EXP, settings — lives only in your browser’s local storage: no\n  account, no server, no analytics. Keeping a backup copy is still a good idea.</p>\n  <p>Thanks for giving Fighter’s Block a spin!</p>',
    ('whatis', 'fr'): '  <h1>Qu’est-ce que Fighter’s Block ?</h1>\n  <p>Fighter’s Block est une application d’écriture qui combat la page blanche et la pure\n  paresse : des récompenses pour écrire, des punitions pour s’arrêter, le tout enveloppé\n  dans un combat de RPG au tour par tour.</p>\n  <p>Le monstre inflige des dégâts en continu pendant que vous écrivez pour vous soigner et\n  le blesser. Atteignez votre objectif avant que vos PV ne tombent à zéro — rafraîchir la\n  page en plein combat n’est pas un problème, tout reprend où vous l’aviez laissé.</p>\n\n  <h1>Comment jouer ?</h1>\n  <p>Choisissez un héros et un monstre, entrez un objectif, cliquez sur\n  <strong>Combattre !</strong> Écrire blesse le monstre et vous soigne peu à peu — mais\n  seulement tant que le combat tourne et n’est pas en pause.</p>\n\n  <h2>Quatre parcours</h2>\n  <p><strong>Prose</strong> — le combat classique : des dégâts par mot.</p>\n  <p><strong>Poésie</strong> — des dégâts par vers. Isamu l’Hermite Haïku va plus loin :\n  seul un vrai haïku 5-7-5 compte. Le compteur de syllabes estime — et les estimations\n  peuvent mentir, alors corrigez n’importe quel vers à la main.</p>\n  <p><strong>Édition</strong> — retravailler un brouillon existant : des dégâts par mot\n  ajouté ou supprimé, en vert et rouge comme un diff. L’édition est un travail plus lent\n  et plus froid, alors les monstres attaquent deux fois moins vite ici.</p>\n  <p><strong>Dactylographie</strong> — importez un texte (fichier .txt/.md ou presse-papiers)\n  et retapez-le exactement ; le collage est désactivé pendant le combat. Terminer un mot\n  soigne +2 PV, et les monstres y jugent votre allure en WPM plutôt que vos pauses —\n  manquer l’objectif ne réduit que l’EXP gagnée.</p>\n\n  <h1>Boutons</h1>\n  <p><strong>Pause</strong> — le monstre s’arrête ; taper le blesse toujours, mais ne vous\n  soigne plus. Ctrl+Alt+P, ou P seul quand vous ne tapez pas. Ouvrir Joueur, Paramètres\n  ou un sélecteur de fichier met aussi en pause automatiquement.</p>\n  <p><strong>Joueur</strong> — niveau et EXP du héros, totaux de déverrouillage, victoires,\n  et options pour un nouveau monstre, copier votre texte ou effacer votre progression.\n  <strong>Paramètres</strong> — multiplicateurs de vitesse et de force du monstre (chaque\n  monstre garde son caractère), polices, tailles, thèmes, zone de texte.</p>\n  <p><strong>Concentration</strong> — masque la scène et les sprites, ne garde que votre\n  texte et les barres de PV. Ctrl+Alt+F, ou F. <strong>Télécharger / Importer</strong> —\n  enregistrez vos écrits en .txt, ou ouvrez un fichier .txt/.md dans l’éditeur (à la\n  préparation, la Dactylographie et l’Édition permettent aussi de coller depuis le presse-papiers).</p>\n\n  <h1>Monstres</h1>\n  <p>Ils combattent tous différemment : le Slime d’Encre, Pas-Un-Bloc et le Golem de Papier\n  attaquent régulièrement ; le Serpent-Gomme et le Chevalier d’Encre frappent quand votre\n  frappe fait une pause ; le Grimoire Saisissant et le Grand Étranger Sombre se rapprochent\n  pendant votre inactivité, leurs coups doublent ; le Griffon Violet et le Dragon\n  Palimpseste accélèrent à mesure qu’ils faiblissent. En dactylographie, les monstres de\n  pause et de progression se règlent sur votre allure en WPM plutôt que sur vos pauses.\n  Chaque fiche de préparation dit\n  comment il combat, et les monstres verrouillés se déverrouillent en gagnant des combats.</p>\n\n  <h1>Ça a l’air intéressant ?</h1>\n  <p class="fight-link">Allez, <a href="index.html">COMBATTEZ !</a></p>\n\n  <h2>Notes finales</h2>\n  <p>Le comptage de mots fonctionne en anglais (et les autres langues à espaces) ainsi\n  qu’en chinois. Tout — texte, EXP, paramètres — vit uniquement dans le stockage local de\n  votre navigateur : pas de compte, pas de serveur, pas d’analyse. Garder une copie de\n  sauvegarde reste une bonne idée.</p>\n  <p>Merci d’avoir essayé Fighter’s Block !</p>',
    ('credits', 'en'): '  <h1>Credits and Attributions</h1>\n  <p><strong>Original concept, game design, pixel art and code: Cerey</strong> (NaNoWriMo handle\n  “deadkanon”), who first released Fighter\'s Block in 2015 for NaNoWriMo — the original site is still\n  up at <a href="https://cerey.github.io/fighters-block/">cerey.github.io/fighters-block</a>, and the\n  original hero and monster sprites in <code>img/</code> here are theirs, preserved unchanged.</p>\n  <p>This revival — the rebuilt engine, the Poetry, Editing and Typing tracks, the total-level unlocks, and\n  the new heroes and monsters below — was put together for this copy of the game\n  with the assistance of an AI coding assistant, working from the original sprites.</p>\n  <p>The new monsters were generated for this revival in the same spirit, from simple pixel maps.</p>\n  <p>New heroes were likewise created for this revival, built in the same style from the original\n  sprite bases; the original four heroes\' art is preserved unchanged.</p>\n  <p>Special thanks to <strong>Lord Vlad</strong>, our gracious host.</p>\n  <p>Backgrounds: <a href="https://opengameart.org/content/platformer-tilesets">Zack Alvarado</a>,\n  <a href="https://opengameart.org/users/ansimuz?page=1">ansimuz</a>. Modified and used under\n  <a href="https://creativecommons.org/licenses/by/3.0/">CC-BY 3.0</a>.</p>\n  <p>Fonts from <a href="https://www.google.com/fonts">Google Fonts</a>, self-hosted in <code>fonts/</code>.</p>\n\n  <h1>Help!</h1>\n  <p>Fighter\'s Block keeps everything in your browser. If something looks wrong after an update,\n  open the Player panel in a fight and choose “Erase all saved progress” — that resets levels and\n  settings, but <strong>download your text first</strong>, as it is erased too.</p>\n  <p>Your writing is saved only on this device. There is no account and nothing leaves your browser,\n  so a backup copy (the Download button) is still a very good idea.</p>\n  <p>Thanks for giving Fighter\'s Block a spin!</p>\n  <p><a href="index.html">Back to the fight!</a></p>',
    ('credits', 'fr'): '  <h1>Crédits et attributions</h1>\n  <p><strong>Concept original, game design, pixel art et code : Cerey</strong> (pseudo NaNoWriMo\n  « deadkanon »), qui a publié Fighter’s Block en 2015 pour le NaNoWriMo — le site original est toujours en ligne sur\n  <a href="https://cerey.github.io/fighters-block/">cerey.github.io/fighters-block</a>, et les sprites originaux de héros et de monstres dans <code>img/</code> ici sont les siens, préservés inchangés.</p>\n  <p>Cette réédition — le moteur reconstruit, les parcours Poésie, Édition et Dactylographie, les déverrouillages par niveau total, et\n  les nouveaux héros et monstres ci-dessous — a été assemblée pour cette copie du jeu\n  avec l’aide d’un assistant de code IA, à partir des sprites originaux.</p>\n  <p>Les nouveaux monstres ont été générés pour cette réédition dans le même esprit, à partir de simples cartes de pixels.</p>\n  <p>Les nouveaux héros ont également été créés pour cette réédition, construits dans le même style à partir des bases de sprites originales ; l’art des quatre héros originaux est préservé inchangé.</p>\n  <p>Remerciements spéciaux à <strong>Lord Vlad</strong>, notre gracieux hôte.</p>\n  <p>Arrière-plans : <a href="https://opengameart.org/content/platformer-tilesets">Zack Alvarado</a>,\n  <a href="https://opengameart.org/users/ansimuz?page=1">ansimuz</a>. Modifiés et utilisés sous\n  <a href="https://creativecommons.org/licenses/by/3.0/">CC-BY 3.0</a>.</p>\n  <p>Polices de <a href="https://www.google.com/fonts">Google Fonts</a>, auto-hébergées dans <code>fonts/</code>.</p>\n\n  <h1>Aide !</h1>\n  <p>Fighter’s Block conserve tout dans votre navigateur. Si quelque chose semble anormal après une mise à jour,\n  ouvrez le panneau Joueur pendant un combat et choisissez « Effacer toute la progression enregistrée » — cela réinitialise les niveaux et les paramètres, mais <strong>téléchargez d’abord votre texte</strong>, car il est aussi effacé.</p>\n  <p>Vos écrits ne sont enregistrés que sur cet appareil. Il n’y a ni compte ni rien qui quitte votre navigateur,\n  alors une copie de sauvegarde (le bouton Télécharger) reste une très bonne idée.</p>\n  <p>Merci d’avoir essayé Fighter’s Block !</p>\n  <p><a href="index.html">Retour au combat !</a></p>',
}


def render(page, lang):
    template = TEMPLATE_WHATIS if page == "whatis" else TEMPLATE_CREDITS
    other_lang, other_label = OTHER[lang]
    out = template.replace("%%LANG%%", lang)
    out = out.replace("%%TITLE%%", TITLES[(page, lang)])
    out = out.replace("%%OTHER_HREF%%", FILES[(page, other_lang)])
    out = out.replace("%%OTHER_LABEL%%", other_label)
    out = out.replace("%%BODY%%", BODIES[(page, lang)])
    return out


def parity_problems():
    problems = []
    for page in ("whatis", "credits"):
        counts = {}
        for lang in ("en", "fr"):
            body = BODIES[(page, lang)]
            counts[lang] = {tag: body.count(tag) for tag in ("<h1", "<h2", "<p>", "<strong>")}
        if counts["en"] != counts["fr"]:
            problems.append(f"{page}: EN/FR body structure drifted: {counts}")
    return problems


def main():
    problems = parity_problems()
    if problems:
        for p in problems:
            print("PARITY:", p)
        return 1
    check = "--check" in sys.argv
    bad = False
    for (page, lang), name in FILES.items():
        rendered = render(page, lang)
        path = ROOT / name
        if check:
            if path.read_text(encoding="utf-8") != rendered:
                print("DRIFT:", name, "does not match generated output (run: python3 tools/build_pages.py)")
                bad = True
        else:
            path.write_text(rendered, encoding="utf-8")
            print("wrote", name)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
