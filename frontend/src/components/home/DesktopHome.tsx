"use client";

import Link from "next/link";
import type { ComponentType } from "react";
import { ProgressBar } from "@/components/CourseCard";
import { BarsIcon, BookIcon, CalendarIcon, CheckIcon, ChevronRightIcon, HalfCircleIcon } from "@/components/Icons";
import { InstallBanner } from "@/components/InstallBanner";
import { ThemeToggle } from "@/components/ThemeToggle";
import { LanguageMenu } from "@/components/landing/LanguageMenu";
import { features } from "@/lib/features";
import { useI18n } from "@/lib/i18n";
import { isDone } from "@/lib/courses";
import { agenda, daysBetween, durationLabel, entriesOn, sessionTitle, todayISO } from "@/lib/planning";
import { relativeTime, shortDate } from "@/lib/time";
import type { Course, Plan } from "@/lib/types";

export interface HomeActivity {
  key: string;
  at: number;
  title: string;
  detail: string;
  Icon: ComponentType<{ size?: number }>;
}

interface DesktopHomeProps {
  name: string;
  courses: Course[];
  /** Cours à reprendre, du plus prioritaire au moins prioritaire. */
  resume: Course[];
  progress: number;
  quizCount: number;
  activity: HomeActivity[];
  plans: Plan[];
}

/** Anneau de progression sur le fond vert profond de la bannière (blanc et jaune, pas les couleurs des cartes). */
function HeroRing({ value, label, caption }: { value: number; label: string; caption: string }) {
  const size = 176;
  const stroke = 14;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={center} cy={center} r={radius} fill="none" strokeWidth={stroke} className="stroke-on-accent opacity-25" />
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${(circumference * Math.min(100, Math.max(0, value))) / 100} ${circumference}`}
          transform={`rotate(-90 ${center} ${center})`}
          className="stroke-spark"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-[38px] font-bold leading-none">{value} %</span>
        <span className="mt-1 text-xs font-semibold uppercase tracking-wider opacity-80">{caption}</span>
      </div>
    </div>
  );
}

function StatCard({
  Icon,
  tone,
  value,
  label,
  children,
}: {
  Icon: ComponentType<{ size?: number }>;
  tone: string;
  value: string;
  label: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-line bg-card p-5">
      <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${tone}`}>
        <Icon size={26} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="font-display text-[30px] font-bold leading-none">{value}</div>
        <div className="mt-1.5 text-sm text-muted">{label}</div>
        {children ? <div className="mt-2.5">{children}</div> : null}
      </div>
    </div>
  );
}

/**
 * Accueil de l'étudiant sur tablette et ordinateur : une bannière « reprendre » avec le cours en vedette, trois statistiques,
 * les cours en cartes, la session du jour du planning et l'activité récente en frise. Même données que l'accueil du téléphone.
 */
export function DesktopHome({ name, courses, resume, progress, quizCount, activity, plans }: DesktopHomeProps) {
  const { t, lang } = useI18n();
  const today = todayISO();
  const focus = resume[0] ?? courses.find((course) => course.status === "ready") ?? courses[0];
  const days = focus?.examDate ? daysBetween(today, focus.examDate) : null;
  const examLabel =
    days === null || days < 0
      ? null
      : days === 0
        ? t("Examen aujourd’hui")
        : days === 1
          ? t("Examen demain")
          : t("Examen dans {n} jours", { n: days });
  const todaySessions = features.planning ? entriesOn(agenda(plans), today) : [];

  return (
    <div className="flex flex-col gap-6 px-8 pb-4 pt-8">
      <section aria-labelledby="accueil-titre" className="relative overflow-hidden rounded-[28px] bg-deep p-10 text-on-accent">
        <div aria-hidden="true" className="pointer-events-none absolute -right-28 -top-28 h-[420px] w-[420px] rounded-full border-[44px] border-on-accent opacity-10" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 left-[38%] h-[300px] w-[300px] rounded-full border-[30px] border-on-accent opacity-10" />
        <div className="absolute right-6 top-6 z-10 flex items-center gap-2 rounded-full bg-card">
          <LanguageMenu />
          <ThemeToggle />
        </div>
        <div className="relative flex items-center justify-between gap-10">
          <div className="min-w-0 max-w-[560px]">
            <h1 id="accueil-titre" className="font-display text-[34px] font-bold leading-tight">
              {t("Bonjour, {name}", { name })}
            </h1>
            <p className="mt-1 text-base opacity-80">{t("Voici où tu en es.")}</p>

            {focus ? (
              <div className="mt-7 flex flex-col gap-3">
                <span className="inline-flex w-fit items-center rounded-full bg-spark px-3 py-1 text-xs font-bold uppercase tracking-wider text-black">
                  {t("Commence par ça")}
                </span>
                <p className="font-display text-[28px] font-bold leading-snug">{focus.name}</p>
                <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[15px]">
                  <span className="opacity-80">
                    {focus.lastStudiedAt ? t("Révisé {when}", { when: relativeTime(focus.lastStudiedAt, Date.now(), lang) }) : t("Pas encore révisé")}
                  </span>
                  {examLabel ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-on-accent px-3 py-1 text-[13px] font-semibold text-deep">
                      <CalendarIcon size={16} />
                      {examLabel}
                    </span>
                  ) : null}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <Link
                    href={`/cours/${focus.id}/seance`}
                    className="inline-flex min-h-12 items-center gap-2 rounded-full bg-card px-6 text-[15px] font-bold text-ink transition hover:-translate-y-0.5 motion-reduce:transition-none"
                  >
                    {t("Reprendre la séance")}
                    <ChevronRightIcon size={18} />
                  </Link>
                  <Link
                    href={`/cours/${focus.id}`}
                    className="inline-flex min-h-12 items-center rounded-full border-2 border-on-accent px-6 text-[15px] font-semibold hover:opacity-80"
                  >
                    {t("Voir le cours")}
                  </Link>
                </div>
              </div>
            ) : null}
          </div>
          {focus ? <HeroRing value={focus.progress} label={t("Progression de {name}", { name: focus.name })} caption={t("Progression")} /> : null}
        </div>
      </section>

      <InstallBanner />

      <div className="grid grid-cols-3 gap-5">
        <StatCard Icon={BookIcon} tone="bg-pale text-pale2" value={String(courses.length)} label={t("Cours")} />
        <StatCard Icon={CheckIcon} tone="bg-spark text-black" value={String(quizCount)} label={t("Quiz faits")} />
        <StatCard Icon={BarsIcon} tone="bg-accent text-on-accent" value={`${progress} %`} label={t("Progression globale")}>
          <ProgressBar value={progress} label={t("Progression globale")} />
        </StatCard>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1.55fr_1fr]">
        <section aria-labelledby="mes-cours" className="flex flex-col gap-4">
          <div className="flex items-baseline justify-between">
            <h2 id="mes-cours" className="font-display text-xl font-bold">
              {t("Mes cours")}
            </h2>
            <Link href="/cours" className="flex min-h-11 items-center text-sm font-semibold text-deep hover:underline">
              {t("Voir tout")}
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {courses.slice(0, 4).map((course) => {
              const done = isDone(course);
              const detail =
                course.status === "preparing"
                  ? t("Préparation en cours…")
                  : done
                    ? t("Tout révisé")
                    : course.examDate
                      ? t("Examen : {date}", { date: shortDate(course.examDate, lang) })
                      : t("Pas de date d’examen");
              return (
                <Link
                  key={course.id}
                  href={`/cours/${course.id}`}
                  className="group flex flex-col gap-4 rounded-2xl border border-line bg-card p-5 text-ink transition hover:-translate-y-0.5 hover:border-accent hover:shadow-md motion-reduce:transition-none"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-pale text-pale2">
                      <BookIcon />
                    </span>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-[5px] text-[13px] font-semibold ${
                        course.status === "error" ? "bg-danger-bg text-danger" : done ? "bg-accent text-on-accent" : "bg-pale text-pale2"
                      }`}
                    >
                      {done || course.status === "error" ? null : <HalfCircleIcon />}
                      {done ? <CheckIcon size={14} /> : null}
                      {course.status === "error" ? t("À refaire") : done ? t("Terminé") : t("En cours")}
                    </span>
                  </div>
                  <div>
                    <h3 className="font-display text-[17px] font-bold leading-snug">{course.name}</h3>
                    <p className="mt-0.5 text-[13px] text-muted">{detail}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex-1">
                      <ProgressBar value={course.progress} label={t("Progression de {name}", { name: course.name })} />
                    </div>
                    <span className="text-sm font-bold text-pale2">{course.progress} %</span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        <div className="flex flex-col gap-6">
          {features.planning ? (
            <section aria-labelledby="aujourdhui" className="rounded-2xl border border-line bg-card p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 id="aujourdhui" className="font-display text-lg font-bold">
                  {t("Aujourd’hui")}
                </h2>
                <Link href="/planning" className="flex min-h-11 items-center text-sm font-semibold text-deep hover:underline">
                  {t("Planning")}
                </Link>
              </div>
              {todaySessions.length > 0 ? (
                <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
                  {todaySessions.map((entry) => (
                    <li key={`${entry.plan.courseId}:${entry.index}`} className="flex items-center gap-3 rounded-xl bg-pale px-3.5 py-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-card text-pale2">
                        {entry.session.done ? <CheckIcon size={20} /> : <CalendarIcon size={20} />}
                      </span>
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate text-[15px] font-semibold text-pale2">{sessionTitle(entry.session, lang)}</span>
                        <span className="truncate text-[13px] text-muted">
                          {entry.plan.courseName} · {durationLabel(entry.session.minutes)}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : plans.length > 0 ? (
                <p className="m-0 rounded-xl bg-pale px-3.5 py-3 text-[15px] text-pale2">{t("Pas de session")}</p>
              ) : (
                <Link
                  href="/planning/reglages"
                  className="flex min-h-12 items-center justify-center rounded-xl border-2 border-dashed border-line text-[15px] font-semibold text-deep hover:border-accent"
                >
                  {t("Créer mon planning")}
                </Link>
              )}
            </section>
          ) : null}

          <section aria-labelledby="activite" className="rounded-2xl border border-line bg-card p-5">
            <h2 id="activite" className="mb-4 font-display text-lg font-bold">
              {t("Activité récente")}
            </h2>
            <ol className="relative m-0 flex list-none flex-col gap-5 p-0">
              <span aria-hidden="true" className="absolute bottom-5 left-5 top-5 w-px -translate-x-1/2 bg-line" />
              {activity.map((item) => (
                <li key={item.key} className="relative flex items-center gap-3">
                  <span className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-pale text-pale2">
                    <item.Icon size={20} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[15px] font-semibold">{item.title}</span>
                    <span className="truncate text-[13px] text-muted">{item.detail}</span>
                  </span>
                  <span className="whitespace-nowrap text-xs text-muted">{relativeTime(item.at, Date.now(), lang)}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
