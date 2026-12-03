import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { router } from "./setup";
import { AuthProvider } from "@/lib/auth-context";
import ProfilPage from "@/app/profil/page";
import { DEFAULT_THEME, THEME_BOOT_SCRIPT, THEME_KEY, applyTheme, isTheme, readTheme, saveTheme } from "@/lib/theme";

vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/profil",
  useSearchParams: () => new URLSearchParams(),
}));

const UID = "demo-honorat";
const root = () => document.documentElement;

function seed() {
  window.localStorage.setItem("plugstudy:demo:user", JSON.stringify({ uid: UID, email: "honorat@gmail.com", displayName: "Honorat Dossou", emailVerified: true }));
  window.localStorage.setItem(`plugstudy:demo:profile:${UID}`, JSON.stringify({ niveau: "Licence 1", filiere: "Informatique", universite: "UAC", langue: "fr" }));
}

beforeEach(() => root().removeAttribute("data-theme"));
afterEach(() => root().removeAttribute("data-theme"));

describe("Choix de l'apparence : logique", () => {
  it("le thème par défaut est le clair : rien de gardé, valeur inconnue", () => {
    expect(DEFAULT_THEME).toBe("light");
    expect(readTheme()).toBe("light");
    window.localStorage.setItem(THEME_KEY, "violet");
    expect(readTheme()).toBe("light");
    expect(isTheme("dark")).toBe(true);
    expect(isTheme("violet")).toBe(false);
  });

  it("garde le sombre, le clair et aussi « automatique » (sinon le clair par défaut reprendrait)", () => {
    saveTheme("dark");
    expect(window.localStorage.getItem(THEME_KEY)).toBe("dark");
    expect(root().getAttribute("data-theme")).toBe("dark");
    saveTheme("light");
    expect(root().getAttribute("data-theme")).toBe("light");
    saveTheme("auto");
    expect(window.localStorage.getItem(THEME_KEY)).toBe("auto");
    expect(readTheme()).toBe("auto");
    expect(root().hasAttribute("data-theme")).toBe(false);
  });

  it("applique le thème à la page", () => {
    applyTheme("dark");
    expect(root().getAttribute("data-theme")).toBe("dark");
    applyTheme("auto");
    expect(root().hasAttribute("data-theme")).toBe(false);
  });

  it("le script de démarrage met le clair par défaut, et remet le sombre ou l'automatique choisis", () => {
    // premier passage : rien de gardé → clair
    new Function(THEME_BOOT_SCRIPT)();
    expect(root().getAttribute("data-theme")).toBe("light");

    window.localStorage.setItem(THEME_KEY, "dark");
    new Function(THEME_BOOT_SCRIPT)();
    expect(root().getAttribute("data-theme")).toBe("dark");

    window.localStorage.setItem(THEME_KEY, "auto");
    new Function(THEME_BOOT_SCRIPT)();
    expect(root().hasAttribute("data-theme")).toBe(false);

    // valeur inconnue → clair
    window.localStorage.setItem(THEME_KEY, "violet");
    new Function(THEME_BOOT_SCRIPT)();
    expect(root().getAttribute("data-theme")).toBe("light");
  });
});

describe("Profil : apparence", () => {
  it("propose Clair (choisi au départ), Sombre et Automatique, et change l'apparence tout de suite", async () => {
    seed();
    const user = userEvent.setup();
    render(<AuthProvider><ProfilPage /></AuthProvider>);
    const group = await screen.findByRole("group", { name: "Apparence" });
    expect(group).toBeTruthy();
    expect(screen.getByRole("button", { name: "Clair" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Automatique" }).getAttribute("aria-pressed")).toBe("false");

    await user.click(screen.getByRole("button", { name: "Sombre" }));
    expect(root().getAttribute("data-theme")).toBe("dark");
    expect(window.localStorage.getItem(THEME_KEY)).toBe("dark");
    expect(screen.getByRole("button", { name: "Sombre" }).getAttribute("aria-pressed")).toBe("true");

    await user.click(screen.getByRole("button", { name: "Clair" }));
    expect(root().getAttribute("data-theme")).toBe("light");

    await user.click(screen.getByRole("button", { name: "Automatique" }));
    expect(root().hasAttribute("data-theme")).toBe(false);
    expect(window.localStorage.getItem(THEME_KEY)).toBe("auto");
  });

  it("montre le choix déjà gardé sur l'appareil", async () => {
    seed();
    window.localStorage.setItem(THEME_KEY, "dark");
    render(<AuthProvider><ProfilPage /></AuthProvider>);
    const dark = await screen.findByRole("button", { name: "Sombre" });
    await vi.waitFor(() => expect(dark.getAttribute("aria-pressed")).toBe("true"));
  });
});
