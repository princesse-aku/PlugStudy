"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { useI18n } from "@/lib/i18n";
import { Icon } from "./Icon";

type View = "notions" | "quiz" | "planning";
type Pick = "A" | "B" | "C";

const VIEWS: View[] = ["notions", "quiz", "planning"];
const CORRECT: Pick = "B";

const lesson = "my-2 flex items-center gap-3 rounded-xl border border-line bg-card p-3 text-sm";

/** Démo interactive de la page d'accueil : notions, quiz, planning, sur un cours d'exemple (rien n'est enregistré). */
export function LandingDemo() {
  const { t } = useI18n();
  const [view, setView] = useState<View>("notions");
  const [picked, setPicked] = useState<Pick | null>(null);
  const tabs = useRef<Record<View, HTMLButtonElement | null>>({ notions: null, quiz: null, planning: null });

  const select = (next: View) => {
    setView(next);
    setPicked(null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = VIEWS[(VIEWS.indexOf(view) + step + VIEWS.length) % VIEWS.length];
    select(next);
    tabs.current[next]?.focus();
  };

  const tab = (id: View, icon: "book" | "check" | "calendar", label: string) => (
    <button
      key={id}
      ref={(node) => {
        tabs.current[id] = node;
      }}
      type="button"
      role="tab"
      id={`demo-tab-${id}`}
      aria-selected={view === id}
      aria-controls="demo-panel"
      tabIndex={view === id ? 0 : -1}
      onClick={() => select(id)}
      onKeyDown={onKeyDown}
      className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-bold transition ${
        view === id ? "bg-card text-accent shadow-sm" : "text-muted hover:text-ink"
      }`}
    >
      <Icon name={icon} className="h-5 w-5" />
      {label}
    </button>
  );

  const answer = (choice: Pick, label: string) => {
    const state = picked === null ? "" : picked !== choice ? "" : choice === CORRECT ? "border-accent bg-pale" : "border-danger bg-danger-bg";
    return (
      <button
        key={choice}
        type="button"
        aria-pressed={picked === choice}
        onClick={() => setPicked(choice)}
        className={`my-2 block min-h-[44px] w-full rounded-lg border border-line bg-card p-3 text-left text-sm ${state}`}
      >
        {label}
      </button>
    );
  };

  return (
    <div className="grid items-center gap-6 rounded-3xl bg-page p-6 md:p-10 lg:grid-cols-[1fr_1.1fr] lg:gap-14 lg:p-12">
      <div>
        <span className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-accent">
          <i className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
          {t("À toi de tester")}
        </span>
        <h2 className="mt-3 font-display text-[27px] font-bold leading-tight tracking-tight md:text-4xl">
          {t("Ce sont tes cours.")}
          <br />
          {t("Pas ceux d’un autre.")}
        </h2>
        <p className="mt-4 text-[15px] leading-7 text-muted">
          {t("Découvre comment PlugStudy t’aide à comprendre ce que ton professeur t’a enseigné.")}
        </p>
        <div role="tablist" aria-label={t("Aperçu de PlugStudy")} aria-orientation="vertical" className="mt-7 flex flex-col gap-2">
          {tab("notions", "book", t("Notions importantes"))}
          {tab("quiz", "check", t("Quiz interactif"))}
          {tab("planning", "calendar", t("Planning de révision"))}
        </div>
      </div>

      <div
        id="demo-panel"
        role="tabpanel"
        aria-labelledby={`demo-tab-${view}`}
        className="min-h-[310px] rounded-2xl border border-line bg-card p-5 shadow-sm md:p-6"
      >
        <div className="flex items-center justify-between border-b border-line pb-4 text-xs text-muted">
          <span>{t("Microéconomie · Exemple de cours")}</span>
          <span>{t("Démo")}</span>
        </div>

        {view === "notions" && (
          <>
            <h3 className="mb-3 mt-6 font-display text-xl font-bold tracking-tight">{t("Élasticité-prix de la demande")}</h3>
            <span className="inline-block rounded-full bg-pale px-2.5 py-1 text-[11px] font-extrabold text-pale2">
              {t("Indispensable")}
            </span>
            <p className="mt-3 text-sm leading-6">{t("Elle mesure la réaction de la demande lorsqu’un prix change.")}</p>
            <div className={lesson}>
              <Icon name="book" className="h-5 w-5 text-accent" />
              <div>
                <b>{t("Exemple")}</b>
                <small className="mt-1 block text-muted">
                  {t("Si le prix augmente de 10 % et que la demande baisse de 20 %, l’élasticité est de −2.")}
                </small>
              </div>
            </div>
            <button
              type="button"
              onClick={() => select("quiz")}
              className="mt-2 inline-flex min-h-[44px] items-center rounded-full bg-accent px-5 text-[13px] font-bold text-on-accent hover:bg-accent-hover"
            >
              {t("Tester mes connaissances")}
              <span aria-hidden="true" className="ml-2">
                →
              </span>
            </button>
          </>
        )}

        {view === "quiz" && (
          <>
            <h3 className="mb-3 mt-6 font-display text-xl font-bold tracking-tight">{t("À toi de jouer.")}</h3>
            <p className="text-sm leading-6">
              {t("Si le prix augmente de 10 % et que la demande baisse de 20 %, quelle est l’élasticité ?")}
            </p>
            {answer("A", t("A. −0,5"))}
            {answer("B", t("B. −2"))}
            {answer("C", t("C. +2"))}
            <p role="status" className="mt-2 text-sm font-semibold">
              {picked === CORRECT && t("Bien joué ! −20 ÷ 10 = −2.")}
              {picked !== null && picked !== CORRECT && t("Pas tout à fait. Divise la variation de la demande par celle du prix.")}
            </p>
          </>
        )}

        {view === "planning" && (
          <>
            <h3 className="mb-3 mt-6 font-display text-xl font-bold tracking-tight">{t("Ta semaine de révision")}</h3>
            <span className="inline-block rounded-full bg-neutral px-2.5 py-1 text-[11px] font-extrabold text-neutral-ink">
              {t("Exemple de planning")}
            </span>
            <div className={lesson}>
              <Icon name="check" className="h-5 w-5 text-accent" />
              <div>
                <b>{t("Lundi · Offre et demande")}</b>
                <small className="mt-1 block text-muted">{t("Notions clés")}</small>
              </div>
            </div>
            <div className={lesson}>
              <Icon name="calendar" className="h-5 w-5 text-accent" />
              <div>
                <b>{t("Mercredi · Élasticité")}</b>
                <small className="mt-1 block text-muted">{t("Quiz et correction")}</small>
              </div>
            </div>
            <div className={lesson}>
              <Icon name="calendar" className="h-5 w-5 text-accent" />
              <div>
                <b>{t("Vendredi · Révision globale")}</b>
                <small className="mt-1 block text-muted">{t("Consolider les acquis")}</small>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
