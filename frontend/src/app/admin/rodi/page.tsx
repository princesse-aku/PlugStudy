"use client";

import { useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import { Card, DataTable, DayBars, ErrorNotice, ExportButton, Kpi, Kpis, Loading, PeriodTabs, Person, PrivacyNote, ShareBars, cell, cellRight, rangeLabel, sumLast } from "@/components/admin/AdminKit";
import { Select } from "@/components/Field";
import { ACTIVITY_LABEL, downloadCsv, fmt, unitName, type RodiReport } from "@/lib/admin";
import { useAdminData } from "@/lib/admin-access";

const SORTS = [
  { value: "total", label: "Total de RODI" },
  { value: "analysis", label: "Analyse des cours" },
  { value: "assistant", label: "Assistant" },
];

/** Écran 44 · Admin : consommation RODI (par jour, par activité, par étudiant ; coût moyen par cours et par message). */
export default function AdminRodiPage() {
  const [days, setDays] = useState(30);
  const [sort, setSort] = useState("total");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const { data, error, loading } = useAdminData<RodiReport>("/admin/rodi", { days, sort, limit: 6 });
  const unit = data ? unitName(data.unit) : "RODI";
  const label = data?.unit === "tokens" ? "Jetons" : "RODI";

  async function exportCsv() {
    setExporting(true);
    setExportError(null);
    try {
      await downloadCsv("/admin/rodi.csv", { days }, `plugstudy-rodi-${days}j.csv`);
    } catch (caught) {
      setExportError(caught instanceof Error ? caught.message : "Export impossible.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <AdminShell
      active="rodi"
      title="Consommation RODI"
      subtitle="Dépenses d’IA par activité et par étudiant"
      actions={
        <>
          <PeriodTabs value={days} onChange={setDays} />
          <ExportButton onClick={() => void exportCsv()} busy={exporting} />
        </>
      }
    >
      {exportError ? <ErrorNotice error={{ name: "", status: 0, message: exportError }} /> : null}
      {error ? <ErrorNotice error={error} /> : null}
      {loading ? <Loading /> : null}
      {data ? (
        <>
          {data.unit === "tokens" ? (
            <PrivacyNote>
              Le tarif RODI des modèles n’est pas encore réglé sur le serveur (variable RODI_RATES) : les dépenses sont comptées en jetons.
            </PrivacyNote>
          ) : null}
          <Kpis>
            <Kpi label={`${label} utilisés`} value={fmt(data.used)} note={`sur ${days} jours${data.xof !== null ? `, soit environ ${fmt(data.xof)} XOF` : ""}`} />
            <Kpi label="Par étudiant actif" value={fmt(data.perActiveStudent)} note={`${unit} en moyenne sur ${days} jours`} />
            <Kpi label="Par cours ajouté" value={fmt(data.perCourse)} note={`${unit} en moyenne par analyse`} />
            <Kpi label="Par message à l’assistant" value={fmt(data.perMessage).replace(".", ",")} note={`${unit} en moyenne`} />
            {data.unit === "rodi" && data.balance !== null ? (
              <Kpi
                label="Solde RODI"
                value={fmt(data.balance)}
                note={data.daysLeft !== null ? `environ ${fmt(data.daysLeft)} jours au rythme actuel` : "au rythme actuel, pas assez de données"}
              />
            ) : null}
          </Kpis>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card title={`${label} utilisés par jour`} subtitle={`${rangeLabel(data.byDay)} · ${fmt(sumLast(data.byDay, 7))} sur les 7 derniers jours`}>
              <DayBars series={data.byDay} label={`${label} utilisés par jour sur les 14 derniers jours`} />
            </Card>
            <Card title={`${label} par activité`} subtitle={`${days} jours · ${fmt(data.used)} ${unit}`}>
              <ShareBars items={data.byActivity.map((item) => ({ name: ACTIVITY_LABEL[item.activity], value: item.value }))} />
              <p className="text-[13px] leading-snug text-muted">
                Les trois premières lignes forment l’analyse d’un cours ({fmt(data.analysisTotal)} {unit}) ; la dernière, les réponses de l’assistant.
              </p>
            </Card>
          </div>

          <Card title="Dépenses par étudiant" subtitle={`Les ${data.students.length || 6} étudiants qui ont utilisé le plus de ${unit} sur ${days} jours`}>
            <div className="flex max-w-xs flex-col gap-1.5">
              <label htmlFor="tri" className="text-[13px] font-semibold text-muted">
                Trier par
              </label>
              <Select id="tri" value={sort} onChange={(event) => setSort(event.target.value)}>
                {SORTS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label.replace("RODI", unit === "RODI" ? "RODI" : "jetons")}
                  </option>
                ))}
              </Select>
            </div>
            <DataTable
              caption="Dépenses par étudiant"
              head={[{ label: "Étudiant" }, { label: "Université" }, { label: "Analyse des cours", right: true }, { label: "Assistant", right: true }, { label: `Total (${unit})`, right: true }]}
            >
              {data.students.map((row, index) => (
                <tr key={row.email || index}>
                  <td className={cell}>
                    <Person initials={row.initials} name={row.name} email={row.email} />
                  </td>
                  <td className={cell}>{row.university}</td>
                  <td className={cellRight}>{fmt(row.analysis)}</td>
                  <td className={cellRight}>{fmt(row.assistant)}</td>
                  <td className={`${cellRight} font-bold`}>{fmt(row.total)}</td>
                </tr>
              ))}
              {data.students.length === 0 ? (
                <tr>
                  <td className={cell} colSpan={5}>
                    Aucune dépense sur cette période.
                  </td>
                </tr>
              ) : null}
            </DataTable>
            <PrivacyNote>
              Pour chaque appel à l’IA, seuls la date, l’activité, le modèle, le nombre de tokens et les RODI débités sont enregistrés, avec l’étudiant concerné. Le texte envoyé et les réponses ne sont jamais gardés.
            </PrivacyNote>
          </Card>
        </>
      ) : null}
    </AdminShell>
  );
}
