"use client";

import { useSyncExternalStore } from "react";

/**
 * Vrai quand la requête CSS (par exemple `(min-width: 768px)`) correspond à l'écran, et se met à jour quand l'écran change.
 * Sans `matchMedia` (serveur, tests) : faux, donc la mise en page téléphone.
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      if (typeof window === "undefined" || !window.matchMedia) return () => {};
      const list = window.matchMedia(query);
      list.addEventListener("change", notify);
      return () => list.removeEventListener("change", notify);
    },
    () => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia(query).matches : false),
    () => false
  );
}

/** Tablette et ordinateur : à partir de 768 px, l'application passe de la barre du bas à la barre latérale. */
export const WIDE_QUERY = "(min-width: 768px)";
/** Ordinateur : à partir de 1024 px, la barre latérale affiche aussi les noms des rubriques. */
export const DESKTOP_QUERY = "(min-width: 1024px)";
