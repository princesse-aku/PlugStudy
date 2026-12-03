"use client";

import type { ReactNode } from "react";
import { BrandPanel } from "@/components/BrandPanel";
import { Sidebar, type NavItem } from "@/components/Sidebar";
import { DESKTOP_QUERY, useMediaQuery, WIDE_QUERY } from "@/lib/use-media";

export type { NavItem } from "@/components/Sidebar";

/**
 * Cadre d'un écran, sur téléphone comme sur ordinateur.
 * - Téléphone : l'écran occupe toute la largeur (colonne de 430 px au plus).
 * - Tablette et ordinateur (à partir de 768 px) : une carte centrée de 480 px sur le fond de page (écrans d'entrée) ;
 *   avec `nav` (écrans de l'application : détail du cours, quiz, réglages…), la barre latérale de l'app à gauche et
 *   l'écran sur une colonne de 800 px au plus, comme les pages principales.
 * Écrans d'entrée (`entry` : connexion, inscription, onboarding…) : sur ordinateur (à partir de 1024 px), une grande carte arrondie
 * posée sur le fond de page, la marque à gauche (`BrandPanel`) et le formulaire à droite ; sur tablette et téléphone, comme ci-dessus.
 * « white » = fond blanc (animation, connexion) ; « page » = fond vert très clair.
 * `app` = écran à hauteur fixe (zone qui défile + barre du bas) sur téléphone ; sur tablette et ordinateur la page défile normalement.
 */
export function Screen({
  tone = "page",
  className = "",
  app = false,
  nav,
  entry = false,
  children,
}: {
  tone?: "white" | "page";
  className?: string;
  app?: boolean;
  /** Rubrique de la barre latérale à mettre en avant (tablette et ordinateur) ; sans elle, l'écran reste une carte centrée. */
  nav?: NavItem;
  /** Écran d'entrée (connexion, inscription, onboarding…) : deux panneaux sur ordinateur. */
  entry?: boolean;
  children?: ReactNode;
}) {
  const wide = useMediaQuery(WIDE_QUERY);
  const desktop = useMediaQuery(DESKTOP_QUERY);

  if (nav && wide) {
    return (
      <div className="flex min-h-dvh bg-page">
        <Sidebar active={nav} expanded={desktop} />
        <main className="min-w-0 flex-1">
          <div className={`mx-auto flex min-h-dvh w-full max-w-[800px] flex-col pb-12 pt-6 ${className}`}>{children}</div>
        </main>
      </div>
    );
  }

  const background = tone === "white" ? "bg-screen" : "bg-page";

  if (entry && desktop) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-page p-8">
        <div className="grid min-h-[640px] w-full max-w-[1080px] grid-cols-2 overflow-hidden rounded-[28px] border border-line bg-card shadow-xl">
          <BrandPanel />
          <main className="flex items-center justify-center px-10 py-10">
            <div className={`flex w-full max-w-[400px] flex-col ${className}`}>{children}</div>
          </main>
        </div>
      </div>
    );
  }

  const height = app
    ? "relative h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-hidden md:h-[min(844px,calc(100dvh-4rem))]"
    : "min-h-dvh";
  return (
    <main className={`min-h-dvh w-full ${background} md:flex md:items-center md:justify-center md:bg-page md:p-8`}>
      <div
        className={`mx-auto flex ${height} w-full max-w-[430px] flex-col ${background} md:min-h-[640px] md:max-w-[480px] md:overflow-hidden md:rounded-3xl md:border md:border-line md:bg-card md:shadow-sm ${className}`}
      >
        {children}
      </div>
    </main>
  );
}
