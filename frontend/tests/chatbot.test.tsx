import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "@/lib/auth-context";
import { I18nProvider } from "@/lib/i18n";
import { Chatbot } from "@/components/Chatbot";

let path = "/accueil";
vi.mock("next/navigation", () => ({
  usePathname: () => path,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  useParams: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}));

const askChat = vi.fn();
vi.mock("@/lib/api", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api")>()), askChat: (...args: unknown[]) => askChat(...args) }));

const UID = "demo-honorat";
const write = (key: string, value: unknown) => window.localStorage.setItem(key, JSON.stringify(value));
const wrap = () =>
  render(
    <AuthProvider>
      <I18nProvider>
        <Chatbot />
      </I18nProvider>
    </AuthProvider>
  );

function seed() {
  write("plugstudy:demo:user", { uid: UID, email: "honorat@gmail.com", displayName: "Honorat Dossou" });
  write(`plugstudy:demo:profile:${UID}`, { niveau: "Licence 1", filiere: "Informatique", universite: "UAC", langue: "fr" });
  write(`plugstudy:demo:courses:${UID}`, [
    { id: "c1", name: "Algorithmique", description: "", category: "Informatique", fileName: "a.pdf", fileSize: 1, status: "ready", progress: 10, examDate: null, createdAt: Date.now(), lastStudiedAt: null },
  ]);
}

beforeEach(() => {
  path = "/accueil";
  askChat.mockReset();
});

describe("Chatbot flottant", () => {
  it("s'ouvre depuis le bouton en bas à droite et répond à une question libre", async () => {
    seed();
    askChat.mockResolvedValue("Une boucle répète des instructions.");
    const user = userEvent.setup();
    wrap();
    await user.click(await screen.findByRole("button", { name: "Ouvrir l’assistant" }));
    expect(screen.getByRole("dialog", { name: "Assistant PlugStudy" })).toBeTruthy();
    await user.type(screen.getByLabelText("Ta question"), "C'est quoi une boucle ?");
    await user.click(screen.getByRole("button", { name: "Envoyer" }));
    expect(await screen.findByText("Une boucle répète des instructions.")).toBeTruthy();
    expect(askChat).toHaveBeenCalledWith("C'est quoi une boucle ?", [], undefined, "fr");
  });

  it("garde la conversation et la remet à zéro avec « Nouvelle conversation »", async () => {
    seed();
    askChat.mockResolvedValue("Réponse.");
    const user = userEvent.setup();
    const first = wrap();
    await user.click(await screen.findByRole("button", { name: "Ouvrir l’assistant" }));
    await user.type(screen.getByLabelText("Ta question"), "Explique-moi la récursivité");
    await user.click(screen.getByRole("button", { name: "Envoyer" }));
    await screen.findByText("Réponse.");
    first.unmount();

    wrap();
    await user.click(await screen.findByRole("button", { name: "Ouvrir l’assistant" }));
    expect(await screen.findByText("Réponse.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Nouvelle conversation" }));
    expect(screen.queryByText("Réponse.")).toBeNull();
    expect(window.localStorage.getItem(`plugstudy:chat:${UID}`)).toBe("[]");
  });

  it("dit que l'assistant est indisponible quand le serveur ne répond pas", async () => {
    seed();
    askChat.mockResolvedValue(null);
    const user = userEvent.setup();
    wrap();
    await user.click(await screen.findByRole("button", { name: "Ouvrir l’assistant" }));
    await user.type(screen.getByLabelText("Ta question"), "Une question ?");
    await user.click(screen.getByRole("button", { name: "Envoyer" }));
    expect(await screen.findByText(/L’assistant n’est pas disponible/)).toBeTruthy();
  });

  it("se ferme avec Échap et donne le nom du cours ouvert", async () => {
    seed();
    path = "/cours/c1";
    askChat.mockResolvedValue("Ok.");
    const user = userEvent.setup();
    wrap();
    await user.click(await screen.findByRole("button", { name: "Ouvrir l’assistant" }));
    await user.type(screen.getByLabelText("Ta question"), "Résume-moi ça");
    await user.click(screen.getByRole("button", { name: "Envoyer" }));
    await waitFor(() => expect(askChat).toHaveBeenCalledWith("Résume-moi ça", [], "Algorithmique", "fr"));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("n'apparaît ni pendant la séance ou le quiz, ni hors de l'application connectée", async () => {
    seed();
    path = "/cours/c1/seance";
    const first = wrap();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Ouvrir l’assistant" })).toBeNull());
    first.unmount();
    path = "/cours/c1/quiz";
    const second = wrap();
    expect(screen.queryByRole("button", { name: "Ouvrir l’assistant" })).toBeNull();
    second.unmount();
    path = "/connexion";
    wrap();
    expect(screen.queryByRole("button", { name: "Ouvrir l’assistant" })).toBeNull();
  });
});
