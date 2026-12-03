import nextCoreWebVitals from "eslint-config-next/core-web-vitals";

const config = [
  ...nextCoreWebVitals,
  {
    // Règles du compilateur React ajoutées avec Next 16 : le code existant les enfreint (Date.now() à l'affichage,
    // lecture du stockage local dans un effet). En avertissement, le temps de les reprendre écran par écran.
    rules: {
      "react-hooks/purity": "warn",
      "react-hooks/set-state-in-effect": "warn",
    },
  },
  { ignores: [".next/**", "node_modules/**", "next-env.d.ts"] },
];

export default config;
