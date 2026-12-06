"use client";

import { Logo } from "@/components/Logo";
import { PhoneStage } from "@/components/landing/PhoneStage";
import { useI18n } from "@/lib/i18n";

/**
 * Panneau de marque (moitié gauche de la carte des écrans d'entrée sur ordinateur) (connexion, inscription, onboarding…) : le logo, la promesse de
 * PlugStudy et le téléphone de la page d'accueil. Purement décoratif (le formulaire est à côté), donc masqué
 * aux lecteurs d'écran ; il reprend les textes de la page d'accueil publique.
 */
export function BrandPanel() {
  const { t } = useI18n();
  return (
    <aside aria-hidden="true" className="flex h-full flex-col justify-center gap-8 overflow-hidden bg-pale px-12 py-12">
      <Logo width={190} />
      <div className="flex max-w-[520px] flex-col gap-3">
        <p className="m-0 font-display text-[34px] font-bold leading-[1.12] tracking-tight xl:text-[38px]">
          {t("Beaucoup de cours à apprendre ?")}
          <br />
          <span className="text-accent">{t("Commence par les notions essentielles.")}</span>
        </p>
        <p className="m-0 text-base leading-7 text-muted">{t("PlugStudy lit tes cours et te dit quoi réviser en premier.")}</p>
      </div>
      <PhoneStage compact bare className="w-full max-w-[480px]" />
    </aside>
  );
}
