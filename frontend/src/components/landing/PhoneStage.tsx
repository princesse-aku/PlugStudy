"use client";

import { Logo } from "@/components/Logo";
import { useI18n } from "@/lib/i18n";
import { Icon } from "./Icon";

const floating =
  "absolute flex animate-float items-center gap-1.5 rounded-xl border border-line bg-card p-2 shadow-lg motion-reduce:animate-none";
const floatingWide = "md:gap-2.5 md:rounded-2xl md:p-3";

/**
 * Le téléphone de la page d'accueil publique (aperçu de l'app) avec ses cartes flottantes. Décoratif : masqué aux lecteurs
 * d'écran. Partagé avec le panneau de marque des écrans d'entrée sur ordinateur.
 * - `compact` : version étroite (cartes réduites, sans les sous-titres), pour un panneau de 400 à 500 px.
 * - `bare` : sans le fond dégradé arrondi (le fond est celui du panneau qui le contient).
 */
export function PhoneStage({ compact = false, bare = false, className = "" }: { compact?: boolean; bare?: boolean; className?: string }) {
  const { t } = useI18n();
  // Les variantes `md:` ne s'appliquent qu'à la version large (page d'accueil publique).
  const wide = (classes: string) => (compact ? "" : classes);
  const size = compact ? "h-[420px]" : "h-[390px] md:h-[445px]";
  const background = bare ? "" : "rounded-3xl bg-[radial-gradient(ellipse_at_50%_80%,var(--pale)_0%,var(--screen)_76%)]";
  const iconBox = `grid h-[25px] w-[25px] shrink-0 place-items-center rounded-lg bg-pale text-accent ${wide("md:h-9 md:w-9 md:rounded-xl")}`;
  const icon = `h-4 w-4 ${wide("md:h-5 md:w-5")}`;
  const title = `block text-[10px] ${wide("md:text-xs")}`;
  const subtitle = `hidden text-[11px] text-muted ${wide("md:block")}`;

  return (
    <div aria-hidden="true" className={`relative isolate mx-auto overflow-hidden ${size} ${background} ${className}`}>
      <div className="absolute left-1/2 top-[56%] -z-10 h-[620px] w-[620px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-line" />
      <div className="absolute left-1/2 top-[56%] -z-10 h-[500px] w-[500px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-line" />

      <div
        className={`absolute left-1/2 top-6 h-[489px] w-[268px] origin-top -translate-x-1/2 -rotate-[5deg] overflow-hidden rounded-[39px] border-8 border-ink bg-card p-[17px] pt-6 text-left shadow-2xl ${
          compact ? "scale-[.78]" : "scale-[.72] md:top-5 md:scale-[.86]"
        }`}
      >
        <div className="absolute left-1/2 top-2 h-[17px] w-[75px] -translate-x-1/2 rounded-full bg-ink" />
        <div className="mb-5 mt-1 flex justify-between text-[10px] font-extrabold">
          <span>9:41</span>
          <span>▰ ▰ ▰</span>
        </div>
        <div className="flex items-center justify-between">
          <Logo width={100} />
          <Icon name="spark" className="h-[18px] w-[18px]" />
        </div>
        <h3 className="mb-2 mt-5 font-display text-[25px] font-bold leading-[1.15] tracking-tight">
          {t("Un peu mieux,")}
          <br />
          {t("chaque jour.")}
        </h3>
        <p className="text-xs text-muted">{t("Ton parcours de révision")}</p>
        <div className="my-4 rounded-2xl bg-accent p-4 text-on-accent">
          <small className="opacity-80">{t("Microéconomie")}</small>
          <b className="my-2 block text-lg">{t("72 % maîtrisé")}</b>
          <div className="relative h-[7px] overflow-hidden rounded-full">
            <i className="absolute inset-0 bg-on-accent opacity-30" />
            <i className="relative block h-full w-[72%] rounded-full bg-on-accent" />
          </div>
        </div>
        <div className="my-2 flex items-center gap-2.5 rounded-xl border border-line p-3 text-[11px]">
          <Icon name="book" className="h-[19px] w-[19px] text-accent" />
          <div>
            <b>{t("Offre et demande")}</b>
            <small className="mt-1 block text-muted">{t("Notion à revoir · 5 min")}</small>
          </div>
        </div>
        <div className="my-2 flex items-center gap-2.5 rounded-xl border border-line p-3 text-[11px]">
          <Icon name="check" className="h-[19px] w-[19px] text-accent" />
          <div>
            <b>{t("Quiz du jour")}</b>
            <small className="mt-1 block text-muted">{t("3 questions")}</small>
          </div>
        </div>
      </div>

      <div className={`${floating} ${floatingWide} left-[1%] top-[12%] -rotate-[8deg] ${wide("md:left-[10%] md:top-[20%]")}`}>
        <div className={iconBox}>
          <Icon name="file" className={icon} />
        </div>
        <div className="text-left">
          <b className={title}>{t("Chapitre_02.pdf")}</b>
          <small className={subtitle}>{t("Importé depuis ton téléphone")}</small>
        </div>
      </div>
      <div className={`${floating} ${floatingWide} right-0 top-[29%] rotate-6 [animation-delay:-1s] ${wide("md:right-[8%] md:top-[16%]")}`}>
        <div className={iconBox}>
          <Icon name="spark" className={icon} />
        </div>
        <div className="text-left">
          <b className={title}>{t("Notions clés")}</b>
          <small className={subtitle}>{t("L’essentiel de ton cours")}</small>
        </div>
      </div>
      <div className={`${floating} ${floatingWide} bottom-[19%] left-0 rotate-[5deg] [animation-delay:-2s] ${wide("md:bottom-[15%] md:left-[15%]")}`}>
        <div className={iconBox}>
          <Icon name="calendar" className={icon} />
        </div>
        <div className="text-left">
          <b className={title}>{t("Mon planning")}</b>
          <small className={subtitle}>● ● ○ ○</small>
        </div>
      </div>
      <div className={`${floating} ${floatingWide} bottom-[8%] right-0 -rotate-[7deg] [animation-delay:-3s] ${wide("md:bottom-[17%] md:right-[10%]")}`}>
        <div className={iconBox}>
          <Icon name="chart" className={icon} />
        </div>
        <div className="text-left">
          <b className={`block text-base text-accent ${wide("md:text-xl")}`}>{t("8/10")}</b>
          <small className={subtitle}>{t("Quiz terminé")}</small>
        </div>
      </div>
    </div>
  );
}
