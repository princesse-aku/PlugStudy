"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/Button";
import { Field, TextInput } from "@/components/Field";
import { LockIcon } from "@/components/Icons";
import { Logo } from "@/components/Logo";
import { useAuth } from "@/lib/auth-context";
import { AdminError, adminGet, requestAdminCode, verifyAdminCode } from "@/lib/admin";

const RESEND_SECONDS = 60;

/**
 * Écran 39 · Admin : connexion, réservée à l'équipe. Sans mot de passe : l'administrateur écrit son adresse e-mail, reçoit un
 * code à 6 chiffres, l'écrit, et le serveur ouvre sa session. Le rôle administrateur est vérifié par le serveur à chaque appel.
 * (Le design montre un mot de passe : remplacé par le code, sur demande de l'équipe.)
 */
export default function AdminConnexionPage() {
  const router = useRouter();
  const { ready, user, signInWithCustomToken, signOut } = useAuth();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);

  // Déjà connecté et administrateur : on va directement à la vue d'ensemble.
  useEffect(() => {
    if (!ready || !user) return;
    let cancelled = false;
    adminGet("/admin/me")
      .then(() => !cancelled && router.replace("/admin"))
      .catch(() => undefined); // un compte qui n'est pas administrateur reste sur cette page
    return () => {
      cancelled = true;
    };
  }, [ready, user, router]);

  // Compte à rebours avant de pouvoir redemander un code.
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function sendCode(): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      await requestAdminCode(email.trim());
      setWait(RESEND_SECONDS);
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Une erreur est survenue. Réessaie.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function onEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError("Écris ton adresse e-mail.");
      return;
    }
    if (await sendCode()) {
      setCode("");
      setStep("code");
    }
  }

  async function onCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setError("Écris le code à 6 chiffres reçu par e-mail.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signInWithCustomToken(await verifyAdminCode(email.trim(), code));
      await adminGet("/admin/me");
      router.replace("/admin");
    } catch (caught) {
      if (caught instanceof AdminError && (caught.status === 403 || caught.status === 401) && caught.message.startsWith("Ce compte")) {
        await signOut(); // connecté, mais sans le rôle : on ne le laisse pas connecté ici
      }
      setError(caught instanceof Error ? caught.message : "Une erreur est survenue. Réessaie.");
      setBusy(false);
    }
  }

  const errorId = error ? "admin-connexion-erreur" : undefined;
  const errorNotice = error ? (
    <p id={errorId} role="alert" className="rounded-xl bg-danger-bg px-4 py-3 text-sm text-danger">
      {error}
    </p>
  ) : null;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-page px-5 py-12">
      <div className="flex w-full max-w-[420px] flex-col gap-5 rounded-2xl border border-line bg-card p-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <Logo width={200} />
          <h1 className="font-display text-2xl font-bold">Espace administration</h1>
          <p className="text-sm leading-relaxed text-muted">Réservé à l’équipe PlugStudy.</p>
        </div>

        {step === "email" ? (
          <form onSubmit={onEmail} noValidate className="flex flex-col gap-5">
            <Field id="admin-email" label="Adresse e-mail" hint="Tu recevras un code à 6 chiffres, sans mot de passe.">
              <TextInput
                id="admin-email"
                type="email"
                autoComplete="email"
                placeholder="prenom@plugstudy.app"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                aria-describedby={errorId}
              />
            </Field>
            {errorNotice}
            <Button type="submit" disabled={busy} aria-busy={busy}>
              {busy ? "Envoi du code…" : "Recevoir mon code"}
            </Button>
          </form>
        ) : (
          <form onSubmit={onCode} noValidate className="flex flex-col gap-5">
            <p role="status" className="rounded-xl bg-pale px-4 py-3 text-sm leading-snug text-pale2">
              Si <b>{email.trim()}</b> est une adresse d’administrateur, un code à 6 chiffres vient d’y être envoyé. Il est valable 10 minutes.
            </p>
            <Field id="admin-code" label="Code à 6 chiffres">
              <TextInput
                id="admin-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                aria-describedby={errorId}
                className="text-center font-mono text-xl tracking-[0.4em]"
              />
            </Field>
            {errorNotice}
            <Button type="submit" disabled={busy || code.length !== 6} aria-busy={busy}>
              {busy ? "Connexion…" : "Se connecter"}
            </Button>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={busy || wait > 0}
                onClick={() => void sendCode()}
                className="flex min-h-11 items-center text-sm font-semibold text-deep disabled:text-muted"
              >
                {wait > 0 ? `Renvoyer le code (${wait} s)` : "Renvoyer le code"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setStep("email");
                  setError(null);
                }}
                className="flex min-h-11 items-center text-sm font-semibold text-deep"
              >
                Changer d’adresse
              </button>
            </div>
          </form>
        )}

        <p className="flex items-center justify-center gap-2 text-center text-[13px] text-muted">
          <LockIcon size={16} />
          Connexion sécurisée. Les cours des étudiants restent privés.
        </p>
      </div>
    </main>
  );
}
