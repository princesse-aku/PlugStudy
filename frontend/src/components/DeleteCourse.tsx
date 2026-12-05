"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { backend, UserFacingError } from "@/lib/backend";
import { useAuth } from "@/lib/auth-context";
import { useI18n } from "@/lib/i18n";

/**
 * « Supprimer ce cours » : confirmation, puis suppression par le serveur (cours, notions, quiz, messages, planning et résultats
 * de quiz de ce cours). Les minutes de révision restent comptées dans le Suivi.
 */
export function DeleteCourse({ courseId, courseName }: { courseId: string; courseName: string }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    if (!user || busy) return;
    setBusy(true);
    setError(null);
    try {
      await backend.deleteCourse(user, courseId);
      router.replace("/cours");
    } catch (failure) {
      setError(failure instanceof UserFacingError ? failure.message : "Impossible de supprimer ce cours pour le moment. Réessaie dans un instant.");
      setBusy(false);
    }
  }

  if (!confirming) {
    return (
      <div className="mt-6 border-t border-line pt-3">
        <button type="button" onClick={() => setConfirming(true)} className="min-h-11 text-[15px] font-semibold text-danger hover:underline">
          {t("Supprimer ce cours")}
        </button>
      </div>
    );
  }

  return (
    <section
      role="alertdialog"
      aria-labelledby="supprimer-titre"
      aria-describedby="supprimer-texte"
      className="mt-6 flex flex-col gap-3 rounded-2xl border border-danger bg-card p-4"
    >
      <h2 id="supprimer-titre" className="font-display text-lg font-bold">
        {t("Supprimer « {name} » ?", { name: courseName })}
      </h2>
      <p id="supprimer-texte" className="text-[15px] leading-relaxed text-muted">
        {t("Le cours, ses notions, ses quiz et son planning seront supprimés. Tes minutes de révision restent comptées dans le Suivi. Cette action est définitive.")}
      </p>
      {error ? (
        <p role="alert" className="rounded-xl bg-danger-bg px-3 py-2 text-sm text-danger">
          {t(error)}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void remove()}
          aria-busy={busy}
          className="min-h-11 rounded-full bg-danger px-5 text-[15px] font-bold text-on-danger disabled:opacity-60"
        >
          {busy ? t("Suppression…") : t("Supprimer définitivement")}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setConfirming(false);
            setError(null);
          }}
          className="min-h-11 rounded-full border border-field px-5 text-[15px] font-medium text-ink disabled:opacity-60"
        >
          {t("Annuler")}
        </button>
      </div>
    </section>
  );
}
