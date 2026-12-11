import type { NextConfig } from "next";

// Dominios desde los que se abrirá el portal (la web principal lo muestra en /gerencia).
const dominios = (process.env.DOMINIOS_PERMITIDOS ?? "astrabolivia.org,www.astrabolivia.org")
  .split(",")
  .map((d) => d.trim())
  .filter(Boolean);

// Web pública de ASTRA (proyecto astra-web en Vercel). Todo lo que no es /gerencia se muestra desde ahí,
// así el mismo dominio sirve la web en la raíz y el portal en /gerencia.
const landing = (process.env.URL_LANDING ?? "https://astra-web-two-phi.vercel.app").replace(/\/$/, "");

const nextConfig: NextConfig = {
  basePath: "/gerencia",
  async rewrites() {
    return {
      beforeFiles: [],
      afterFiles: [],
      // Solo se aplican si ninguna ruta del portal respondió. Excluye /gerencia para que sus 404 sigan siendo del portal.
      fallback: [
        { source: "/", destination: `${landing}/`, basePath: false },
        { source: "/:ruta((?!gerencia(?:/|$)).*)", destination: `${landing}/:ruta`, basePath: false },
      ],
    };
  },
  experimental: {
    serverActions: { allowedOrigins: dominios },
  },
};

export default nextConfig;
