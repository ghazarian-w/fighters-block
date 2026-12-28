/**
 * critic.js — Lord Vlad's quip pools and line picker.
 * The bubble itself (show/hide + timers) stays in app.js, which
 * owns the fight UI; this module only picks what he says.
 */
import { countWords } from "./text.js";
import { L } from "./i18n.js";

const CRITIC_GENERIC = {
  en: ["A bold choice of word. Questionable, but bold.", "I have read worse. Recently. With effort.", "The monster is winning on style points.", "Keep going. Or don't. I'm not paid by the line.", "Hmm. The blank parts are the strongest so far.", "Somewhere, a dictionary just sighed.", "Is that a sentence, or a rumour of one?", "Your fingering of the keyboard is... audible."],
  fr: ["Un choix de mot audacieux. Discutable, mais audacieux.", "J'ai lu pire. Récemment. Avec effort.", "Le monstre gagne aux points de style.", "Continuez. Ou pas. Je ne suis pas payé à la ligne.", "Les passages vides sont les plus forts pour l'instant.", "Quelque part, un dictionnaire vient de soupirer.", "C'est une phrase, ou la rumeur d'une phrase ?", "Votre frappe... s'entend."],
};
const CRITIC_BLANK = { en: ["A blank page. Courageous.", "Nothing yet. The tension is unbearable."], fr: ["Une page blanche. Courageux.", "Rien encore. La tension est insupportable."] };
const CRITIC_LONG = { en: ["One sentence, no survivors.", "That line has its own weather system."], fr: ["Une phrase, aucun survivant.", "Cette ligne a son propre système météo."] };
const CRITIC_SHORT = { en: ["Terse. A haiku would blush.", "Short lines. Are you afraid of commitment?"], fr: ["Sobre. Un haïku rougirait.", "Des lignes courtes. Vous craignez l'engagement ?"] };
const CRITIC_NEAR = { en: ["Almost there. Do try to land it.", "The ending is in sight. Ruin it beautifully."], fr: ["Presque. Essayez de bien atterrir.", "La fin est en vue. Gâchez-la magnifiquement."] };
export function criticPick(s, currentText) {
  const pickFrom = (p) => p[((s.criticIdx = (s.criticIdx || 0) + 1) % p.length)];
  const lines = currentText.split("\n");
  const lastLine = (lines[lines.length - 1] || "").trim();
  if ((s.progress || 0) >= (s.goal || 1) * 0.8) return pickFrom(L(CRITIC_NEAR.en, CRITIC_NEAR.fr));
  if (countWords(lastLine) > 24) return pickFrom(L(CRITIC_LONG.en, CRITIC_LONG.fr));
  if ((s.progress || 0) === 0) return pickFrom(L(CRITIC_BLANK.en, CRITIC_BLANK.fr));
  if (countWords(lastLine) > 0 && countWords(lastLine) <= 3 && (s.progress || 0) > 3) return pickFrom(L(CRITIC_SHORT.en, CRITIC_SHORT.fr));
  return pickFrom(L(CRITIC_GENERIC.en, CRITIC_GENERIC.fr));
}
