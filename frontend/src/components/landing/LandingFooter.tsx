"use client";

import Link from "next/link";
import { Logo } from "@/components/Logo";
import { useI18n } from "@/lib/i18n";
import { Icon } from "./Icon";

const heading = "mb-3 text-xs font-bold uppercase tracking-wider text-pale2";
const link =
  "inline-flex min-h-[44px] items-center text-[15px] text-muted transition hover:text-ink hover:underline hover:underline-offset-4 motion-reduce:transition-none";

/**
 * Pied de page de la page d'accueil publique : le logo et une phrase de présentation, les sections de la page, l'accès au
 * compte, puis une ligne du bas (© et retour en haut). Pas d'adresse de contact, de réseaux sociaux ni de pages légales pour
 * l'instant (l'équipe n'en a pas encore).
 */
export function LandingFooter({ items }: { items: readonly { href: string; label: string }[] }) {
  const { t } = useI18n();

  return (
    <footer className="bg-pale">
      <div className="mx-auto max-w-[1160px] px-[22px] md:px-12">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 py-14 md:grid-cols-[1.3fr_1fr_1fr] md:gap-x-10 md:py-16 lg:grid-cols-[1.6fr_1fr_1fr] lg:gap-x-16">
          <div className="col-span-2 md:col-span-1">
            <Link href="/bienvenue" aria-label={t("PlugStudy")} className="inline-block">
              <Logo width={150} />
            </Link>
            <p className="mb-0 mt-5 max-w-[300px] text-[15px] leading-7 text-muted">
              {t("PlugStudy lit tes cours et te dit quoi réviser en premier.")}
            </p>
          </div>

          <nav aria-labelledby="footer-produit">
            <h2 id="footer-produit" className={heading}>
              {t("Produit")}
            </h2>
            <ul className="m-0 flex list-none flex-col p-0">
              {items.map((item) => (
                <li key={item.href}>
                  <a href={item.href} className={link}>
                    {t(item.label)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-labelledby="footer-compte">
            <h2 id="footer-compte" className={heading}>
              {t("Compte")}
            </h2>
            <ul className="m-0 flex list-none flex-col p-0">
              <li>
                <Link href="/inscription" className={link}>
                  {t("Créer un compte")}
                </Link>
              </li>
              <li>
                <Link href="/connexion" className={link}>
                  {t("Se connecter")}
                </Link>
              </li>
            </ul>
          </nav>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-line py-5 text-[13px] text-muted">
          <p className="m-0">{t("© PlugStudy")}</p>
          <a href="#top" className="inline-flex min-h-[44px] items-center gap-2 font-semibold text-ink hover:underline hover:underline-offset-4">
            {t("Retour en haut")}
            <Icon name="up" className="h-4 w-4" />
          </a>
        </div>
      </div>
    </footer>
  );
}
