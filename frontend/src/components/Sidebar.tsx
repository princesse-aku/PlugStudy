"use client";

import Image from "next/image";
import Link from "next/link";
import { BarsIcon, BookIcon, CalendarIcon, HomeIcon, PlusIcon, UserIcon } from "@/components/Icons";
import { Logo } from "@/components/Logo";
import { features } from "@/lib/features";
import { useI18n } from "@/lib/i18n";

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
  return (
    <aside
      className={`sticky top-0 flex h-dvh shrink-0 flex-col gap-6 border-r border-line bg-card py-6 ${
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
              className={`flex min-h-12 items-center rounded-xl transition hover:bg-pale ${
                expanded ? "gap-3 px-3" : "justify-center px-3"
              } ${on ? "bg-pale font-bold text-pale2" : "font-medium text-muted hover:text-ink"}`}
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
    </aside>
  );
}
