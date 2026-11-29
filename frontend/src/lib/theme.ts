/** Apparence choisie par l'étudiant : « auto » suit le téléphone, « light » et « dark » forcent un thème. */
export type Theme = "auto" | "light" | "dark";

export const THEME_KEY = "plugstudy:theme";
export const THEMES: readonly Theme[] = ["auto", "light", "dark"];

export function isTheme(value: unknown): value is Theme {
  return value === "auto" || value === "light" || value === "dark";
}

/** Le choix gardé sur cet appareil (« auto » par défaut, ou si le stockage est bloqué). */
export function readTheme(): Theme {
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    return isTheme(stored) ? stored : "auto";
  } catch {
    return "auto";
  }
}

/** Applique le thème à la page : `data-theme` sur <html> pour le clair ou le sombre forcés, rien pour « auto ». */
export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  if (theme === "auto") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", theme);
}

/** Garde le choix sur cet appareil et l'applique tout de suite. */
export function saveTheme(theme: Theme): void {
  try {
    if (theme === "auto") window.localStorage.removeItem(THEME_KEY);
    else window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Stockage bloqué (navigation privée) : le choix vaut pour cette visite seulement.
  }
  applyTheme(theme);
}

/**
 * Script lu avant l'affichage (dans <head>) : remet le thème choisi sans éclair de la mauvaise couleur.
 * Doit rester identique à `readTheme` + `applyTheme`.
 */
export const THEME_BOOT_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;
