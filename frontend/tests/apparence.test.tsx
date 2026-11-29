import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { router } from "./setup";
import { AuthProvider } from "@/lib/auth-context";
import ProfilPage from "@/app/profil/page";
import { THEME_BOOT_SCRIPT, THEME_KEY, applyTheme, isTheme, readTheme, saveTheme } from "@/lib/theme";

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
  it("lit « automatique » quand rien n'est gardé ou que la valeur est inconnue", () => {
    expect(readTheme()).toBe("auto");
    window.localStorage.setItem(THEME_KEY, "violet");
    expect(readTheme()).toBe("auto");
    expect(isTheme("dark")).toBe(true);
    expect(isTheme("violet")).toBe(false);
  });

  it("garde le sombre ou le clair, et oublie le choix en revenant à automatique", () => {
    saveTheme("dark");
    expect(window.localStorage.getItem(THEME_KEY)).toBe("dark");
    expect(root().getAttribute("data-theme")).toBe("dark");
    saveTheme("light");
    expect(root().getAttribute("data-theme")).toBe("light");
    saveTheme("auto");
    expect(window.localStorage.getItem(THEME_KEY)).toBeNull();
    expect(root().hasAttribute("data-theme")).toBe(false);
  });

  it("applique le thème à la page", () => {
    applyTheme("dark");
    expect(root().getAttribute("data-theme")).toBe("dark");
    applyTheme("auto");
    expect(root().hasAttribute("data-theme")).toBe(false);
  });

  it("le script de démarrage remet le thème choisi avant l'affichage, et ignore une valeur inconnue", () => {
    window.localStorage.setItem(THEME_KEY, "dark");
    new Function(THEME_BOOT_SCRIPT)();
    expect(root().getAttribute("data-theme")).toBe("dark");
    root().removeAttribute("data-theme");
    window.localStorage.setItem(THEME_KEY, "violet");
    new Function(THEME_BOOT_SCRIPT)();
    expect(root().hasAttribute("data-theme")).toBe(false);
  });
});

describe("Profil : apparence", () => {
  it("propose Automatique, Clair et Sombre, et change l'apparence tout de suite", async () => {
    seed();
    const user = userEvent.setup();
    render(<AuthProvider><ProfilPage /></AuthProvider>);
    const group = await screen.findByRole("group", { name: "Apparence" });
    expect(group).toBeTruthy();
    expect(screen.getByRole("button", { name: "Automatique" }).getAttribute("aria-pressed")).toBe("true");

    await user.click(screen.getByRole("button", { name: "Sombre" }));
    expect(root().getAttribute("data-theme")).toBe("dark");
    expect(window.localStorage.getItem(THEME_KEY)).toBe("dark");
    expect(screen.getByRole("button", { name: "Sombre" }).getAttribute("aria-pressed")).toBe("true");

    await user.click(screen.getByRole("button", { name: "Clair" }));
    expect(root().getAttribute("data-theme")).toBe("light");

    await user.click(screen.getByRole("button", { name: "Automatique" }));
    expect(root().hasAttribute("data-theme")).toBe(false);
    expect(window.localStorage.getItem(THEME_KEY)).toBeNull();
  });

  it("montre le choix déjà gardé sur l'appareil", async () => {
    seed();
    window.localStorage.setItem(THEME_KEY, "dark");
    render(<AuthProvider><ProfilPage /></AuthProvider>);
    const dark = await screen.findByRole("button", { name: "Sombre" });
    await vi.waitFor(() => expect(dark.getAttribute("aria-pressed")).toBe("true"));
  });
});
