"use client";

import { useEffect, useState } from "react";
import { Segmented } from "@/components/Field";
import { useI18n } from "@/lib/i18n";
import { readTheme, saveTheme, type Theme } from "@/lib/theme";

/** Réglage d'apparence du profil : Clair (par défaut), Sombre ou Automatique (comme le téléphone). S'applique tout de suite, sur cet appareil. */
export function ThemeChoice() {
  const { t } = useI18n();
  const [theme, setTheme] = useState<Theme>("light");

  // Le choix gardé n'est lu qu'après l'affichage : le serveur ne le connaît pas.
  useEffect(() => setTheme(readTheme()), []);

  const hint = t("Automatique suit le réglage de ton téléphone.");
  return (
    <div className="flex flex-col gap-1.5 px-5 pt-5 md:max-w-[520px] md:px-8">
      <Segmented<Theme>
        label={t("Apparence")}
        value={theme}
        options={[
          { value: "auto", label: t("Automatique") },
          { value: "light", label: t("Clair") },
          { value: "dark", label: t("Sombre") },
        ]}
        onChange={(next) => {
          setTheme(next);
          saveTheme(next);
        }}
      />
      <p className="text-[13px] leading-snug text-muted">{hint}</p>
    </div>
  );
}
