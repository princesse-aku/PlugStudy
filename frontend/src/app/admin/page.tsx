"use client";

import Link from "next/link";
import { useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import {
  Card,
  DataTable,
  DayBars,
  ErrorNotice,
  ExportButton,
  Kpi,
  Kpis,
  Loading,
  PeriodTabs,
  Person,
  PrivacyNote,
  ShareBars,
  StateBadge,
  cell,
  rangeLabel,
  sumLast,
} from "@/components/admin/AdminKit";
import { saveBlob, toCsv, unitName, fmt, fmtPct, fmtTime, type Overview } from "@/lib/admin";
import { useAdminData } from "@/lib/admin-access";

/** Écran 40 · Admin : vue d'ensemble de la plateforme (inscrits, activité, uploads, RODI, répartitions). */
export default function AdminVuePage() {
  const [days, setDays] = useState(7);
  const { data, error, loading } = useAdminData<Overview>("/admin/overview", { days });

  function exportCsv() {
    if (!data) return;
    const { usage } = data;
    saveBlob(
      toCsv([
        ["Indicateur", "Valeur"],
        ["Période (jours)", data.days],
        ["Utilisateurs inscrits", data.registered],
        ["Inscrits cette semaine", data.registeredWeek],
        ["Actifs sur 7 jours", data.active7],
        ["Uploads sur la période", data.uploads],
        ["Uploads par inscrit", data.uploadsPerStudent],
        ["Analyses en erreur (%)", data.errorPct],
        [`${unitName(usage.unit)} utilisés`, usage.used],
        ...(usage.balance !== null ? [["Solde RODI", usage.balance]] : []),
      ]),
      `plugstudy-vue-densemble-${days}j.csv`
    );
  }

  const usage = data?.usage;
  const used = usage ? `${fmt(usage.used)}` : "";

  return (
    <AdminShell
      active="vue"
      title="Vue d’ensemble"
      subtitle={`Activité de la plateforme sur les ${days} derniers jours`}
      actions={
        <>
          <PeriodTabs value={days} onChange={setDays} />
          <ExportButton onClick={exportCsv} />
        </>
      }
    >
      {error ? <ErrorNotice error={error} /> : null}
      {loading ? <Loading /> : null}
      {data && usage ? (
        <>
          <Kpis>
            <Kpi label="Utilisateurs inscrits" value={fmt(data.registered)} note={`${fmt(data.registeredWeek)} cette semaine`} />
            <Kpi label="Actifs sur 7 jours" value={fmt(data.active7)} note={`${data.activePct} % des inscrits`} />
            <Kpi label="Cours ajoutés" value={fmt(data.uploads)} note={`${fmt(data.uploadsWeek)} cette semaine`} />
            <Kpi label="Uploads par étudiant" value={fmt(data.uploadsPerStudent).replace(".", ",")} note="en moyenne, par inscrit" />
            <Kpi label="Analyses en erreur" value={fmtPct(data.errorPct)} note={`${fmt(data.errorCount)} fichiers refusés`} />
            <Kpi
              label={`${usage.unit === "rodi" ? "RODI" : "Jetons"} utilisés`}
              value={used}
              note={`sur ${days} jours${usage.xof !== null ? `, soit environ ${fmt(usage.xof)} XOF` : ""}`}
            />
            {usage.unit === "rodi" && usage.balance !== null ? (
              <Kpi
                label="Solde RODI"
                value={fmt(usage.balance)}
                note={usage.daysLeft !== null ? `environ ${fmt(usage.daysLeft)} jours au rythme actuel` : "au rythme actuel, pas assez de données"}
              />
            ) : null}
          </Kpis>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Inscriptions par jour" subtitle={`${rangeLabel(data.signupsByDay)} · ${fmt(sumLast(data.signupsByDay, 7))} sur les 7 derniers jours`}>
              <DayBars series={data.signupsByDay} label="Inscriptions par jour sur les 14 derniers jours" />
            </Card>
            <Card title="Cours ajoutés par jour" subtitle={`${rangeLabel(data.uploadsByDay)} · ${fmt(sumLast(data.uploadsByDay, 7))} sur les 7 derniers jours`}>
              <DayBars series={data.uploadsByDay} label="Cours ajoutés par jour sur les 14 derniers jours" />
            </Card>
            <Card title="Étudiants par université" subtitle={`${fmt(data.registered)} inscrits`}>
              <ShareBars items={data.byUniversity.map((item) => ({ name: item.name, value: item.count }))} />
            </Card>
            <Card title="Étudiants par niveau" subtitle={`${fmt(data.registered)} inscrits`}>
              <ShareBars items={data.byLevel.map((item) => ({ name: item.name, value: item.count }))} />
            </Card>
          </div>

          <Card title="Derniers cours ajoutés">
            <PrivacyNote>Les contenus restent privés : seuls le format, la taille et l’état de l’analyse sont visibles.</PrivacyNote>
            <div className="flex justify-end">
              <Link href="/admin/uploads" className="flex min-h-11 items-center text-sm font-semibold text-deep">
                Tous les uploads
              </Link>
            </div>
            <DataTable
              caption="Derniers cours ajoutés"
              head={[{ label: "Heure" }, { label: "Étudiant" }, { label: "Université" }, { label: "Format" }, { label: "Pages" }, { label: "Statut" }]}
            >
              {data.latestUploads.map((upload, index) => (
                <tr key={`${upload.at}-${index}`}>
                  <td className={cell}>{fmtTime(upload.at)}</td>
                  <td className={cell}>
                    <Person initials={upload.initials} name={upload.name} email={upload.email} />
                  </td>
                  <td className={cell}>{upload.university}</td>
                  <td className={cell}>{upload.format}</td>
                  <td className={cell}>{upload.pages ?? "—"}</td>
                  <td className={cell}>
                    <StateBadge state={upload.status} />
                  </td>
                </tr>
              ))}
              {data.latestUploads.length === 0 ? (
                <tr>
                  <td className={cell} colSpan={6}>
                    Aucun cours ajouté pour l’instant.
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
