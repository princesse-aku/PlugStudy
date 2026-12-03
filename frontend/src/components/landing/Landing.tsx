"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { destinationFor, useAuth } from "@/lib/auth-context";
import { useI18n } from "@/lib/i18n";
import { Icon } from "./Icon";
import { LandingDemo } from "./LandingDemo";
import { LandingFooter } from "./LandingFooter";
import { LanguageMenu } from "./LanguageMenu";
import { MobileNav } from "./MobileNav";
import { NotionsPreview } from "./NotionsPreview";
import { PhoneStage } from "./PhoneStage";

const button =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-5 py-3 text-[13px] font-bold transition hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0";
const primary = `${button} bg-accent text-on-accent hover:bg-accent-hover`;
const secondary = `${button} border border-line bg-card text-ink hover:bg-pale`;

// Liens de la barre de navigation : la clé est le texte français, traduit à l'affichage.
const NAV = [
  { href: "#fonctionnement", label: "Comment ça marche" },
  { href: "#demo", label: "Découvrir" },
  { href: "#tarifs", label: "Tarifs" },
] as const;
const navLink =
  "inline-flex min-h-[44px] items-center whitespace-nowrap rounded-full px-4 text-[15px] font-medium text-muted transition hover:bg-pale hover:text-ink motion-reduce:transition-none";
const headerCta =
  "min-h-[44px] items-center justify-center whitespace-nowrap rounded-full bg-accent px-4 text-sm font-semibold text-on-accent transition hover:bg-accent-hover motion-reduce:transition-none md:px-5 md:text-[15px]";

const eyebrow = "inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-accent";
const h2 = "mb-4 mt-3 font-display text-[27px] font-bold leading-tight tracking-tight md:text-[40px]";

function Dot() {
  return <i className="h-2 w-2 rounded-full bg-accent ring-4 ring-pale" aria-hidden="true" />;
}

/**
 * Page d'accueil publique (avant la connexion) : présente PlugStudy et mène à l'inscription ou à la connexion.
 * Un étudiant déjà connecté n'y reste pas : il est renvoyé là où il en était.
 */
export function Landing() {
  const router = useRouter();
  const { t } = useI18n();
  const { ready, user, profile } = useAuth();

  useEffect(() => {
    if (ready && user) router.replace(destinationFor(user, profile));
  }, [ready, user, profile, router]);

  return (
    <div id="top" className="min-h-dvh bg-screen text-ink">
      <header className="sticky top-0 z-50 border-b border-line bg-screen font-sauce">
        <div className="mx-auto flex h-16 max-w-[1160px] items-center justify-between gap-3 px-[22px] md:h-20 md:px-12 lg:grid lg:grid-cols-[auto_1fr_auto]">
          <Link href="/bienvenue" aria-label={t("PlugStudy")} className="justify-self-start">
            <span className="block w-[112px] sm:w-[144px]">
              <Logo width="100%" />
            </span>
          </Link>
          <nav aria-label={t("Sections de la page")} className="hidden items-center gap-0 lg:ml-2 lg:flex xl:ml-20 xl:gap-1">
            {NAV.map((item) => (
              <a key={item.href} href={item.href} className={navLink}>
                {t(item.label)}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-1 justify-self-end md:gap-2 xl:gap-3">
            <LanguageMenu />
            <ThemeToggle />
            <Link href="/inscription" className={`${headerCta} hidden sm:inline-flex`}>
              {t("Commencer gratuitement")}
            </Link>
            <MobileNav items={NAV} />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1160px] px-[22px] md:px-12">

        <main>
          <section className="pt-12 text-center md:pt-[76px]">
            <div className={eyebrow}>
              <Dot />
              {t("Ton apprentissage, autrement")}
            </div>
            <h1 className="mx-auto mb-5 mt-5 max-w-[780px] font-display text-[clamp(32px,7.7vw,44px)] font-bold leading-[1.13] tracking-tight md:text-[clamp(40px,4.3vw,58px)]">
              {t("Tes cours sont longs.")}
              <br />
              <span className="text-accent">{t("Commence par l’essentiel.")}</span>
            </h1>
            <p className="mx-auto mb-6 max-w-[470px] text-sm leading-7 text-muted md:text-[15px]">
              {t("De tes documents éparpillés à un parcours de révision qui te ressemble.")}
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link href="/inscription" className={primary}>
                {t("Commencer gratuitement")}
                <Icon name="arrow" className="h-[18px] w-[18px]" />
              </Link>
              <a href="#demo" className={secondary}>
                <span aria-hidden="true">▷</span>
                {t("Explorer la démo")}
              </a>
            </div>
            <p className="mt-4 text-xs text-muted">{t("1 mois gratuit · Pour lycéens et étudiants")}</p>

            <PhoneStage className="mt-8 md:mt-11" />
          </section>

          <section aria-labelledby="calme" className="grid grid-cols-1 items-center gap-7 border-b border-line py-16 md:py-[88px] lg:grid-cols-[1.14fr_1fr] lg:gap-[76px]">
            <div className="mx-auto w-full max-w-[560px] lg:max-w-none">
              <NotionsPreview />
            </div>
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-accent">{t("01 / L’esprit libre")}</span>
              <h2 id="calme" className={h2}>
                {t("Moins de stress.")}
                <br />
                {t("Plus de")} <em className="not-italic text-accent">{t("confiance.")}</em>
              </h2>
              <p className="max-w-[440px] text-[15px] leading-7 text-muted">
                {t("Tu n’as pas besoin de tout relire. Tu as besoin de savoir quoi travailler.")}
              </p>
            </div>
          </section>

          <section id="fonctionnement" aria-labelledby="fonctionnement-titre" className="scroll-mt-24 py-16 text-center md:py-[88px]">
            <span className={eyebrow}>{t("Du désordre à la clarté")}</span>
            <h2 id="fonctionnement-titre" className={h2}>
              {t("Du premier cours au jour J.")}
            </h2>
            <ol className="mt-8 grid list-none gap-8 p-0 md:mt-11 md:grid-cols-3 md:gap-12">
              {[
                { icon: "upload", title: t("Importe tes cours"), text: t("WhatsApp, PDF, documents.") },
                { icon: "spark", title: t("Comprends l’essentiel"), text: t("Les notions clés, expliquées.") },
                { icon: "chart", title: t("Progresse à ton rythme"), text: t("Quiz, scores et planning.") },
              ].map((step) => (
                <li key={step.icon} className="relative">
                  <div className="mx-auto mb-[18px] grid h-[58px] w-[58px] place-items-center rounded-[18px] bg-pale text-accent">
                    <Icon name={step.icon as "upload" | "spark" | "chart"} className="h-[27px] w-[27px]" />
                  </div>
                  <h3 className="mb-2 font-display text-lg font-bold tracking-tight">{step.title}</h3>
                  <p className="m-0 text-[13px] leading-relaxed text-muted">{step.text}</p>
                </li>
              ))}
            </ol>
          </section>

          <section id="demo" aria-label={t("Démo")} className="scroll-mt-24">
            <LandingDemo />
          </section>

          <section aria-labelledby="methode" className="grid items-center gap-7 py-16 md:py-[88px] lg:grid-cols-2 lg:gap-[76px]">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-accent">{t("02 / Une méthode qui te suit")}</span>
              <h2 id="methode" className={h2}>
                {t("Ne laisse plus tes cours")}
                <br />
                {t("prendre du retard.")}
              </h2>
              <p className="max-w-[440px] text-[15px] leading-7 text-muted">{t("Repère ce que tu maîtrises et ce qu’il te reste à comprendre.")}</p>
            </div>
            <div className="rounded-2xl border border-line bg-page p-[22px] md:p-[26px]">
              <div className="flex justify-between font-extrabold">
                <span>{t("Mon parcours")}</span>
                <small className="font-medium text-muted">{t("Exemple")}</small>
              </div>
              {[
                { name: t("Offre et demande"), state: t("Maîtrisé"), width: "100%" },
                { name: t("Élasticité-prix"), state: t("À revoir"), width: "55%" },
                { name: t("Équilibre du marché"), state: t("À découvrir"), width: "15%" },
              ].map((line) => (
                <div key={line.name} className="my-6 grid grid-cols-[1fr_auto] gap-3 text-sm">
                  <span>{line.name}</span>
                  <b className="text-xs text-pale2">{line.state}</b>
                  <i className="col-span-2 block h-[7px] overflow-hidden rounded-full bg-line">
                    <i className="block h-full rounded-full bg-accent" style={{ width: line.width }} />
                  </i>
                </div>
              ))}
            </div>
          </section>

          <section id="tarifs" aria-labelledby="tarifs-titre" className="scroll-mt-24 py-16 text-center md:py-[88px]">
            <span className={eyebrow}>{t("Accessible aux étudiants")}</span>
            <h2 id="tarifs-titre" className={h2}>
              {t("Commence sans pression.")}
            </h2>
            <p className="mx-auto max-w-[470px] text-[15px] leading-7 text-muted">{t("Un mois gratuit pour découvrir PlugStudy.")}</p>
            <div className="mt-8 grid gap-4 text-left md:grid-cols-3 md:gap-5">
              {[
                { name: t("Découverte"), amount: t("{n} F", { n: 0 }), per: t("/ 1 mois"), cta: t("Essayer gratuitement"), main: false },
                { name: t("Formule 500"), amount: t("{n} F", { n: 500 }), per: t("/ mois"), cta: t("Commencer"), main: true },
                { name: t("Formule 1000"), amount: t("{n} F", { n: "1 000" }), per: t("/ mois"), cta: t("Commencer"), main: false },
              ].map((plan) => (
                <article key={plan.name} className={`rounded-2xl border p-[25px] ${plan.main ? "border-accent bg-page" : "border-line bg-card"}`}>
                  <h3 className="text-base font-bold">{plan.name}</h3>
                  <p className="my-3 whitespace-nowrap font-display text-[28px] font-bold tracking-tight md:text-[30px] lg:text-[34px]">
                    {plan.amount} <small className="text-sm font-medium tracking-normal text-muted">{plan.per}</small>
                  </p>
                  <Link href="/inscription" className={`${plan.main ? primary : secondary} w-full`}>
                    {plan.cta}
                  </Link>
                </article>
              ))}
            </div>
          </section>
        </main>
      </div>

      <LandingFooter items={NAV} />
    </div>
  );
}
