"use client";

import { useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import { Card, DataTable, ErrorNotice, ExportButton, Kpi, Kpis, Loading, PeriodTabs, Person, ShareBars, cell, cellRight } from "@/components/admin/AdminKit";
import { Select } from "@/components/Field";
import { STATE_LABEL, downloadCsv, fmt, fmtPct, fmtRelative, type UploadsReport } from "@/lib/admin";
import { useAdminData } from "@/lib/admin-access";

const SORTS = [
  { value: "uploads", label: "Nombre d’uploads" },
  { value: "last", label: "Dernier upload" },
  { value: "errors", label: "Nombre d’erreurs" },
];

/** Écran 43 · Admin : suivi des uploads (par étudiant, formats, état des analyses, causes des erreurs). */
export default function AdminUploadsPage() {
  const [days, setDays] = useState(7);
  const [sort, setSort] = useState("uploads");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const { data, error, loading } = useAdminData<UploadsReport>("/admin/uploads", { days, sort, limit: 6 });

  async function exportCsv() {
    setExporting(true);
    setExportError(null);
    try {
      await downloadCsv("/admin/uploads.csv", { days }, `plugstudy-uploads-${days}j.csv`);
    } catch (caught) {
      setExportError(caught instanceof Error ? caught.message : "Export impossible.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <AdminShell
      active="uploads"
      title="Uploads"
      subtitle="Cours ajoutés par les étudiants et état des analyses"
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
          <Kpis>
            <Kpi label="Cours ajoutés" value={fmt(data.uploads)} note={`${fmt(data.uploadsWeek)} cette semaine`} />
            <Kpi label="Étudiants qui ont ajouté un cours" value={fmt(data.authors)} note={`${data.authorsPct} % des inscrits`} />
            <Kpi label="Uploads par étudiant actif" value={fmt(data.perAuthor).replace(".", ",")} note={`${fmt(data.uploads)} sur ${fmt(data.authors)} étudiants`} />
            <Kpi label="Analyses en erreur" value={fmtPct(data.errorPct)} note={`${fmt(data.errorCount)} fichiers sur ${fmt(data.uploads)}`} />
          </Kpis>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Étudiants selon leur nombre d’uploads" subtitle={`${fmt(data.registered)} inscrits`}>
              <ShareBars items={data.byCount.map((item) => ({ name: item.name, value: item.count }))} />
            </Card>
            <Card title="Uploads par format" subtitle={`${fmt(data.uploads)} fichiers`}>
              <ShareBars items={data.byFormat.map((item) => ({ name: item.name, value: item.count }))} />
            </Card>
            <Card title="État des analyses" subtitle={`${fmt(data.uploads)} fichiers`}>
              <ShareBars items={data.byState.map((item) => ({ name: STATE_LABEL[item.name], value: item.count }))} />
            </Card>
            <Card title="Causes des erreurs" subtitle={`${fmt(data.errorCount)} fichiers refusés`}>
              {data.errorCauses.length > 0 ? (
                <ShareBars items={data.errorCauses.map((item) => ({ name: item.name, value: item.count }))} />
              ) : (
                <p className="text-sm text-muted">Aucune erreur sur cette période.</p>
              )}
            </Card>
          </div>

          <Card title="Uploads par étudiant" subtitle={`Les ${data.ranking.length || 6} étudiants qui ont ajouté le plus de cours`}>
            <div className="flex max-w-xs flex-col gap-1.5">
              <label htmlFor="tri" className="text-[13px] font-semibold text-muted">
                Trier par
              </label>
              <Select id="tri" value={sort} onChange={(event) => setSort(event.target.value)}>
                {SORTS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </Select>
            </div>
            <DataTable
              caption="Classement des étudiants par uploads"
              head={[{ label: "Rang" }, { label: "Étudiant" }, { label: "Université" }, { label: "Uploads", right: true }, { label: "Dernier upload" }, { label: "Erreurs", right: true }]}
            >
              {data.ranking.map((row, index) => (
                <tr key={row.email || index}>
                  <td className={cell}>{index + 1}</td>
                  <td className={cell}>
                    <Person initials={row.initials} name={row.name} email={row.email} />
                  </td>
                  <td className={cell}>{row.university}</td>
                  <td className={`${cellRight} font-bold`}>{row.uploads}</td>
                  <td className={cell}>{fmtRelative(row.lastUpload)}</td>
                  <td className={cellRight}>{row.errors}</td>
                </tr>
              ))}
              {data.ranking.length === 0 ? (
                <tr>
                  <td className={cell} colSpan={6}>
                    Aucun upload sur cette période.
                  </td>
                </tr>
              ) : null}
            </DataTable>
          </Card>
        </>
      ) : null}
    </AdminShell>
  );
}
