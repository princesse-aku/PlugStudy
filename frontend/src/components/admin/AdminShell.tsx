"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { ThemeToggle } from "@/components/admin/ThemeToggle";
import { LogoutIcon } from "@/components/Icons";
import { useAuth } from "@/lib/auth-context";
import { useAdminAccess } from "@/lib/admin-access";

type Section = "vue" | "utilisateurs" | "uploads" | "rodi";

const icon = {
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

const NAV: { id: Section; href: string; label: string; icon: ReactNode }[] = [
  {
    id: "vue",
    href: "/admin",
    label: "Vue d’ensemble",
    icon: (
      <svg {...icon}>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </svg>
    ),
  },
  {
    id: "utilisateurs",
    href: "/admin/utilisateurs",
    label: "Utilisateurs",
    icon: (
      <svg {...icon}>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20C2.5 15.5 6 14 9 14C12 14 15.5 15.5 15.5 20" />
        <circle cx="17" cy="9" r="2.8" />
        <path d="M17 14C19.5 14 21.5 15.5 21.5 19" />
      </svg>
    ),
  },
  {
    id: "uploads",
    href: "/admin/uploads",
    label: "Uploads",
    icon: (
      <svg {...icon}>
        <path d="M12 16V5M7 10L12 5L17 10" />
        <path d="M4 17V20H20V17" />
      </svg>
    ),
  },
  {
    id: "rodi",
    href: "/admin/rodi",
    label: "Consommation RODI",
    icon: (
      <svg {...icon}>
        <ellipse cx="12" cy="6" rx="7" ry="3" />
        <path d="M5 6V12C5 13.7 8.1 15 12 15C15.9 15 19 13.7 19 12V6" />
        <path d="M5 12V18C5 19.7 8.1 21 12 21C15.9 21 19 19.7 19 18V12" />
      </svg>
    ),
  },
];

function initialsOf(name: string): string {
  return name
    .replace(/@.*/, "")
    .split(/[\s.-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");
}

/** Cadre des écrans 40 à 44 : menu à gauche, titre et actions en haut. Réservé aux administrateurs. */
export function AdminShell({
  active,
  title,
  subtitle,
  actions,
  back,
  children,
}: {
  active: Section;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  back?: { href: string; label: string };
  children: ReactNode;
}) {
  const router = useRouter();
  const { ready, user, signOut: signOutOf } = useAuth();
  const { access, name, role, message } = useAdminAccess();

  useEffect(() => {
    if (ready && !user) router.replace("/admin/connexion");
  }, [ready, user, router]);

  const signOut = async () => {
    await signOutOf();
    router.replace("/admin/connexion");
  };

  if (access === "checking") {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-page">
        <p role="status" className="text-sm text-muted">
          Vérification de l’accès…
        </p>
      </main>
    );
  }

  if (access !== "ok") {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-page px-5">
        <section role="alert" className="flex w-full max-w-md flex-col gap-3 rounded-2xl border border-line bg-card p-6">
          <h1 className="font-display text-xl font-bold">{access === "denied" ? "Accès réservé à l’équipe" : "Administration indisponible"}</h1>
          <p className="text-[15px] leading-relaxed text-muted">{message}</p>
          <button
            type="button"
            onClick={() => void signOut()}
            className="mt-1 flex min-h-12 items-center justify-center rounded-[14px] border-2 border-accent bg-card px-4 font-semibold text-deep hover:bg-pale"
          >
            Se déconnecter
          </button>
        </section>
      </main>
    );
  }

  return (
    <div className="min-h-dvh bg-page text-ink md:flex">
      <aside className="flex flex-col gap-4 border-b border-line bg-card px-4 py-4 md:sticky md:top-0 md:h-dvh md:w-64 md:shrink-0 md:gap-6 md:border-b-0 md:border-r md:py-6">
        <div className="flex items-center gap-3 px-1">
          <Image src="/icon-192.png" alt="" width={40} height={40} className="rounded-[10px]" />
          <div className="flex flex-col">
            <span className="font-display text-lg font-bold leading-tight">PlugStudy</span>
            <span className="text-xs font-semibold uppercase tracking-[0.06em] text-muted">Administration</span>
          </div>
        </div>
        <nav aria-label="Administration" className="flex gap-1 overflow-x-auto md:flex-col">
          {NAV.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              aria-current={item.id === active ? "page" : undefined}
              className={`flex min-h-11 shrink-0 items-center gap-3 rounded-xl px-3 text-[15px] ${
                item.id === active ? "bg-pale font-bold text-pale2" : "font-medium text-ink hover:bg-pale"
              }`}
            >
              {item.icon}
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto flex items-center gap-3 rounded-xl border border-line p-3">
          <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-pale text-sm font-bold text-pale2">
            {initialsOf(name) || "A"}
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-semibold">{name}</span>
            <span className="text-xs text-muted">{role === "super" ? "Super administrateur" : "Administrateur"}</span>
          </div>
          <button type="button" onClick={() => void signOut()} aria-label="Se déconnecter" title="Se déconnecter" className="flex h-11 w-11 shrink-0 items-center justify-center text-muted hover:text-ink">
            <LogoutIcon size={20} />
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8">
        <div className="mx-auto flex max-w-[1120px] flex-col gap-6">
          {back ? (
            <Link href={back.href} className="flex min-h-11 items-center self-start text-sm font-semibold text-deep">
              ← {back.label}
            </Link>
          ) : null}
          <header className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h1 className="font-display text-[28px] font-bold leading-tight">{title}</h1>
              {subtitle ? <p className="text-[15px] text-muted">{subtitle}</p> : null}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {actions}
              <ThemeToggle />
            </div>
          </header>
          {children}
        </div>
      </main>
    </div>
  );
}
