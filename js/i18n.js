/**
 * i18n.js — language selection (EN/FR) and string helpers.
 *
 * The active language is module state here, initialised from the
 * persisted settings.lang (or the browser language). app.js owns the
 * toggle UI: setLang() there calls setLangCode() and persists.
 * Everything else reads the language through isFr() / L(en, fr).
 */
import { state } from "./state.js";
import { BEHAVIOR_NOTES, BEHAVIOR_NOTES_FR, BEHAVIOR_NOTES_TYPE, BEHAVIOR_NOTES_TYPE_FR, TRACKS } from "./data.js";

const savedLang = state.settings.lang;
const browserLang = (((navigator.languages && navigator.languages[0]) || navigator.language || "en") + "").toLowerCase();
let lang = savedLang === "fr" || savedLang === "en" ? savedLang : (browserLang.startsWith("fr") ? "fr" : "en");

export const isFr = () => lang === "fr";
export const L = (en, fr) => (isFr() ? fr : en);
export function getLang() { return lang; }
export function setLangCode(l) { lang = l; }

export function descOf(x) { return x ? (isFr() && x.descFr ? x.descFr : x.desc) : ""; }
export function nameOf(x) { return x ? (isFr() && x.nameFr ? x.nameFr : x.name) : ""; }
export function behaviorNote(b, mode) {
  if (mode === "type") return (isFr() ? BEHAVIOR_NOTES_TYPE_FR[b] : BEHAVIOR_NOTES_TYPE[b]) || "";
  return (isFr() ? BEHAVIOR_NOTES_FR[b] : BEHAVIOR_NOTES[b]) || "";
}
export function trackLabel(track) {
  const t = TRACKS.find((x) => x.id === track);
  return t ? (isFr() ? (t.labelFr || t.label) : t.label) : track;
}
