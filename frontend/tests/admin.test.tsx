import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { router } from "./setup";
import { AuthProvider } from "@/lib/auth-context";
import { AdminAccessProvider } from "@/lib/admin-access";
import { backend } from "@/lib/backend";
import AdminConnexionPage from "@/app/admin/connexion/page";
import AdminVuePage from "@/app/admin/page";
import AdminUtilisateursPage from "@/app/admin/utilisateurs/page";
import AdminEtudiantPage from "@/app/admin/utilisateurs/[id]/page";
import AdminUploadsPage from "@/app/admin/uploads/page";
import AdminRodiPage from "@/app/admin/rodi/page";
import { fmt, fmtRelative, toCsv } from "@/lib/admin";

vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/admin",
  useParams: () => ({ id: "u1" }),
  useSearchParams: () => new URLSearchParams(),
}));

const NOW = Date.now();
const day = (n: number) => new Date(NOW - n * 86_400_000).toISOString().slice(0, 10);
const series = (n = 14) => Array.from({ length: n }, (_, i) => ({ date: day(n - 1 - i), value: i % 4 }));

const upload = (over = {}) => ({ at: NOW - 3_600_000, initials: "HD", name: "Honorat Dossou", email: "honorat@exemple.com", university: "UAC", format: "PDF", pages: 48, status: "analysed", ...over });
const row = (over = {}) => ({
  uid: "u1", name: "Honorat Dossou", email: "honorat@exemple.com", initials: "HD", university: "UAC", filiere: "Informatique", niveau: "Licence 1", level: "L1",
  createdAt: NOW - 60 * 86_400_000, lastActivity: NOW - 600_000, courses: 12, quizzes: 8, status: "actif", ...over,
});

const OVERVIEW = {
  days: 7, registered: 1248, registeredWeek: 86, active7: 412, activePct: 33, uploads: 312, uploadsWeek: 312, uploadsPerStudent: 0.3, errorPct: 6.2, errorCount: 19,
  usage: { unit: "rodi", used: 48080, xof: 48080, balance: 612300, daysLeft: 92 }, signupsByDay: series(), uploadsByDay: series(),
  byUniversity: [{ name: "UAC", count: 512 }, { name: "UL", count: 391 }, { name: "Autres", count: 345 }], byLevel: [{ name: "Licence 1", count: 396 }, { name: "Master 2", count: 110 }],
  latestUploads: [upload(), upload({ name: "Ablavi Agbodjan", email: "ablavi@exemple.com", initials: "AA", university: "UL", status: "error", pages: null, format: "DOCX" })],
};

const DATA: Record<string, unknown> = {
  "/admin/me": { admin: true, email: "equipe@plugstudy.test", name: "Amen Nuveve" },
  "/admin/overview": OVERVIEW,
  "/admin/users": { total: 23, registered: 1248, page: 1, size: 10, universities: ["UAC", "UL", "Autres"], levels: ["Licence 1", "Master 2"], users: [row(), row({ uid: "u2", name: "Aïcha Bello", email: "aicha@exemple.com", initials: "AB", status: "nouveau", courses: 0, quizzes: 0 })] },
  "/admin/users/u1": {
    ...row(), coursesErrors: 1, quizAveragePct: 80, progressPct: 68, assistantQuestions: 34, usage: { unit: "rodi", used: 728 },
    coursesByWeek: Array.from({ length: 8 }, (_, i) => ({ label: `S${i + 1}`, value: i % 3 })), byActivity: [{ activity: "analysis", value: 354 }, { activity: "assistant", value: 374 }],
    uploads: [upload(), upload({ status: "error", format: "PPT" })],
  },
  "/admin/uploads": {
    days: 7, uploads: 3905, uploadsWeek: 312, authors: 1019, authorsPct: 82, perAuthor: 3.8, errorPct: 6.2, errorCount: 242, registered: 1248,
    byCount: [{ name: "0 upload", count: 229 }, { name: "1 à 2", count: 371 }], byFormat: [{ name: "PDF", count: 2772 }, { name: "DOCX", count: 664 }],
    byState: [{ name: "analysed", count: 3645 }, { name: "error", count: 242 }, { name: "processing", count: 18 }], errorCauses: [{ name: "PDF scanné ou image", count: 188 }],
    ranking: [{ initials: "YA", name: "Yao Amegah", email: "yao@exemple.com", university: "UPM", uploads: 21, lastUpload: NOW - 3 * 86_400_000, errors: 1 }],
  },
  "/admin/rodi": {
    days: 30, unit: "rodi", used: 200450, xof: 200450, balance: 612300, daysLeft: 92, perActiveStudent: 486, perCourse: 118, perMessage: 1.1, byDay: series(),
    byActivity: [{ activity: "extraction", value: 102300 }, { activity: "summary_quiz", value: 41200 }, { activity: "embeddings", value: 11300 }, { activity: "assistant", value: 45650 }], analysisTotal: 154800,
    students: [{ initials: "YA", name: "Yao Amegah", email: "yao@exemple.com", university: "UPM", analysis: 1062, assistant: 704, total: 1766 }],
  },
};

let calls: string[];

function mockServer(overrides: Record<string, { status?: number; body?: unknown } | undefined> = {}) {
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: { headers?: Record<string, string> }) => {
      const full = String(input);
      calls.push(full);
      const path = full.replace("http://api.test", "").split("?")[0];
      const forced = overrides[path];
      if (path.startsWith("/admin/auth/")) {
        // Connexion par code : pas de jeton à ce stade.
        if (forced) return { ok: (forced.status ?? 200) < 400, status: forced.status ?? 200, json: async () => forced.body ?? {} } as Response;
        const body = path.endsWith("/verify") ? { token: "demo:equipe@plugstudy.test" } : { sent: true };
        return { ok: true, status: path.endsWith("/verify") ? 200 : 202, json: async () => body } as Response;
      }
      if (init?.headers?.Authorization !== "Bearer tok") return { ok: false, status: 401, json: async () => ({}) } as Response;
      if (forced) return { ok: (forced.status ?? 200) < 400, status: forced.status ?? 200, json: async () => forced.body ?? {}, blob: async () => new Blob(["x"]) } as Response;
      if (path.endsWith(".csv")) return { ok: true, status: 200, blob: async () => new Blob(["﻿Nom;E-mail"], { type: "text/csv" }) } as Response;
      return { ok: true, status: 200, json: async () => DATA[path] } as Response;
    })
  );
}

function signIn() {
  window.localStorage.setItem("plugstudy:demo:user", JSON.stringify({ uid: "admin1", email: "equipe@plugstudy.test", displayName: "Amen Nuveve", emailVerified: true }));
}

const wrap = (page: React.ReactNode) =>
  render(
    <AuthProvider>
      <AdminAccessProvider>{page}</AdminAccessProvider>
    </AuthProvider>
  );

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
  vi.spyOn(backend, "getIdToken").mockResolvedValue("tok");
  window.URL.createObjectURL = vi.fn(() => "blob:x");
  window.URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Administration : aides d'affichage", () => {
  it("écrit les nombres à la française et les dates relatives", () => {
    expect(fmt(1248).replace(/\s/g, " ")).toBe("1 248");
    expect(fmt(3.14159)).toBe("3,1");
    const now = new Date(2026, 10, 28, 15, 0).getTime();
    expect(fmtRelative(new Date(2026, 10, 28, 8, 2).getTime(), now)).toBe("aujourd’hui 8:02");
    expect(fmtRelative(new Date(2026, 10, 27, 20, 0).getTime(), now)).toBe("hier");
    expect(fmtRelative(new Date(2026, 10, 26, 9, 0).getTime(), now)).toBe("avant-hier");
    expect(fmtRelative(new Date(2026, 10, 19, 9, 0).getTime(), now)).toBe("il y a 9 jours");
    expect(fmtRelative(0, now)).toBe("—");
  });

  it("fabrique un CSV lisible dans Excel (séparateur ;, BOM, guillemets protégés)", async () => {
    const blob = toCsv([["Nom", "Note"], ['Dossou "HD"', 5]]);
    const bytes = await new Promise<Uint8Array>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
      reader.readAsArrayBuffer(blob);
    });
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // BOM UTF-8
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain('"Nom";"Note"');
    expect(text).toContain('"Dossou ""HD""";"5"');
  });
});

describe("Admin : connexion par e-mail et code (écran 39)", () => {
  const postedTo = (suffix: string) => {
    const call = (vi.mocked(fetch).mock.calls as unknown as [string, { method?: string; body?: string }][]).find(([url, init]) => url.endsWith(suffix) && init?.method === "POST");
    return call ? JSON.parse(call[1].body ?? "{}") : null;
  };

  async function askCode(user: ReturnType<typeof userEvent.setup>, email = "equipe@plugstudy.test") {
    await user.type(await screen.findByLabelText("Adresse e-mail"), email);
    await user.click(screen.getByRole("button", { name: "Recevoir mon code" }));
  }

  it("demande d'abord l'adresse e-mail, sans mot de passe", async () => {
    mockServer();
    wrap(<AdminConnexionPage />);
    expect(await screen.findByText("Espace administration")).toBeTruthy();
    expect(screen.getByText("Réservé à l’équipe PlugStudy.")).toBeTruthy();
    expect(screen.getByText("Tu recevras un code à 6 chiffres, sans mot de passe.")).toBeTruthy();
    expect(screen.queryByLabelText("Mot de passe")).toBeNull();
  });

  it("refuse une adresse mal écrite sans rien envoyer", async () => {
    mockServer();
    const user = userEvent.setup();
    wrap(<AdminConnexionPage />);
    await askCode(user, "pas-une-adresse");
    expect((await screen.findByRole("alert")).textContent).toContain("Écris ton adresse e-mail.");
    expect(postedTo("/admin/auth/code")).toBeNull();
  });

  it("envoie le code puis demande les 6 chiffres, sans dire si l'adresse est administrateur", async () => {
    mockServer();
    const user = userEvent.setup();
    wrap(<AdminConnexionPage />);
    await askCode(user);
    expect(await screen.findByLabelText("Code à 6 chiffres")).toBeTruthy();
    expect(postedTo("/admin/auth/code")).toEqual({ email: "equipe@plugstudy.test" });
    expect(screen.getByText(/est une adresse d’administrateur, un code à 6 chiffres vient d’y être envoyé/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Se connecter" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: /Renvoyer le code \(\d+ s\)/ }).hasAttribute("disabled")).toBe(true);
  });

  it("n'accepte que des chiffres, et connecte l'administrateur avec le bon code", async () => {
    mockServer();
    const user = userEvent.setup();
    wrap(<AdminConnexionPage />);
    await askCode(user);
    const field = (await screen.findByLabelText("Code à 6 chiffres")) as HTMLInputElement;
    await user.type(field, "12a3-4 56789");
    expect(field.value).toBe("123456"); // lettres et espaces retirés, 6 chiffres au plus
    await user.click(screen.getByRole("button", { name: "Se connecter" }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/admin"));
    expect(postedTo("/admin/auth/verify")).toEqual({ email: "equipe@plugstudy.test", code: "123456" });
    expect(JSON.parse(window.localStorage.getItem("plugstudy:demo:user") ?? "null")).toMatchObject({ email: "equipe@plugstudy.test" }); // session ouverte
  });

  it("dit qu'un code est incorrect ou expiré et reste sur l'écran du code", async () => {
    mockServer({ "/admin/auth/verify": { status: 401, body: { detail: "Code incorrect ou expiré." } } });
    const user = userEvent.setup();
    wrap(<AdminConnexionPage />);
    await askCode(user);
    await user.type(await screen.findByLabelText("Code à 6 chiffres"), "000000");
    await user.click(screen.getByRole("button", { name: "Se connecter" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Code incorrect ou expiré.");
    expect(router.replace).not.toHaveBeenCalledWith("/admin");
    expect(window.localStorage.getItem("plugstudy:demo:user")).toBeNull();
  });

  it("déconnecte un compte qui n'a pas le rôle administrateur", async () => {
    mockServer({ "/admin/me": { status: 403 } });
    const user = userEvent.setup();
    wrap(<AdminConnexionPage />);
    await askCode(user);
    await user.type(await screen.findByLabelText("Code à 6 chiffres"), "123456");
    await user.click(screen.getByRole("button", { name: "Se connecter" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Ce compte n’a pas accès à l’administration.");
    expect(router.replace).not.toHaveBeenCalledWith("/admin");
    await waitFor(() => expect(window.localStorage.getItem("plugstudy:demo:user")).toBeNull());
  });

  it("affiche le message du serveur quand trop de codes sont demandés", async () => {
    mockServer({ "/admin/auth/code": { status: 429, body: { detail: "Attends une minute avant de demander un nouveau code." } } });
    const user = userEvent.setup();
    wrap(<AdminConnexionPage />);
    await askCode(user);
    expect((await screen.findByRole("alert")).textContent).toContain("Attends une minute avant de demander un nouveau code.");
    expect(screen.queryByLabelText("Code à 6 chiffres")).toBeNull();
  });

  it("permet de changer d'adresse", async () => {
    mockServer();
    const user = userEvent.setup();
    wrap(<AdminConnexionPage />);
    await askCode(user);
    await user.click(await screen.findByRole("button", { name: "Changer d’adresse" }));
    expect(await screen.findByLabelText("Adresse e-mail")).toBeTruthy();
    expect(screen.queryByLabelText("Code à 6 chiffres")).toBeNull();
  });

  it("dit que le serveur n'est pas branché", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "");
    const user = userEvent.setup();
    wrap(<AdminConnexionPage />);
    await askCode(user);
    expect((await screen.findByRole("alert")).textContent).toContain("Le serveur n’est pas branché");
  });
});

describe("Admin : accès aux écrans", () => {
  it("renvoie vers la connexion quand personne n'est connecté", async () => {
    mockServer();
    wrap(<AdminVuePage />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/admin/connexion"));
  });

  it("refuse un compte sans le rôle administrateur", async () => {
    mockServer({ "/admin/me": { status: 403 } });
    signIn();
    wrap(<AdminVuePage />);
    expect(await screen.findByText("Accès réservé à l’équipe")).toBeTruthy();
    expect(screen.queryByText("Utilisateurs inscrits")).toBeNull();
    expect(calls.some((url) => url.includes("/admin/overview"))).toBe(false); // aucun chiffre n'est demandé
  });

  it("indique « Super administrateur » pour un administrateur principal, « Administrateur » sinon", async () => {
    mockServer({ "/admin/me": { body: { admin: true, email: "chef@plugstudy.test", name: "Princesse", role: "super" } } });
    signIn();
    const first = wrap(<AdminVuePage />);
    expect(await screen.findByText("Super administrateur")).toBeTruthy();
    first.unmount();
    mockServer({ "/admin/me": { body: { admin: true, email: "equipe@plugstudy.test", name: "Amen", role: "admin" } } });
    wrap(<AdminVuePage />);
    expect(await screen.findByText("Administrateur")).toBeTruthy();
  });

  it("dit clairement que le serveur n'est pas branché", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "");
    signIn();
    wrap(<AdminVuePage />);
    expect(await screen.findByText("Administration indisponible")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("Le serveur n’est pas branché");
  });
});

describe("Admin : vue d'ensemble (écran 40)", () => {
  it("montre les chiffres, les graphiques, les répartitions et les derniers cours sans noms de fichiers", async () => {
    mockServer();
    signIn();
    wrap(<AdminVuePage />);
    expect(await screen.findByText("Utilisateurs inscrits")).toBeTruthy();
    expect(screen.getByText("Activité de la plateforme sur les 7 derniers jours")).toBeTruthy();
    expect(screen.getByText("86 cette semaine")).toBeTruthy();
    expect(screen.getByText("33 % des inscrits")).toBeTruthy();
    expect(screen.getByText("6,2 %")).toBeTruthy();
    expect(screen.getByText(/48\s080 XOF/)).toBeTruthy();
    expect(screen.getByText("Solde RODI")).toBeTruthy();
    expect(screen.getByText(/92 jours au rythme actuel/)).toBeTruthy();
    expect(screen.getByRole("img", { name: /Inscriptions par jour/ })).toBeTruthy();
    expect(screen.getByText("Étudiants par université")).toBeTruthy();
    expect(screen.getByText("Étudiants par niveau")).toBeTruthy();
    const table = screen.getByRole("table", { name: "Derniers cours ajoutés" });
    expect(within(table).getByText("Ablavi Agbodjan")).toBeTruthy();
    expect(within(table).getAllByText("Analysé").length).toBe(1);
    expect(within(table).getByText("Erreur")).toBeTruthy();
    expect(screen.getByText("Les contenus restent privés : seuls le format, la taille et l’état de l’analyse sont visibles.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Tous les uploads" }).getAttribute("href")).toBe("/admin/uploads");
  });

  it("change de période", async () => {
    mockServer();
    signIn();
    const user = userEvent.setup();
    wrap(<AdminVuePage />);
    await screen.findByText("Utilisateurs inscrits");
    expect(screen.getByRole("button", { name: "7 jours" }).getAttribute("aria-pressed")).toBe("true");
    await user.click(screen.getByRole("button", { name: "30 jours" }));
    await waitFor(() => expect(calls.some((url) => url.includes("/admin/overview?days=30"))).toBe(true));
    expect(await screen.findByText("Activité de la plateforme sur les 30 derniers jours")).toBeTruthy();
  });

  it("compte des jetons quand le tarif RODI n'est pas réglé, et cache le solde", async () => {
    mockServer({ "/admin/overview": { body: { ...OVERVIEW, usage: { unit: "tokens", used: 750000, xof: null, balance: null, daysLeft: null } } } });
    signIn();
    wrap(<AdminVuePage />);
    expect(await screen.findByText("Jetons utilisés")).toBeTruthy();
    expect(screen.queryByText("Solde RODI")).toBeNull();
    expect(screen.queryByText(/XOF/)).toBeNull();
  });

  it("exporte les chiffres en CSV", async () => {
    mockServer();
    signIn();
    const user = userEvent.setup();
    wrap(<AdminVuePage />);
    await screen.findByText("Utilisateurs inscrits");
    await user.click(screen.getByRole("button", { name: "Exporter en CSV" }));
    expect(window.URL.createObjectURL).toHaveBeenCalled();
  });
});

describe("Admin : utilisateurs (écran 41)", () => {
  it("liste les étudiants, filtre et pagine", async () => {
    mockServer();
    signIn();
    const user = userEvent.setup();
    wrap(<AdminUtilisateursPage />);
    expect(await screen.findByText("1 248 étudiants inscrits".replace(" ", " "), { exact: false })).toBeTruthy();
    const table = screen.getByRole("table", { name: "Étudiants inscrits" });
    expect(within(table).getByText("Aïcha Bello")).toBeTruthy();
    expect(within(table).getByText("Actif")).toBeTruthy();
    expect(within(table).getByText("Nouveau")).toBeTruthy();
    expect(within(table).getAllByText("Informatique · L1").length).toBeGreaterThan(0);
    expect(screen.getByText(/1 – 10 sur 23 étudiants/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Précédent" }).hasAttribute("disabled")).toBe(true);

    await user.click(screen.getByRole("button", { name: "Suivant" }));
    await waitFor(() => expect(calls.some((url) => url.includes("page=2"))).toBe(true));

    await user.selectOptions(screen.getByLabelText("Université"), "UAC");
    await waitFor(() => expect(calls.some((url) => url.includes("universite=UAC") && url.includes("page=1"))).toBe(true));
    await user.selectOptions(screen.getByLabelText("Statut"), "inactif");
    await waitFor(() => expect(calls.some((url) => url.includes("statut=inactif"))).toBe(true));
    await user.type(screen.getByLabelText("Rechercher un étudiant"), "kossi");
    await waitFor(() => expect(calls.some((url) => url.includes("q=kossi"))).toBe(true));
  });

  it("ouvre le détail d'un étudiant et exporte la liste", async () => {
    mockServer();
    signIn();
    const user = userEvent.setup();
    wrap(<AdminUtilisateursPage />);
    const table = await screen.findByRole("table", { name: "Étudiants inscrits" });
    expect(within(table).getAllByRole("link")[0].getAttribute("href")).toBe("/admin/utilisateurs/u1");
    await user.click(screen.getByRole("button", { name: "Exporter en CSV" }));
    await waitFor(() => expect(calls.some((url) => url.includes("/admin/users.csv"))).toBe(true));
  });
});

describe("Admin : détail d'un étudiant (écran 42)", () => {
  it("montre ses chiffres, sa consommation et ses envois, sans contenu ni noms de fichiers", async () => {
    mockServer();
    signIn();
    wrap(<AdminEtudiantPage />);
    expect(await screen.findByText("Détail d’un étudiant")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Tous les utilisateurs/ }).getAttribute("href")).toBe("/admin/utilisateurs");
    expect(screen.getByText("dont 1 en erreur")).toBeTruthy();
    expect(screen.getByText("moyenne de 80 %")).toBeTruthy();
    expect(screen.getByText("68 %")).toBeTruthy();
    expect(screen.getByText("même valeur que dans l’application")).toBeTruthy();
    expect(screen.getByText("Analyse des cours")).toBeTruthy();
    expect(screen.getByText("Assistant")).toBeTruthy();
    expect(screen.getByText(/Le contenu et le nom des fichiers de l’étudiant ne sont pas visibles/)).toBeTruthy();
    const table = screen.getByRole("table", { name: /Derniers cours ajoutés/ });
    expect(within(table).getAllByRole("row")).toHaveLength(3);
    const found = document.body.textContent?.match(/\.(pdf|docx|pptx?|txt)|fileName/i);
    expect(found && found[0]).toBeFalsy();
  });

  it("dit quand l'étudiant n'existe pas", async () => {
    mockServer({ "/admin/users/u1": { status: 404 } });
    signIn();
    wrap(<AdminEtudiantPage />);
    expect((await screen.findByRole("alert")).textContent).toContain("Introuvable.");
  });
});

describe("Admin : uploads (écran 43)", () => {
  it("montre les répartitions, les causes d'erreur et le classement, et trie", async () => {
    mockServer();
    signIn();
    const user = userEvent.setup();
    wrap(<AdminUploadsPage />);
    expect(await screen.findByText("Étudiants selon leur nombre d’uploads")).toBeTruthy();
    expect(screen.getByText("82 % des inscrits")).toBeTruthy();
    expect(screen.getByText("Uploads par format")).toBeTruthy();
    expect(screen.getByText("Analysé")).toBeTruthy();
    expect(screen.getByText("PDF scanné ou image")).toBeTruthy();
    const table = screen.getByRole("table", { name: "Classement des étudiants par uploads" });
    expect(within(table).getByText("Yao Amegah")).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Trier par"), "errors");
    await waitFor(() => expect(calls.some((url) => url.includes("sort=errors"))).toBe(true));
    await user.click(screen.getByRole("button", { name: "90 jours" }));
    await waitFor(() => expect(calls.some((url) => url.includes("days=90"))).toBe(true));
  });
});

describe("Admin : consommation RODI (écran 44)", () => {
  it("montre la dépense par jour, par activité et par étudiant, et la règle de confidentialité", async () => {
    mockServer();
    signIn();
    wrap(<AdminRodiPage />);
    expect(await screen.findByText("Par étudiant actif")).toBeTruthy();
    expect(screen.getByText("Par message à l’assistant")).toBeTruthy();
    expect(screen.getByText("Extraction des notions")).toBeTruthy();
    expect(screen.getByText("Résumé et quiz")).toBeTruthy();
    expect(screen.getByText("Embeddings")).toBeTruthy();
    expect(screen.getByText(/analyse d’un cours \(154\s800 RODI\)/)).toBeTruthy();
    expect(screen.getByText("Solde RODI")).toBeTruthy();
    const table = screen.getByRole("table", { name: "Dépenses par étudiant" });
    expect(within(table).getByText("Yao Amegah")).toBeTruthy();
    expect(screen.getByText(/Le texte envoyé et les réponses ne sont jamais gardés/)).toBeTruthy();
  });

  it("explique quand les dépenses sont comptées en jetons", async () => {
    mockServer({ "/admin/rodi": { body: { ...(DATA["/admin/rodi"] as object), unit: "tokens", xof: null, balance: null, daysLeft: null } } });
    signIn();
    wrap(<AdminRodiPage />);
    expect(await screen.findByText(/RODI_RATES/)).toBeTruthy();
    expect(screen.getByText("Jetons utilisés")).toBeTruthy();
    expect(screen.queryByText("Solde RODI")).toBeNull();
  });
});
