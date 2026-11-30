"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ThemeToggle } from "@/components/admin/ThemeToggle";
import { Button } from "@/components/Button";
import { Field, PasswordInput, TextInput } from "@/components/Field";
import { LockIcon } from "@/components/Icons";
import { Logo } from "@/components/Logo";
import { useAuth } from "@/lib/auth-context";
import { AdminError, adminGet } from "@/lib/admin";

/** Écran 39 · Admin : connexion. Réservée à l'équipe : le serveur vérifie le rôle administrateur après la connexion. */
export default function AdminConnexionPage() {
  const router = useRouter();
  const { ready, user, signInWithEmail, signInWithGoogle, signOut } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"email" | "google" | null>(null);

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

  /** Connecte, puis demande au serveur si ce compte est administrateur : seules les adresses de la liste entrent, par n'importe quelle méthode. */
  async function connect(kind: "email" | "google", signIn: () => Promise<void>) {
    setBusy(kind);
    setError(null);
    try {
      await signIn();
      await adminGet("/admin/me");
      router.replace("/admin");
    } catch (caught) {
      if (caught instanceof AdminError && (caught.status === 403 || caught.status === 401)) {
        await signOut(); // ce compte n'est pas administrateur : on ne le laisse pas connecté ici
        setError("Ce compte n’a pas accès à l’administration.");
      } else {
        setError(caught instanceof Error ? caught.message : "Une erreur est survenue. Réessaie.");
      }
      setBusy(null);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError("Écris ton adresse e-mail et ton mot de passe.");
      return;
    }
    void connect("email", () => signInWithEmail(email.trim(), password, { sessionOnly: true }));
  }

  const errorId = error ? "admin-connexion-erreur" : undefined;

  return (
    <main className="relative flex min-h-dvh items-center justify-center bg-page px-5 py-12">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>
      <form onSubmit={onSubmit} noValidate className="flex w-full max-w-[420px] flex-col gap-5 rounded-2xl border border-line bg-card p-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <Logo width={200} />
          <h1 className="font-display text-2xl font-bold">Espace administration</h1>
          <p className="text-sm leading-relaxed text-muted">Réservé à l’équipe PlugStudy.</p>
        </div>

        <Field id="admin-email" label="Adresse e-mail">
          <TextInput
            id="admin-email"
            type="email"
            autoComplete="email"
            placeholder="Ton adresse e-mail"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-describedby={errorId}
          />
        </Field>
        <Field id="admin-mdp" label="Mot de passe">
          <PasswordInput
            id="admin-mdp"
            autoComplete="current-password"
            placeholder="Ton mot de passe"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-describedby={errorId}
          />
        </Field>

        {error ? (
          <p id={errorId} role="alert" className="rounded-xl bg-danger-bg px-4 py-3 text-sm text-danger">
            {error}
          </p>
        ) : null}

        <Button type="submit" disabled={busy !== null} aria-busy={busy === "email"}>
          {busy === "email" ? "Connexion…" : "Se connecter"}
        </Button>

        <div className="flex items-center gap-3 text-[13px] text-muted" aria-hidden="true">
          <span className="h-px flex-1 bg-line" />
          ou
          <span className="h-px flex-1 bg-line" />
        </div>
        <Button
          type="button"
          variant="secondary"
          disabled={busy !== null}
          aria-busy={busy === "google"}
          onClick={() => void connect("google", () => signInWithGoogle({ sessionOnly: true }))}
        >
          {busy === "google" ? "Ouverture de Google…" : "Continuer avec Google"}
        </Button>
        <p className="flex items-center justify-center gap-2 text-center text-[13px] text-muted">
          <LockIcon size={16} />
          Connexion sécurisée. Les cours des étudiants restent privés.
        </p>
      </form>
    </main>
  );
}
