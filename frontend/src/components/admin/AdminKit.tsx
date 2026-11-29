"use client";

import type { ReactNode } from "react";
import {
  STATE_LABEL,
  STATUS_LABEL,
  fmt,
  fmtCompact,
  fmtShortDate,
  type AdminError,
  type DayPoint,
  type UploadState,
  type UserStatus,
} from "@/lib/admin";

/** Briques communes des écrans d'administration : cartes, chiffres, graphiques, tableaux, étiquettes. */

export const PERIODS = [7, 30, 90] as const;

export function Card({ title, subtitle, children, className = "" }: { title?: string; subtitle?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`flex flex-col gap-3 rounded-2xl border border-line bg-card p-4 ${className}`}>
      {title ? (
        <header className="flex flex-col gap-0.5">
          <h2 className="font-display text-base font-bold">{title}</h2>
          {subtitle ? <p className="text-[13px] text-muted">{subtitle}</p> : null}
        </header>
      ) : null}
      {children}
    </section>
  );
}

export function Kpi({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl border border-line bg-card p-4">
      <p className="text-[13px] font-semibold text-muted">{label}</p>
      <p className="font-display text-[26px] font-bold leading-tight">{value}</p>
      {note ? <p className="text-[13px] leading-snug text-muted">{note}</p> : null}
    </div>
  );
}

export function Kpis({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">{children}</div>;
}

/** Choix de la période : 7, 30 ou 90 jours. */
export function PeriodTabs({ value, onChange }: { value: number; onChange: (days: number) => void }) {
  return (
    <div role="group" aria-label="Période" className="flex rounded-xl border border-line bg-card p-1">
      {PERIODS.map((days) => (
        <button
          key={days}
          type="button"
          aria-pressed={value === days}
          onClick={() => onChange(days)}
          className={`min-h-10 rounded-lg px-3 text-sm ${value === days ? "bg-pale font-bold text-pale2" : "font-medium text-ink"}`}
        >
          {days} jours
        </button>
      ))}
    </div>
  );
}

export function ExportButton({ onClick, busy }: { onClick: () => void; busy?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className="flex min-h-11 items-center rounded-xl border-2 border-accent bg-card px-4 text-sm font-semibold text-deep hover:bg-pale disabled:opacity-60"
    >
      {busy ? "Export…" : "Exporter en CSV"}
    </button>
  );
}

/** Une barre par jour, avec la valeur au-dessus et le jour du mois en dessous. */
export function DayBars({ series, label }: { series: DayPoint[]; label: string }) {
  const max = Math.max(1, ...series.map((point) => point.value));
  return (
    <div role="img" aria-label={label} className="flex h-44 items-end gap-1.5">
      {series.map((point) => {
        const date = new Date(`${point.date}T12:00:00Z`);
        return (
          <div key={point.date} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
            <span className="text-[11px] font-semibold leading-none text-muted">{point.value ? fmtCompact(point.value) : ""}</span>
            <span className="w-full rounded-t-md bg-accent" style={{ height: `${Math.max(point.value ? 4 : 0, (point.value / max) * 100)}%` }} />
            <span className="text-[11px] leading-none text-muted">{date.getUTCDate()}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Lignes avec une barre proportionnelle à la plus grande valeur. */
export function ShareBars({ items, unit = "" }: { items: { name: string; value: number }[]; unit?: string }) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <ul className="flex flex-col gap-3">
      {items.map((item) => (
        <li key={item.name} className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-medium">{item.name}</span>
            <span className="font-bold">
              {fmt(item.value)}
              {unit}
            </span>
          </div>
          <div aria-hidden="true" className="h-2 rounded-full bg-pale">
            <div className="h-2 rounded-full bg-accent" style={{ width: `${(item.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

const STATUS_STYLE: Record<UserStatus, string> = {
  actif: "bg-pale text-pale2",
  inactif: "bg-neutral text-neutral-ink",
  nouveau: "bg-spark text-black",
};

export function StatusBadge({ status }: { status: UserStatus }) {
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[13px] font-bold ${STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</span>;
}

const STATE_STYLE: Record<UploadState, string> = {
  analysed: "bg-pale text-pale2",
  error: "bg-danger-bg text-danger",
  processing: "bg-spark text-black",
};

export function StateBadge({ state }: { state: UploadState }) {
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[13px] font-bold ${STATE_STYLE[state]}`}>{STATE_LABEL[state]}</span>;
}

export function Avatar({ initials }: { initials: string }) {
  return (
    <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-pale text-[13px] font-bold text-pale2">
      {initials}
    </span>
  );
}

/** Étudiant dans un tableau : initiales, nom et adresse e-mail. */
export function Person({ initials, name, email }: { initials: string; name: string; email: string }) {
  return (
    <div className="flex items-center gap-3">
      <Avatar initials={initials} />
      <div className="flex min-w-0 flex-col">
        <span className="truncate font-semibold">{name}</span>
        <span className="truncate text-[13px] text-muted">{email}</span>
      </div>
    </div>
  );
}

/** Tableau qui défile en largeur sur petit écran. */
export function DataTable({ head, children, caption }: { head: { label: string; right?: boolean }[]; children: ReactNode; caption: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line text-[13px] text-muted">
            {head.map((cell) => (
              <th key={cell.label} scope="col" className={`px-3 py-2.5 font-semibold ${cell.right ? "text-right" : ""}`}>
                {cell.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export const cell = "border-b border-line px-3 py-3 align-middle";
export const cellRight = `${cell} text-right`;

export function Loading() {
  return (
    <p role="status" className="rounded-xl bg-pale px-4 py-3 text-sm text-pale2">
      Chargement des chiffres…
    </p>
  );
}

export function ErrorNotice({ error }: { error: AdminError }) {
  return (
    <p role="alert" className="rounded-xl bg-danger-bg px-4 py-3 text-sm text-danger">
      {error.message}
    </p>
  );
}

export function PrivacyNote({ children }: { children: ReactNode }) {
  return <p className="rounded-xl bg-pale px-4 py-3 text-[13px] leading-snug text-pale2">{children}</p>;
}

/** « Du 15 au 28 nov. » pour un graphique par jour. */
export function rangeLabel(series: DayPoint[]): string {
  if (series.length === 0) return "";
  const first = new Date(`${series[0].date}T12:00:00Z`).getTime();
  const last = new Date(`${series[series.length - 1].date}T12:00:00Z`).getTime();
  return `Du ${fmtShortDate(first)} au ${fmtShortDate(last)}`;
}

export const sumLast = (series: DayPoint[], days: number): number => series.slice(-days).reduce((total, point) => total + point.value, 0);
