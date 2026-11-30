"use client";

import { useEffect, useState } from "react";
import { MoonIcon, SunIcon } from "@/components/Icons";
import { applyTheme, readTheme, saveTheme } from "@/lib/theme";

/** Le thème réellement affiché : le choix gardé, ou celui de l'appareil quand le choix est « automatique ». */
function shown(): "light" | "dark" {
  const chosen = readTheme();
  if (chosen !== "auto") return chosen;
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/**
 * Bouton soleil / lune en haut des écrans d'administration : bascule entre le thème clair et le thème sombre. Le choix est
 * gardé sur l'appareil (le même que le réglage « Apparence » du profil étudiant) et appliqué tout de suite.
 */
export function ThemeToggle() {
  const [theme, setTheme] = useState<"light" | "dark">("light");

  // Le thème n'est connu qu'après l'affichage : le serveur ne sait pas ce que l'appareil préfère.
  useEffect(() => {
    const current = shown();
    setTheme(current);
    applyTheme(readTheme());
  }, []);

  const dark = theme === "dark";
  return (
    <button
      type="button"
      onClick={() => {
        const next = dark ? "light" : "dark";
        saveTheme(next);
        setTheme(next);
      }}
      aria-label={dark ? "Passer au thème clair" : "Passer au thème sombre"}
      title={dark ? "Thème clair" : "Thème sombre"}
      className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-card text-ink hover:bg-pale"
    >
      {dark ? <SunIcon size={20} /> : <MoonIcon size={20} />}
    </button>
  );
}
