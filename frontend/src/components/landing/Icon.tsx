import type { ReactNode } from "react";

const PATHS: Record<string, string> = {
  upload: "M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5",
  book: "M12 6c-3-3-7-3-10-2v15c4-1 7 0 10 2 3-2 6-3 10-2V4c-3-1-7-1-10 2v15",
  chart: "M3 20h18M6 16v-5m6 5V7m6 9V3",
  calendar: "M7 3v4m10-4v4M3 10h18m-14 5 3 3 5-5",
  spark: "m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5Z",
  check: "m8 12 3 3 5-6",
  file: "M6 3h8l4 4v14H6zM14 3v5h4M9 13h6m-6 4h6",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  translate: "M5 8l6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6L6 18",
  up: "M12 19V5M6 11l6-6 6 6",
};

/** Icône de la page d'accueil (décorative : le texte à côté dit la même chose). */
export function Icon({ name, className = "h-6 w-6" }: { name: keyof typeof PATHS; className?: string }): ReactNode {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      className={`${className} shrink-0 fill-none stroke-current`}
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {name === "calendar" && <rect x="3" y="5" width="18" height="16" rx="3" />}
      {name === "check" && <circle cx="12" cy="12" r="9" />}
      <path d={PATHS[name]} />
    </svg>
  );
}
