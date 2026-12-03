"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { Icon } from "./Icon";

/**
 * Menu de la barre de navigation sur téléphone : un bouton « hamburger » (≡) qui ouvre un panneau sous la barre avec les
 * sections de la page et l'inscription. Caché dès 1024 px, où les liens sont dans la barre elle-même.
 * Le panneau se place contre la barre (`sticky`, donc positionnée) ; il se ferme au clic sur un lien, en dehors, ou avec Échap.
 */
export function MobileNav({ items }: { items: readonly { href: string; label: string }[] }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={root} className="lg:hidden">
      <button
        ref={trigger}
        type="button"
        aria-label={open ? t("Fermer le menu") : t("Ouvrir le menu")}
        aria-expanded={open}
        aria-controls="menu-mobile"
        onClick={() => setOpen((value) => !value)}
        className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-card text-ink hover:bg-pale"
      >
        <Icon name={open ? "close" : "menu"} className="h-6 w-6" />
      </button>

      {open && (
        <div id="menu-mobile" className="absolute inset-x-0 top-full border-b border-line bg-screen px-[22px] pb-5 pt-2 shadow-lg">
          <nav aria-label={t("Sections de la page")} className="flex flex-col">
            {items.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="flex min-h-[44px] items-center border-b border-line text-[15px] font-medium text-ink hover:text-accent"
              >
                {t(item.label)}
              </a>
            ))}
          </nav>
          <Link
            href="/inscription"
            className="mt-4 flex min-h-[44px] w-full items-center justify-center rounded-full bg-accent text-[15px] font-semibold text-on-accent hover:bg-accent-hover"
          >
            {t("Commencer gratuitement")}
          </Link>
        </div>
      )}
    </div>
  );
}
