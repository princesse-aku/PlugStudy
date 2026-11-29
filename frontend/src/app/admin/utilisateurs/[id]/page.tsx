"use client";

import { useParams } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { Card, DataTable, DayBars, ErrorNotice, Kpi, Kpis, Loading, PrivacyNote, ShareBars, StateBadge, StatusBadge, cell } from "@/components/admin/AdminKit";
import { ACTIVITY_LABEL, fmt, fmtDate, fmtRelative, fmtShortDate, unitName, type StudentDetail } from "@/lib/admin";
import { useAdminData } from "@/lib/admin-access";

/** Écran 42 · Admin : détail d'un étudiant (ses chiffres, sa consommation, ses envois sans noms de fichiers). */
export default function AdminEtudiantPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading } = useAdminData<StudentDetail>(`/admin/users/${encodeURIComponent(id)}`);
  const unit = data ? unitName(data.usage.unit) : "RODI";
  const weeks = data ? data.coursesByWeek.reduce((total, week) => total + week.value, 0) : 0;

  return (
    <AdminShell
      active="utilisateurs"
      title="Détail d’un étudiant"
      subtitle="Activité et cours ajoutés"
      back={{ href: "/admin/utilisateurs", label: "Tous les utilisateurs" }}
    >
      {error ? <ErrorNotice error={error} /> : null}
      {loading ? <Loading /> : null}
      {data ? (
        <>
          <Card>
            <div className="flex flex-wrap items-center gap-4">
              <span aria-hidden="true" className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-pale font-display text-xl font-bold text-pale2">
                {data.initials}
              </span>
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="font-display text-xl font-bold">{data.name}</h2>
                  <StatusBadge status={data.status} />
                </div>
                <p className="text-sm text-muted">{data.email}</p>
                <p className="text-sm text-muted">
                  {[data.university, data.filiere, data.niveau].filter((part) => part && part !== "—").join(" · ")} · inscrit le {fmtDate(data.createdAt)} · dernière activité{" "}
                  {fmtRelative(data.lastActivity)}
                </p>
              </div>
            </div>
          </Card>

          <Kpis>
            <Kpi label="Cours ajoutés" value={fmt(data.courses)} note={data.coursesErrors > 0 ? `dont ${data.coursesErrors} en erreur` : "aucun en erreur"} />
            <Kpi label="Quiz faits" value={fmt(data.quizzes)} note={data.quizAveragePct !== null ? `moyenne de ${data.quizAveragePct} %` : "pas encore de moyenne"} />
            <Kpi label="Progression globale" value={`${data.progressPct} %`} note="même valeur que dans l’application" />
            <Kpi label="Questions à l’assistant" value={fmt(data.assistantQuestions)} note="depuis l’inscription" />
            <Kpi label={`${unit === "RODI" ? "RODI" : "Jetons"} utilisés`} value={fmt(data.usage.used)} note="sur 30 jours" />
          </Kpis>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Cours ajoutés par semaine" subtitle={`8 dernières semaines · ${weeks} au total`}>
              <div role="img" aria-label="Cours ajoutés par semaine sur les 8 dernières semaines" className="flex h-44 items-end gap-2">
                {data.coursesByWeek.map((week) => {
                  const max = Math.max(1, ...data.coursesByWeek.map((item) => item.value));
                  return (
                    <div key={week.label} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
                      <span className="text-[11px] font-semibold leading-none text-muted">{week.value || ""}</span>
                      <span className="w-full rounded-t-md bg-accent" style={{ height: `${Math.max(week.value ? 4 : 0, (week.value / max) * 100)}%` }} />
                      <span className="text-[11px] leading-none text-muted">{week.label}</span>
                    </div>
                  );
                })}
              </div>
            </Card>
            <Card title={`${unit === "RODI" ? "RODI" : "Jetons"} par activité`} subtitle={`30 derniers jours · ${fmt(data.usage.used)} ${unit}`}>
              <ShareBars items={data.byActivity.map((item) => ({ name: ACTIVITY_LABEL[item.activity], value: item.value }))} />
            </Card>
          </div>

          <Card title="Cours privés">
            <PrivacyNote>
              Le contenu et le nom des fichiers de l’étudiant ne sont pas visibles. Tu vois seulement la date, le format, le nombre de pages et l’état de l’analyse, pour suivre l’activité et repérer les problèmes.
            </PrivacyNote>
          </Card>

          <Card title="Derniers cours ajoutés" subtitle={`${data.uploads.length} sur ${data.courses}`}>
            <DataTable caption="Derniers cours ajoutés par l’étudiant" head={[{ label: "Date" }, { label: "Format" }, { label: "Pages" }, { label: "Statut" }]}>
              {data.uploads.map((upload, index) => (
                <tr key={`${upload.at}-${index}`}>
                  <td className={cell}>{fmtShortDate(upload.at)}</td>
                  <td className={cell}>{upload.format}</td>
                  <td className={cell}>{upload.pages ?? "—"}</td>
                  <td className={cell}>
                    <StateBadge state={upload.status} />
                  </td>
                </tr>
              ))}
              {data.uploads.length === 0 ? (
                <tr>
                  <td className={cell} colSpan={4}>
                    Aucun cours ajouté sur les 90 derniers jours.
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


