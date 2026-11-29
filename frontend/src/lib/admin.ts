"use client";

import { apiUrl } from "@/lib/api";
import { backend } from "@/lib/backend";

/**
 * Administration (écrans 39 à 44) : lecture des chiffres de la plateforme auprès du backend (`/admin/...`).
 * L'administration ne voit jamais le contenu ni le nom des fichiers : seulement la date, le format, le nombre de pages
 * et l'état de l'analyse. Écrans réservés à l'équipe, en français (pas de version anglaise).
 */

export class AdminError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

export type Unit = "rodi" | "tokens";
export type UploadState = "processing" | "analysed" | "error";
export type UserStatus = "actif" | "inactif" | "nouveau";

export interface UploadRow {
  at: number;
  initials: string;
  name: string;
  email: string;
  university: string;
  format: string;
  pages: number | null;
  status: UploadState;
}

export interface Usage {
  unit: Unit;
  used: number;
  xof: number | null;
  balance: number | null;
  daysLeft: number | null;
}

export interface DayPoint {
  date: string;
  value: number;
}

export interface Overview {
  days: number;
  registered: number;
  registeredWeek: number;
  active7: number;
  activePct: number;
  uploads: number;
  uploadsWeek: number;
  uploadsPerStudent: number;
  errorPct: number;
  errorCount: number;
  usage: Usage;
  signupsByDay: DayPoint[];
  uploadsByDay: DayPoint[];
  byUniversity: { name: string; count: number }[];
  byLevel: { name: string; count: number }[];
  latestUploads: UploadRow[];
}

export interface UserRow {
  uid: string;
  name: string;
  email: string;
  initials: string;
  university: string;
  filiere: string;
  niveau: string;
  level: string;
  createdAt: number;
  lastActivity: number;
  courses: number;
  quizzes: number;
  status: UserStatus;
}

export interface UsersPage {
  total: number;
  registered: number;
  page: number;
  size: number;
  universities: string[];
  levels: string[];
  users: UserRow[];
}

export interface StudentDetail extends UserRow {
  coursesErrors: number;
  quizAveragePct: number | null;
  progressPct: number;
  assistantQuestions: number;
  usage: { unit: Unit; used: number };
  coursesByWeek: { label: string; value: number }[];
  byActivity: { activity: "analysis" | "assistant"; value: number }[];
  uploads: UploadRow[];
}

export interface UploadsReport {
  days: number;
  uploads: number;
  uploadsWeek: number;
  authors: number;
  authorsPct: number;
  perAuthor: number;
  errorPct: number;
  errorCount: number;
  registered: number;
  byCount: { name: string; count: number }[];
  byFormat: { name: string; count: number }[];
  byState: { name: UploadState; count: number }[];
  errorCauses: { name: string; count: number }[];
  ranking: { initials: string; name: string; email: string; university: string; uploads: number; lastUpload: number; errors: number }[];
}

export interface RodiReport extends Usage {
  days: number;
  perActiveStudent: number;
  perCourse: number;
  perMessage: number;
  byDay: DayPoint[];
  byActivity: { activity: "extraction" | "summary_quiz" | "embeddings" | "assistant"; value: number }[];
  analysisTotal: number;
  students: { initials: string; name: string; email: string; university: string; analysis: number; assistant: number; total: number }[];
}

export type Params = Record<string, string | number | undefined>;

function url(path: string, params: Params = {}): string {
  const query = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== "")
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join("&");
  return `${apiUrl()}${path}${query ? `?${query}` : ""}`;
}

async function request(path: string, params?: Params): Promise<Response> {
  if (!apiUrl()) throw new AdminError(0, "Le serveur n’est pas branché : l’administration a besoin du backend.");
  const token = await backend.getIdToken();
  if (!token) throw new AdminError(401, "Connexion requise.");
  let response: Response;
  try {
    response = await fetch(url(path, params), { headers: { Authorization: `Bearer ${token}` } });
  } catch {
    throw new AdminError(0, "Impossible de joindre le serveur. Vérifie ta connexion.");
  }
  if (!response.ok) {
    const message =
      response.status === 401
        ? "Ta session a expiré. Connecte-toi de nouveau."
        : response.status === 403
          ? "Ce compte n’a pas accès à l’administration."
          : response.status === 404
            ? "Introuvable."
            : "Le serveur n’a pas pu répondre. Réessaie dans un instant.";
    throw new AdminError(response.status, message);
  }
  return response;
}

/** Réponse d'une route de connexion (sans jeton) : le message du serveur, sinon un texte selon le code. */
async function plainError(response: Response): Promise<AdminError> {
  let detail = "";
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body.detail === "string" && body.detail.length < 200) detail = body.detail;
  } catch {
    // pas de JSON : on garde le texte par défaut
  }
  const fallback = response.status === 429 ? "Trop de demandes. Réessaie dans un moment." : "Le serveur n’a pas pu répondre. Réessaie dans un instant.";
  return new AdminError(response.status, detail || fallback);
}

async function post(path: string, body: unknown): Promise<Response> {
  if (!apiUrl()) throw new AdminError(0, "Le serveur n’est pas branché : l’administration a besoin du backend.");
  let response: Response;
  try {
    response = await fetch(`${apiUrl()}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new AdminError(0, "Impossible de joindre le serveur. Vérifie ta connexion.");
  }
  if (!response.ok) throw await plainError(response);
  return response;
}

/** Demande l'envoi du code à 6 chiffres. Le serveur répond pareil pour toute adresse : on ne sait pas si elle est administrateur. */
export async function requestAdminCode(email: string): Promise<void> {
  await post("/admin/auth/code", { email });
}

/** Échange le code reçu par e-mail contre un jeton de connexion. */
export async function verifyAdminCode(email: string, code: string): Promise<string> {
  const data = (await (await post("/admin/auth/verify", { email, code })).json()) as { token?: unknown };
  if (typeof data.token !== "string") throw new AdminError(0, "Le serveur n’a pas pu répondre. Réessaie dans un instant.");
  return data.token;
}

export async function adminGet<T>(path: string, params?: Params): Promise<T> {
  return (await request(path, params)).json() as Promise<T>;
}

/** Télécharge un export CSV (le jeton est envoyé : un simple lien ne le ferait pas). */
export async function downloadCsv(path: string, params: Params | undefined, filename: string): Promise<void> {
  const blob = await (await request(path, params)).blob();
  saveBlob(blob, filename);
}

export function saveBlob(blob: Blob, filename: string): void {
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(href);
}

/** CSV (séparateur « ; », UTF-8 avec BOM : s'ouvre correctement dans Excel). */
export function toCsv(rows: (string | number)[][]): Blob {
  const text = rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";")).join("\r\n");
  return new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" });
}

// ---------------------------------------------------------------- affichage

const NUMBER = new Intl.NumberFormat("fr-FR");

export const fmt = (value: number): string => NUMBER.format(Math.round(value * 10) / 10);
/** Nombre court au-dessus d'une barre : 6120 devient « 6,1 k ». */
export const fmtCompact = (value: number): string => (Math.abs(value) >= 1000 ? `${(value / 1000).toFixed(1).replace(".", ",")} k` : fmt(value));
export const fmtPct = (value: number): string => `${fmt(value)} %`.replace(".", ",");

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

export function fmtDate(ms: number): string {
  if (!ms) return "—";
  const date = new Date(ms);
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function fmtShortDate(ms: number): string {
  const date = new Date(ms);
  return `${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

export function fmtTime(ms: number): string {
  const date = new Date(ms);
  return `${date.getHours()}:${String(date.getMinutes()).padStart(2, "0")}`;
}

/** « aujourd'hui 8:02 », « hier », « il y a 9 jours ». */
export function fmtRelative(ms: number, now: number = Date.now()): string {
  if (!ms) return "—";
  const start = (value: number) => new Date(new Date(value).setHours(0, 0, 0, 0)).getTime();
  const days = Math.round((start(now) - start(ms)) / 86_400_000);
  if (days <= 0) return `aujourd’hui ${fmtTime(ms)}`;
  if (days === 1) return "hier";
  if (days === 2) return "avant-hier";
  return `il y a ${days} jours`;
}

export const STATE_LABEL: Record<UploadState, string> = { processing: "En cours", analysed: "Analysé", error: "Erreur" };
export const STATUS_LABEL: Record<UserStatus, string> = { actif: "Actif", inactif: "Inactif", nouveau: "Nouveau" };
export const ACTIVITY_LABEL = {
  extraction: "Extraction des notions",
  summary_quiz: "Résumé et quiz",
  embeddings: "Embeddings",
  assistant: "Assistant",
  analysis: "Analyse des cours",
} as const;

/** Libellé de l'unité de consommation : « RODI » quand le tarif est connu, sinon « jetons ». */
export const unitName = (unit: Unit): string => (unit === "rodi" ? "RODI" : "jetons");
