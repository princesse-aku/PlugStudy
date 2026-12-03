"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { Screen } from "@/components/Screen";
import { destinationFor, useAuth } from "@/lib/auth-context";
import { useI18n } from "@/lib/i18n";

/**
 * Écran 1 · Animation d'ouverture, jouée **juste après la connexion** : le logo seul pendant 1,8 s, puis l'étudiant va là où il
 * en est (accueil, onboarding ou vérification de l'e-mail). Un toucher passe directement à la suite. Sans étudiant connecté,
 * on revient à la page d'accueil publique (`/`).
 */
export default function OuverturePage() {
  const router = useRouter();
  const { t } = useI18n();
  const { ready, user, profile } = useAuth();
  const [animationDone, setAnimationDone] = useState(false);
  const target = user ? destinationFor(user, profile) : "/";

  useEffect(() => {
    const timer = setTimeout(() => setAnimationDone(true), 1800);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (ready && animationDone) router.replace(target);
  }, [ready, animationDone, target, router]);

  return (
    <Screen tone="white">
      <Link href={target} aria-label={t("Continuer")} className="flex min-h-dvh flex-1 items-center justify-center overflow-hidden">
        <Logo width={300} className="animate-pop" />
      </Link>
    </Screen>
  );
}
