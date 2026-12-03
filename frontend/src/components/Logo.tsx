"use client";

import Image from "next/image";
import { useI18n } from "@/lib/i18n";

/**
 * Logo horizontal PlugStudy (fond transparent). Deux versions : texte noir sur fond clair, texte blanc sur fond sombre ;
 * le CSS (globals.css) n'en laisse qu'une visible selon le thème.
 */
export function Logo({ width, className = "" }: { width: number | string; className?: string }) {
  const { t } = useI18n();
  return (
    <>
      <Image
        src="/logo.png"
        alt={t("PlugStudy")}
        width={1430}
        height={380}
        priority
        className={`logo-light h-auto ${className}`}
        style={{ width }}
      />
      <Image
        src="/logo-dark.png"
        alt={t("PlugStudy")}
        width={1430}
        height={380}
        priority
        className={`logo-dark h-auto ${className}`}
        style={{ width }}
      />
    </>
  );
}
