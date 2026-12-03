import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(__dirname, "../src/app/globals.css"), "utf-8");
const tailwind = readFileSync(join(__dirname, "../tailwind.config.ts"), "utf-8");

/** Les variables (--nom) déclarées dans le premier bloc qui suit `selector`. */
function variables(selector: string): string[] {
  const start = css.indexOf(selector);
  expect(start, `bloc ${selector}`).toBeGreaterThanOrEqual(0);
  const body = css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
  return [...body.matchAll(/(--[a-z-]+):/g)].map((match) => match[1]).sort();
}

describe("Thème sombre", () => {
  const light = variables(":root {");

  it("redéfinit chaque couleur du thème clair, suivant le téléphone", () => {
    expect(light.length).toBeGreaterThan(15);
    expect(variables(':root:not([data-theme="light"])')).toEqual(light);
  });

  it("peut aussi être forcé avec data-theme", () => {
    expect(variables(':root[data-theme="dark"]')).toEqual(light);
  });

  it("chaque couleur de Tailwind vient d'une variable (aucune valeur en dur)", () => {
    const colors = tailwind.slice(tailwind.indexOf("colors:"), tailwind.indexOf("fontFamily"));
    const values = [...colors.matchAll(/:\s*"([^"]+)"/g)].map((match) => match[1]);
    expect(values.length).toBeGreaterThan(15);
    expect(values.every((value) => /^var\(--[a-z-]+\)$/.test(value))).toBe(true);
    for (const value of values) expect(light).toContain(value.slice(4, -1));
  });

  it("a un logo pour fond sombre", () => {
    expect(readFileSync(join(__dirname, "../public/logo-dark.png")).length).toBeGreaterThan(1000);
  });
});

describe("Thème par défaut", () => {
  it("la page est claire dès le rendu serveur (avant tout choix de l'étudiant)", () => {
    const layout = readFileSync(join(__dirname, "../src/app/layout.tsx"), "utf-8");
    expect(layout).toMatch(/<html[^>]*data-theme="light"/);
  });
});
