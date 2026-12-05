"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n, type Lang } from "@/lib/i18n";
import { Icon } from "./Icon";

/** Langues proposées : le nom est écrit dans sa propre langue (on ne le traduit pas). */
const LANGUAGES: { code: Lang; name: string }[] = [
  { code: "en", name: "English" },
  { code: "fr", name: "Français" },
];

/**
 * Choix de la langue de la page d'accueil : icône de traduction et code de la langue (FR / EN), qui ouvre un petit menu.
 * Le choix est gardé sur l'appareil (le même que celui de l'onboarding) et s'applique tout de suite.
 */
export function LanguageMenu({ side = false }: { side?: boolean }) {
  const { lang, setLang, t } = useI18n();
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
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-label={t("Choisir la langue")}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 text-[15px] font-semibold text-ink hover:bg-pale md:px-3 md:text-base"
      >
        <Icon name="translate" className="h-5 w-5" />
        {lang.toUpperCase()}
      </button>

      {open && (
        <div
          role="menu"
          aria-label={t("Choisir la langue")}
          className={`absolute z-50 w-48 overflow-hidden rounded-xl border border-line bg-card p-1.5 text-ink shadow-lg ${
            side ? "bottom-full left-0 mb-2" : "right-0 top-full mt-2"
          }`}
        >
          {LANGUAGES.map((item) => (
            <button
              key={item.code}
              type="button"
              role="menuitemradio"
              aria-checked={lang === item.code}
              onClick={() => {
                setLang(item.code);
                setOpen(false);
                trigger.current?.focus();
              }}
              className={`flex min-h-[44px] w-full items-center justify-between rounded-lg px-3 text-left text-[15px] hover:bg-pale ${
                lang === item.code ? "font-bold" : "font-normal"
              }`}
            >
              {item.name}
              <span className="text-xs font-medium text-muted">{item.code.toUpperCase()}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
