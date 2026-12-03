"use client";

import { ImportanceBadge } from "@/components/Revision";
import { useI18n } from "@/lib/i18n";
import type { Importance } from "@/lib/revision";
import { Icon } from "./Icon";

/** Notions d'exemple : même cours que la démo (microéconomie), classées de la plus à la moins importante. */
const SAMPLE: { rank: number; level: Importance; chapter: number; page: number }[] = [
  { rank: 1, level: "indispensable", chapter: 2, page: 14 },
  { rank: 2, level: "indispensable", chapter: 1, page: 6 },
  { rank: 3, level: "important", chapter: 3, page: 21 },
  { rank: 4, level: "secondaire", chapter: 3, page: 25 },
];

/**
 * Aperçu de l'écran « Notions classées » pour la page d'accueil : un cours importé devient une liste classée, avec le
 * passage du cours comme preuve. Dessiné en code (net sur tous les écrans, suit le thème clair ou sombre) ; données d'exemple.
 */
export function NotionsPreview() {
  const { t } = useI18n();
  const titles = [
    t("Élasticité-prix de la demande"),
    t("Offre et demande"),
    t("Équilibre du marché"),
    t("Surplus du consommateur"),
  ];

  return (
    <div className="rounded-2xl border border-line bg-card p-5 shadow-sm md:p-6">
      <div className="flex items-center justify-between gap-3 border-b border-line pb-4">
        <span className="inline-flex min-w-0 items-center gap-2 text-[13px] font-bold">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-pale text-accent">
            <Icon name="file" className="h-5 w-5" />
          </span>
          <span className="truncate">{t("Chapitre_02.pdf")}</span>
        </span>
        <span className="shrink-0 text-xs text-muted">{t("4 notions classées")}</span>
      </div>

      <ol className="m-0 list-none p-0">
        {SAMPLE.map((notion, index) => (
          <li key={notion.rank} className="flex items-center gap-3 border-b border-line py-3.5 last:border-b-0">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-pale text-xs font-extrabold text-pale2">
              {notion.rank}
            </span>
            <div className="min-w-0 flex-1">
              <b className="block text-sm leading-snug">{titles[index]}</b>
              <small className="mt-0.5 block text-xs text-muted">{t("chap. {n} · p. {p}", { n: notion.chapter, p: notion.page })}</small>
            </div>
            <ImportanceBadge level={notion.level} />
          </li>
        ))}
      </ol>

      <div className="mt-2 rounded-xl bg-pale p-4">
        <span className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-pale2">
          <Icon name="book" className="h-4 w-4" />
          {t("Preuve tirée de ton cours")}
        </span>
        <blockquote className="m-0 mt-2 text-sm leading-6 text-ink">
          «&nbsp;{t("Elle mesure la réaction de la demande lorsqu’un prix change.")}&nbsp;»
        </blockquote>
      </div>
    </div>
  );
}
