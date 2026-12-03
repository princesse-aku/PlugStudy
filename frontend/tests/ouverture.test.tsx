import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { router } from "./setup";
import { AuthProvider } from "@/lib/auth-context";
import OuverturePage from "@/app/ouverture/page";

const wrap = (page: React.ReactNode) => render(<AuthProvider>{page}</AuthProvider>);

function seedStudent(withProfile: boolean) {
  window.localStorage.setItem("plugstudy:demo:user", JSON.stringify({ uid: "demo-o", email: "o@exemple.com", displayName: null }));
  if (withProfile) {
    window.localStorage.setItem(
      "plugstudy:demo:profile:demo-o",
      JSON.stringify({ niveau: "Licence 1", filiere: "Informatique", universite: "UAC", langue: "fr" })
    );
  }
}

describe("Animation d'ouverture (/ouverture) : après la connexion", () => {
  it("joue le logo, laisse passer 1,8 s, puis mène l'étudiant à son accueil", async () => {
    seedStudent(true);
    wrap(<OuverturePage />);
    // pendant l'animation : pas de redirection, et un toucher mène déjà à la suite
    const skip = await screen.findByRole("link", { name: "Continuer" });
    expect(skip.getAttribute("href")).toBe("/accueil");
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(router.replace).not.toHaveBeenCalled();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/accueil"), { timeout: 4000 });
  });

  it("mène un nouvel étudiant (sans profil) à l'onboarding après l'animation", async () => {
    seedStudent(false);
    wrap(<OuverturePage />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/onboarding"), { timeout: 4000 });
    expect(router.replace).not.toHaveBeenCalledWith("/");
  });

  it("sans étudiant connecté, revient à la page d'accueil publique", async () => {
    wrap(<OuverturePage />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"), { timeout: 4000 });
  });
});
