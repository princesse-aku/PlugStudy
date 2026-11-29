"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/Button";
import { Field, TextInput } from "@/components/Field";
import { LockIcon } from "@/components/Icons";
import { Logo } from "@/components/Logo";
import { useAuth } from "@/lib/auth-context";
import { AdminError, adminGet } from "@/lib/admin";

const RESEND_SECONDS = 60;
/** L'adresse écrite pour recevoir le lien : retrouvée quand on l'ouvre sur le même appareil. */
const EMAIL_KEY = "plugstudy:admin:email";

function remembered(): string {
  try {
    return window.localStorage.getItem(EMAIL_KEY) ?? "";
  } catch {
    return "";
  }
}

function remember(email: string | null) {
  try {
    if (email) window.localStorage.setItem(EMAIL_KEY, email);
    else window.localStorage.removeItem(EMAIL_KEY);
  } catch {
    // stockage bloqué : on redemandera l'adresse
  }
}

/**
 * Écran 39 · Admin : connexion, réservée à l'équipe. Sans mot de passe : l'administrateur écrit son adresse e-mail, reçoit un
 * lien de connexion (envoyé par Firebase) et l'ouvre. Le rôle administrateur est vérifié par le serveur à chaque appel.
 * (Le design montre un mot de passe : remplacé par le lien, sur demande de l'équipe.)
 */
export default function AdminConnexionPage() {
  const router = useRouter();
  const { ready, user, sendSignInLink, isSignInLink, signInWithLink, signOut } = useAuth();
  // « email » : écrire son adresse ; « sent » : lien envoyé ; « finish » : lien ouvert, adresse à confirmer ; « signing » : connexion en cours.
  const [step, setStep] = useState<"email" | "sent" | "finish" | "signing">("email");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const started = useRef(false);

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

  async function finish(address: string) {
    setStep("signing");
    setError(null);
    try {
      await signInWithLink(address, window.location.href);
      remember(null);
      await adminGet("/admin/me");
      router.replace("/admin");
    } catch (caught) {
      if (caught instanceof AdminError && (caught.status === 403 || caught.status === 401)) {
        await signOut(); // connecté, mais sans le rôle administrateur : on ne le laisse pas connecté ici
      }
      setError(caught instanceof Error ? caught.message : "Une erreur est survenue. Réessaie.");
      setStep(caught instanceof AdminError ? "email" : "finish");
    }
  }

  // Arrivée par le lien reçu par e-mail : on termine la connexion avec l'adresse gardée, ou on la redemande (autre appareil).
  useEffect(() => {
    if (!ready || started.current || !isSignInLink(window.location.href)) return;
    started.current = true;
    const address = remembered();
    if (address) {
      setEmail(address);
      void finish(address);
    } else {
      setStep("finish");
    }
    // `finish` ne change pas la logique : seule la première arrivée sur la page compte.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // Compte à rebours avant de pouvoir redemander un lien.
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function sendLink(): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      await sendSignInLink(email.trim(), `${window.location.origin}/admin/connexion`);
      remember(email.trim());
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
    if (await sendLink()) setStep("sent");
  }

  async function onFinish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError("Écris l’adresse e-mail à laquelle le lien a été envoyé.");
      return;
    }
    await finish(email.trim());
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
            <Field id="admin-email" label="Adresse e-mail" hint="Tu recevras un lien de connexion, sans mot de passe.">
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
              {busy ? "Envoi du lien…" : "Recevoir mon lien"}
            </Button>
          </form>
        ) : null}

        {step === "sent" ? (
          <div className="flex flex-col gap-5">
            <p role="status" className="rounded-xl bg-pale px-4 py-3 text-sm leading-snug text-pale2">
              Un lien de connexion vient d’être envoyé à <b>{email.trim()}</b>. Ouvre-le <b>sur cet appareil</b> pour te connecter. Pense à regarder
              les courriers indésirables.
            </p>
            {errorNotice}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={busy || wait > 0}
                onClick={() => void sendLink()}
                className="flex min-h-11 items-center text-sm font-semibold text-deep disabled:text-muted"
              >
                {wait > 0 ? `Renvoyer le lien (${wait} s)` : "Renvoyer le lien"}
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
          </div>
        ) : null}

        {step === "finish" ? (
          <form onSubmit={onFinish} noValidate className="flex flex-col gap-5">
            <p role="status" className="rounded-xl bg-pale px-4 py-3 text-sm leading-snug text-pale2">
              Pour terminer, confirme l’adresse e-mail à laquelle le lien a été envoyé.
            </p>
            <Field id="admin-email-confirm" label="Adresse e-mail">
              <TextInput
                id="admin-email-confirm"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                aria-describedby={errorId}
              />
            </Field>
            {errorNotice}
            <Button type="submit">Se connecter</Button>
          </form>
        ) : null}

        {step === "signing" ? (
          <p role="status" className="rounded-xl bg-pale px-4 py-3 text-center text-sm text-pale2">
            Connexion en cours…
          </p>
        ) : null}

        <p className="flex items-center justify-center gap-2 text-center text-[13px] text-muted">
          <LockIcon size={16} />
          Connexion sécurisée. Les cours des étudiants restent privés.
        </p>
      </div>
    </main>
  );
}
