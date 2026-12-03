/** Apparence choisie par l'étudiant : « auto » suit le téléphone, « light » et « dark » forcent un thème. */
export type Theme = "auto" | "light" | "dark";

export const THEME_KEY = "plugstudy:theme";
export const THEMES: readonly Theme[] = ["auto", "light", "dark"];
/** Le thème d'un visiteur qui n'a encore rien choisi : le clair, quel que soit le réglage de son téléphone. */
export const DEFAULT_THEME: Theme = "light";

export function isTheme(value: unknown): value is Theme {
  return value === "auto" || value === "light" || value === "dark";
}

/** Le choix gardé sur cet appareil : « clair » par défaut (rien de gardé, valeur inconnue ou stockage bloqué). */
export function readTheme(): Theme {
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    return isTheme(stored) ? stored : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

/** Applique le thème à la page : `data-theme` sur <html> pour le clair ou le sombre, rien pour « auto » (le téléphone décide). */
export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  if (theme === "auto") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", theme);
}

/** Garde le choix sur cet appareil (« auto » aussi : sans lui, le clair par défaut reprendrait) et l'applique tout de suite. */
export function saveTheme(theme: Theme): void {
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Stockage bloqué (navigation privée) : le choix vaut pour cette visite seulement.
  }
  applyTheme(theme);
}

/**
 * Script lu avant l'affichage (dans <head>) : remet le thème choisi sans éclair de la mauvaise couleur. Sans choix gardé,
 * c'est le clair. Doit rester identique à `readTheme` + `applyTheme`.
 */
export const THEME_BOOT_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");var r=document.documentElement;if(t==="dark")r.setAttribute("data-theme","dark");else if(t==="auto")r.removeAttribute("data-theme");else r.setAttribute("data-theme","light")}catch(e){document.documentElement.setAttribute("data-theme","light")}`;
