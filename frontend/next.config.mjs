/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Next 16 écrirait un AGENTS.md dans le dépôt à chaque `next dev` : inutile ici.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // Change à chaque build : le service worker (public/sw.js) en tire sa version de cache.
  env: { NEXT_PUBLIC_BUILD_ID: String(Date.now()) },
  // L'ancienne adresse de la landing : la page d'accueil publique est maintenant à la racine.
  async redirects() {
    return [{ source: "/bienvenue", destination: "/", permanent: false }];
  },
  async headers() {
    return [
      {
        // Le navigateur doit toujours revérifier le service worker pour recevoir les mises à jour.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
