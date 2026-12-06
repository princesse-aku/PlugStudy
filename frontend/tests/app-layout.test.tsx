import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AuthProvider } from "@/lib/auth-context";
import AccueilPage from "@/app/accueil/page";
import { Screen } from "@/components/Screen";

/** Simule un écran de la largeur donnée : répond aux requêtes `(min-width: Npx)`. */
function setScreenWidth(width: number) {
  window.matchMedia = ((query: string) => {
    const found = /min-width:\s*(\d+)px/.exec(query);
    return {
      matches: found ? width >= Number(found[1]) : false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    } as unknown as MediaQueryList;
  }) as typeof window.matchMedia;
}

/** Un étudiant avec un cours : l'accueil n'est pas vide, donc il a son bouton « Ajouter un cours » flottant sur téléphone. */
function seedStudent() {
  window.localStorage.setItem("plugstudy:demo:user", JSON.stringify({ uid: "demo-w", email: "w@exemple.com", displayName: "Awa Test" }));
  window.localStorage.setItem(
    "plugstudy:demo:profile:demo-w",
    JSON.stringify({ niveau: "Licence 1", filiere: "Informatique", universite: "UAC", langue: "fr" })
  );
  window.localStorage.setItem(
    "plugstudy:demo:courses:demo-w",
    JSON.stringify([
      {
        id: "c1",
        name: "Algorithmique",
        description: "",
        category: "Informatique",
        fileName: "algo.pdf",
        fileSize: 1000,
        status: "ready",
        progress: 40,
        examDate: null,
        createdAt: Date.now() - 86400000,
        lastStudiedAt: Date.now() - 3600000,
      },
    ])
  );
}

const wrap = (page: React.ReactNode) => render(<AuthProvider>{page}</AuthProvider>);

/** L'accueil est prêt quand le cours d'exemple est affiché (sinon le bouton flottant n'est pas encore là). */
async function loaded() {
  await screen.findByText(/Bonjour, Awa/, undefined, { timeout: 4000 });
  await screen.findAllByText("Algorithmique", undefined, { timeout: 4000 });
}

afterEach(() => {
  // @ts-expect-error : retour à l'environnement de test, sans matchMedia (mise en page téléphone)
  delete window.matchMedia;
});

describe("Cadre de l'application selon la largeur d'écran", () => {
  it("téléphone : barre du bas et bouton flottant, pas de barre latérale", async () => {
    setScreenWidth(390);
    seedStudent();
    const { container } = wrap(<AccueilPage />);
    await loaded();
    expect(container.querySelector("aside")).toBeNull();
    const nav = screen.getByRole("navigation", { name: "Navigation principale" });
    expect(nav.className).toContain("border-t");
    expect(screen.getByRole("link", { name: "Cours" }).getAttribute("href")).toBe("/cours");
    expect(screen.getAllByRole("link", { name: "Ajouter un cours" })).toHaveLength(1);
  });

  it("tablette : barre latérale réduite aux icônes, avec des noms accessibles", async () => {
    setScreenWidth(820);
    seedStudent();
    const { container } = wrap(<AccueilPage />);
    await loaded();
    const side = container.querySelector("aside") as HTMLElement;
    expect(side).toBeTruthy();
    expect(side.getAttribute("class")).toContain("w-[84px]");
    // pas de noms visibles (seulement l'avatar et le code de langue), mais chaque lien a son nom pour les lecteurs d'écran
    expect(side.textContent).not.toContain("Accueil");
    expect(side.textContent).not.toContain("Ajouter");
    const menu = within(side);
    expect(menu.getByRole("link", { name: "Accueil" }).getAttribute("aria-current")).toBe("page");
    expect(menu.getByRole("link", { name: "Cours" }).getAttribute("href")).toBe("/cours");
    expect(menu.getByRole("link", { name: "Ajouter un cours" }).getAttribute("href")).toBe("/cours/ajouter");
    // une seule navigation (pas de barre du bas) et pas de bouton flottant en plus de celui de la barre latérale
    expect(screen.getAllByRole("navigation")).toHaveLength(1);
    expect(screen.getAllByRole("link", { name: "Ajouter un cours" })).toHaveLength(1);
  });

  it("ordinateur : barre latérale avec les noms, et « Ajouter un cours » dedans", async () => {
    setScreenWidth(1280);
    seedStudent();
    const { container } = wrap(<AccueilPage />);
    await loaded();
    const side = container.querySelector("aside") as HTMLElement;
    expect(side.getAttribute("class")).toContain("w-[248px]");
    expect(side.textContent).toContain("Accueil");
    expect(side.textContent).toContain("Planning");
    expect(side.textContent).toContain("Ajouter un cours");
    expect(within(side).getByRole("link", { name: "Accueil" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getAllByRole("link", { name: "Ajouter un cours" })).toHaveLength(1);
    expect(container.querySelector("main")).toBeTruthy();
  });
});

describe("Écrans intérieurs (Screen avec nav)", () => {
  it("téléphone : reste une carte, sans barre latérale", () => {
    setScreenWidth(390);
    const { container } = wrap(
      <Screen nav="cours">
        <p>Contenu du cours</p>
      </Screen>
    );
    expect(container.querySelector("aside")).toBeNull();
    expect(screen.getByText("Contenu du cours")).toBeTruthy();
  });

  it("tablette et ordinateur : barre latérale avec la rubrique en cours en surbrillance", () => {
    setScreenWidth(1280);
    const { container } = wrap(
      <Screen nav="planning">
        <p>Réglages</p>
      </Screen>
    );
    const side = container.querySelector("aside") as HTMLElement;
    expect(side).toBeTruthy();
    expect(within(side).getByRole("link", { name: "Planning" }).getAttribute("aria-current")).toBe("page");
    expect(within(side).getByRole("link", { name: "Accueil" }).getAttribute("aria-current")).toBeNull();
    expect(container.querySelector("main")?.textContent).toContain("Réglages");
  });

  it("un écran d'entrée (sans nav) reste une carte centrée, même sur ordinateur", () => {
    setScreenWidth(1280);
    const { container } = wrap(
      <Screen>
        <p>Connexion</p>
      </Screen>
    );
    expect(container.querySelector("aside")).toBeNull();
    expect(screen.getByText("Connexion")).toBeTruthy();
  });
});

describe("Écrans d'entrée (Screen avec entry)", () => {
  it("ordinateur : panneau de marque (décoratif) à gauche et formulaire à droite", () => {
    setScreenWidth(1280);
    const { container } = wrap(
      <Screen entry tone="white">
        <h1>Connecte-toi</h1>
      </Screen>
    );
    const panel = container.querySelector("aside") as HTMLElement;
    expect(panel).toBeTruthy();
    expect(panel.getAttribute("aria-hidden")).toBe("true");
    expect(panel.textContent).toContain("Beaucoup de cours à apprendre ?");
    expect(container.querySelector("main")?.textContent).toContain("Connecte-toi");
    // le titre du formulaire reste le seul titre accessible
    expect(screen.getByRole("heading", { name: "Connecte-toi" })).toBeTruthy();
  });

  it("tablette : le formulaire seul, dans une carte centrée", () => {
    setScreenWidth(820);
    const { container } = wrap(
      <Screen entry tone="white">
        <h1>Connecte-toi</h1>
      </Screen>
    );
    expect(container.querySelector("aside")).toBeNull();
    expect(screen.getByRole("heading", { name: "Connecte-toi" })).toBeTruthy();
  });

  it("téléphone : le formulaire seul, comme avant", () => {
    setScreenWidth(390);
    const { container } = wrap(
      <Screen entry>
        <h1>Crée ton compte</h1>
      </Screen>
    );
    expect(container.querySelector("aside")).toBeNull();
    expect(screen.getByRole("heading", { name: "Crée ton compte" })).toBeTruthy();
  });
});
