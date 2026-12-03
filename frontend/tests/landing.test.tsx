import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { router } from "./setup";
import { AuthProvider } from "@/lib/auth-context";
import { I18nProvider } from "@/lib/i18n";
import OpeningPage from "@/app/page";
import { Landing } from "@/components/landing/Landing";

const wrap = (page: React.ReactNode) =>
  render(
    <AuthProvider>
      <I18nProvider>{page}</I18nProvider>
    </AuthProvider>
  );

function seedStudent(withProfile: boolean) {
  window.localStorage.setItem("plugstudy:demo:user", JSON.stringify({ uid: "demo-a", email: "a@exemple.com", displayName: null }));
  if (withProfile) {
    window.localStorage.setItem(
      "plugstudy:demo:profile:demo-a",
      JSON.stringify({ niveau: "Licence 1", filiere: "Informatique", universite: "UAC", langue: "fr" })
    );
  }
}

describe("Page d'accueil publique", () => {
  it("a un seul titre principal et mène à l'inscription et à la connexion", async () => {
    wrap(<Landing />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    const signup = screen.getAllByRole("link", { name: /Commencer/ });
    expect(signup.length).toBeGreaterThan(1);
    for (const link of signup) expect(link.getAttribute("href")).toBe("/inscription");
    for (const link of screen.getAllByRole("link", { name: "Se connecter" })) expect(link.getAttribute("href")).toBe("/connexion");
  });

  it("propose le bouton de thème dans l'en-tête et garde la connexion à portée", async () => {
    const user = userEvent.setup();
    wrap(<Landing />);
    expect(screen.getAllByRole("link", { name: "Se connecter" }).length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: "Passer au thème sombre" }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    await user.click(screen.getByRole("button", { name: "Passer au thème clair" }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    document.documentElement.removeAttribute("data-theme");
  });

  it("ne fait pas partir un visiteur non connecté", async () => {
    wrap(<Landing />);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("renvoie un étudiant déjà connecté vers l'accueil", async () => {
    seedStudent(true);
    wrap(<Landing />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/accueil"));
  });

  it("n'annonce pas de fonction absente du MVP", () => {
    wrap(<Landing />);
    expect(screen.queryByText("Bientôt sur PlugStudy")).toBeNull();
  });

  it("propose les offres de la maquette", () => {
    wrap(<Landing />);
    expect(screen.getByText("Formule 500")).toBeTruthy();
    expect(screen.getAllByText(/1 000 F/).length).toBeGreaterThan(0);
  });
});

describe("Démo de la page d'accueil", () => {
  it("passe des notions au quiz, puis au planning, avec les onglets", async () => {
    const user = userEvent.setup();
    wrap(<Landing />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((tab) => tab.getAttribute("aria-selected"))).toEqual(["true", "false", "false"]);
    expect(screen.getByRole("tabpanel").textContent).toContain("Élasticité-prix de la demande");

    await user.click(screen.getByRole("button", { name: /Tester mes connaissances/ }));
    expect(screen.getByRole("tab", { name: "Quiz interactif" }).getAttribute("aria-selected")).toBe("true");

    await user.click(screen.getByRole("tab", { name: "Planning de révision" }));
    expect(screen.getByRole("tabpanel").textContent).toContain("Lundi · Offre et demande");
  });

  it("corrige la réponse du quiz", async () => {
    const user = userEvent.setup();
    wrap(<Landing />);
    await user.click(screen.getByRole("tab", { name: "Quiz interactif" }));
    await user.click(screen.getByRole("button", { name: "A. −0,5" }));
    expect(screen.getByRole("status").textContent).toContain("Pas tout à fait");
    await user.click(screen.getByRole("button", { name: "B. −2" }));
    expect(screen.getByRole("status").textContent).toContain("Bien joué");
  });

  it("se parcourt aux flèches du clavier", async () => {
    const user = userEvent.setup();
    wrap(<Landing />);
    screen.getByRole("tab", { name: "Notions importantes" }).focus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("tab", { name: "Quiz interactif" }).getAttribute("aria-selected")).toBe("true");
  });
});

describe("Animation d'ouverture", () => {
  it("mène un visiteur non connecté vers la page d'accueil publique, pas vers la connexion", async () => {
    wrap(<OpeningPage />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/bienvenue"), { timeout: 4000 });
  });

  it("mène un étudiant connecté directement à son accueil", async () => {
    seedStudent(true);
    wrap(<OpeningPage />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/accueil"), { timeout: 4000 });
    expect(router.replace).not.toHaveBeenCalledWith("/bienvenue");
  });
});

describe("Choix de la langue", () => {
  it("propose English et Français, et traduit la page", async () => {
    const user = userEvent.setup();
    wrap(<Landing />);
    const trigger = screen.getByRole("button", { name: "Choisir la langue" });
    expect(trigger.textContent).toBe("FR");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");

    await user.click(trigger);
    const items = screen.getAllByRole("menuitemradio");
    expect(items.map((item) => item.textContent)).toEqual(["EnglishEN", "FrançaisFR"]);
    expect(screen.getByRole("menuitemradio", { name: /Français/ }).getAttribute("aria-checked")).toBe("true");

    await user.click(screen.getByRole("menuitemradio", { name: /English/ }));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByRole("button", { name: "Choose language" }).textContent).toBe("EN");
    expect(screen.getAllByText("Start for free").length).toBeGreaterThan(0);
    expect(window.localStorage.getItem("plugstudy:lang")).toBe("en");
  });

  it("se ferme avec Échap", async () => {
    const user = userEvent.setup();
    wrap(<Landing />);
    await user.click(screen.getByRole("button", { name: "Choisir la langue" }));
    expect(screen.getByRole("menu")).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

describe("Menu de la version mobile", () => {
  it("s'ouvre avec le bouton ≡, liste les sections et se ferme au clic sur un lien", async () => {
    const user = userEvent.setup();
    wrap(<Landing />);
    const burger = screen.getByRole("button", { name: "Ouvrir le menu" });
    expect(burger.getAttribute("aria-expanded")).toBe("false");
    expect(document.getElementById("menu-mobile")).toBeNull();

    await user.click(burger);
    const panel = document.getElementById("menu-mobile") as HTMLElement;
    expect(panel).toBeTruthy();
    expect(screen.getByRole("button", { name: "Fermer le menu" }).getAttribute("aria-expanded")).toBe("true");
    const hrefs = [...panel.querySelectorAll("a")].map((link) => link.getAttribute("href"));
    expect(hrefs).toEqual(["#fonctionnement", "#demo", "#tarifs", "/inscription"]);

    await user.click(panel.querySelector('a[href="#demo"]') as HTMLElement);
    expect(document.getElementById("menu-mobile")).toBeNull();
  });

  it("se ferme avec Échap", async () => {
    const user = userEvent.setup();
    wrap(<Landing />);
    await user.click(screen.getByRole("button", { name: "Ouvrir le menu" }));
    await user.keyboard("{Escape}");
    expect(document.getElementById("menu-mobile")).toBeNull();
  });
});

describe("Pied de page", () => {
  it("donne les sections de la page et l'accès au compte, sans contact inventé", () => {
    wrap(<Landing />);
    const footer = screen.getByRole("contentinfo");
    const links = [...footer.querySelectorAll("a")].map((link) => [link.textContent, link.getAttribute("href")]);
    expect(links).toEqual([
      ["", "/bienvenue"],
      ["Comment ça marche", "#fonctionnement"],
      ["Découvrir", "#demo"],
      ["Tarifs", "#tarifs"],
      ["Créer un compte", "/inscription"],
      ["Se connecter", "/connexion"],
      ["Retour en haut", "#top"],
    ]);
    expect(footer.querySelector('a[href^="mailto:"]')).toBeNull();
    expect(footer.textContent).toContain("© PlugStudy");
  });
});
