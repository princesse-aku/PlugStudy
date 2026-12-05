"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BarsIcon, BookIcon, CalendarIcon, HomeIcon, LogoutIcon, PlusIcon, UserIcon } from "@/components/Icons";
import { Logo } from "@/components/Logo";
import { useAuth } from "@/lib/auth-context";
import { features } from "@/lib/features";
import { useI18n } from "@/lib/i18n";

function initials(name: string | null, email: string | null): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length > 0) return words.slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join("");
  return (email ?? "?").charAt(0).toUpperCase();
}

export type NavItem = "accueil" | "cours" | "planning" | "suivi" | "profil";

const ALL_ITEMS: { id: NavItem; label: string; href: string; Icon: typeof HomeIcon }[] = [
  { id: "accueil", label: "Accueil", href: "/accueil", Icon: HomeIcon },
  { id: "cours", label: "Cours", href: "/cours", Icon: BookIcon },
  { id: "planning", label: "Planning", href: "/planning", Icon: CalendarIcon },
  { id: "suivi", label: "Suivi", href: "/suivi", Icon: BarsIcon },
  { id: "profil", label: "Profil", href: "/profil", Icon: UserIcon },
];

/** Les entrées visibles : Planning et Suivi sont cachés dans le MVP (voir lib/features.ts). */
export const NAV_ITEMS = ALL_ITEMS.filter((item) =>
  item.id === "planning" ? features.planning : item.id === "suivi" ? features.suivi : true
);

/**
 * Barre latérale (tablette et ordinateur) : le logo, les rubriques et « Ajouter un cours ». Réduite aux icônes sur
 * tablette (768 à 1023 px), avec les noms à partir de 1024 px. Elle reste en place quand la page défile.
 */
export function Sidebar({ active, expanded }: { active: NavItem; expanded: boolean }) {
  const { t } = useI18n();
  const { user, signOut } = useAuth();
  const router = useRouter();
  return (
    <aside
      className={`sticky top-0 flex h-dvh shrink-0 flex-col gap-4 border-r border-line bg-card py-6 ${
        expanded ? "w-[248px] px-4" : "w-[84px] items-center px-3"
      }`}
    >
      <Link href="/accueil" aria-label={t("PlugStudy")} className={expanded ? "px-2" : ""}>
        {expanded ? <Logo width={150} /> : <Image src="/icon-192.png" alt="" width={44} height={44} priority className="h-11 w-11 rounded-xl" />}
      </Link>

      <nav aria-label={t("Navigation principale")} className="flex flex-1 flex-col gap-1.5">
        {NAV_ITEMS.map(({ id, label, href, Icon }) => {
          const on = id === active;
          return (
            <Link
              key={id}
              href={href}
              aria-current={on ? "page" : undefined}
              aria-label={expanded ? undefined : t(label)}
              title={expanded ? undefined : t(label)}
              className={`relative flex min-h-12 items-center rounded-xl transition ${
                expanded ? "gap-3 px-3" : "justify-center px-3"
              } ${on ? "bg-accent font-bold text-on-accent hover:bg-accent-hover" : "font-medium text-muted hover:bg-pale hover:text-ink"}`}
            >
              <Icon />
              {expanded ? <span className="text-[15px]">{t(label)}</span> : null}
            </Link>
          );
        })}
      </nav>

      <Link
        href="/cours/ajouter"
        aria-label={expanded ? undefined : t("Ajouter un cours")}
        title={expanded ? undefined : t("Ajouter un cours")}
        className={`flex min-h-12 items-center justify-center gap-2 bg-accent font-bold text-on-accent shadow-sm hover:bg-accent-hover ${
          expanded ? "rounded-full px-5 text-[15px]" : "h-12 w-12 rounded-full"
        }`}
      >
        <PlusIcon size={expanded ? 20 : 24} />
        {expanded ? t("Ajouter un cours") : null}
      </Link>

      <div className="flex flex-col gap-1 rounded-xl border border-line p-2">
        <Link
          href="/profil"
          aria-label={expanded ? undefined : t("Profil")}
          title={expanded ? undefined : t("Profil")}
          className={`flex items-center gap-3 rounded-lg p-0.5 hover:bg-pale ${expanded ? "" : "justify-center"}`}
        >
          <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-pale font-display text-sm font-bold text-pale2">
            {initials(user?.displayName ?? null, user?.email ?? null)}
          </span>
          {expanded ? (
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-bold text-ink">{user?.displayName ?? t("Ton profil")}</span>
              <span className="truncate text-xs text-muted">{user?.email}</span>
            </span>
          ) : null}
        </Link>
        <button
          type="button"
          aria-label={expanded ? undefined : t("Se déconnecter")}
          title={expanded ? undefined : t("Se déconnecter")}
          onClick={async () => {
            await signOut();
            router.replace("/connexion");
          }}
          className={`flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-danger hover:bg-danger-bg ${expanded ? "" : "justify-center"}`}
        >
          <LogoutIcon size={18} />
          {expanded ? t("Se déconnecter") : null}
        </button>
      </div>
    </aside>
  );
}
