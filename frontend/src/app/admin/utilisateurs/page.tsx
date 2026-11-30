"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import { Card, DataTable, ErrorNotice, ExportButton, Loading, Person, StatusBadge, cell } from "@/components/admin/AdminKit";
import { Select, TextInput } from "@/components/Field";
import { downloadCsv, fmt, fmtDate, fmtRelative, type UsersPage } from "@/lib/admin";
import { useAdminData } from "@/lib/admin-access";

const SIZE = 10;
const STATUSES = [
  { value: "", label: "Tous" },
  { value: "actif", label: "Actif" },
  { value: "inactif", label: "Inactif" },
  { value: "nouveau", label: "Nouveau" },
];

function Filter({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-[150px] flex-1 flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] font-semibold text-muted">
        {label}
      </label>
      {children}
    </div>
  );
}

/** Écran 41 · Admin : liste des utilisateurs (recherche, filtres, activité, export CSV). */
export default function AdminUtilisateursPage() {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [universite, setUniversite] = useState("");
  const [niveau, setNiveau] = useState("");
  const [statut, setStatut] = useState("");
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  // La recherche part un instant après la dernière lettre tapée, et revient à la première page (seulement si le texte a changé :
  // à l'ouverture de l'écran, rien n'est remis à zéro).
  const lastQuery = useRef("");
  useEffect(() => {
    const next = search.trim();
    if (next === lastQuery.current) return;
    const timer = setTimeout(() => {
      lastQuery.current = next;
      setQuery(next);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const filters = { q: query, universite, niveau, statut };
  const { data, error, loading } = useAdminData<UsersPage>("/admin/users", { ...filters, page, size: SIZE });

  async function exportCsv() {
    setExporting(true);
    setExportError(null);
    try {
      await downloadCsv("/admin/users.csv", filters, "plugstudy-utilisateurs.csv");
    } catch (caught) {
      setExportError(caught instanceof Error ? caught.message : "Export impossible.");
    } finally {
      setExporting(false);
    }
  }

  const first = data && data.total > 0 ? (page - 1) * SIZE + 1 : 0;
  const last = data ? Math.min(page * SIZE, data.total) : 0;

  return (
    <AdminShell
      active="utilisateurs"
      title="Utilisateurs"
      subtitle={data ? `${fmt(data.registered)} étudiants inscrits` : undefined}
      actions={<ExportButton onClick={() => void exportCsv()} busy={exporting} />}
    >
      {exportError ? <ErrorNotice error={{ name: "", status: 0, message: exportError }} /> : null}
      <Card>
        <div className="flex flex-wrap gap-3">
          <Filter id="recherche" label="Rechercher un étudiant">
            <TextInput id="recherche" type="search" placeholder="Nom ou adresse e-mail" value={search} onChange={(event) => setSearch(event.target.value)} />
          </Filter>
          <Filter id="universite" label="Université">
            <Select id="universite" value={universite} onChange={(event) => { setUniversite(event.target.value); setPage(1); }}>
              <option value="">Toutes</option>
              {(data?.universities ?? []).map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
          </Filter>
          <Filter id="niveau" label="Niveau">
            <Select id="niveau" value={niveau} onChange={(event) => { setNiveau(event.target.value); setPage(1); }}>
              <option value="">Tous</option>
              {(data?.levels ?? ["Licence 1", "Licence 2", "Licence 3", "Master 1", "Master 2"]).map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
          </Filter>
          <Filter id="statut" label="Statut">
            <Select id="statut" value={statut} onChange={(event) => { setStatut(event.target.value); setPage(1); }}>
              {STATUSES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
          </Filter>
        </div>
      </Card>

      {error ? <ErrorNotice error={error} /> : null}
      {loading ? <Loading /> : null}
      {data ? (
        <Card>
          <DataTable
            caption="Étudiants inscrits"
            head={[
              { label: "Étudiant" },
              { label: "Université" },
              { label: "Filière · niveau" },
              { label: "Inscrit le" },
              { label: "Dernière activité" },
              { label: "Cours" },
              { label: "Quiz" },
              { label: "Statut" },
            ]}
          >
            {data.users.map((user) => (
              <tr key={user.uid}>
                <td className={cell}>
                  <Link href={`/admin/utilisateurs/${encodeURIComponent(user.uid)}`} className="block hover:underline">
                    <Person initials={user.initials} name={user.name} email={user.email} />
                  </Link>
                </td>
                <td className={cell}>{user.university}</td>
                <td className={cell}>{[user.filiere, user.level].filter((part) => part && part !== "—").join(" · ") || "—"}</td>
                <td className={cell}>{fmtDate(user.createdAt)}</td>
                <td className={cell}>{fmtRelative(user.lastActivity)}</td>
                <td className={cell}>{user.courses}</td>
                <td className={cell}>{user.quizzes}</td>
                <td className={cell}>
                  <StatusBadge status={user.status} />
                </td>
              </tr>
            ))}
            {data.users.length === 0 ? (
              <tr>
                <td className={cell} colSpan={8}>
                  Aucun étudiant ne correspond à ces filtres.
                </td>
              </tr>
            ) : null}
          </DataTable>

          <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">
              {first} – {last} sur {fmt(data.total)} étudiants
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
                className="min-h-11 rounded-xl border border-field bg-card px-4 text-sm font-semibold disabled:opacity-50"
              >
                Précédent
              </button>
              <button
                type="button"
                disabled={last >= data.total}
                onClick={() => setPage(page + 1)}
                className="min-h-11 rounded-xl border border-field bg-card px-4 text-sm font-semibold disabled:opacity-50"
              >
                Suivant
              </button>
            </div>
          </nav>
        </Card>
      ) : null}
    </AdminShell>
  );
}
