import type { NextConfig } from "next";

// Dominios desde los que se abrirá el portal (la web principal lo muestra en /gerencia).
const dominios = (process.env.DOMINIOS_PERMITIDOS ?? "astrabolivia.org,www.astrabolivia.org")
  .split(",")
  .map((d) => d.trim())
  .filter(Boolean);

// Web pública de ASTRA (proyecto astra-web en Vercel). Todo lo que no es /gerencia se muestra desde ahí,
// así el mismo dominio sirve la web en la raíz y el portal en /gerencia.
const landing = (process.env.URL_LANDING ?? "https://astra-web-two-phi.vercel.app").replace(/\/$/, "");

// Portal de estudiantes ASTRA Academy (otro proyecto de Vercel, con basePath /academy). Se muestra en astrabolivia.org/academy.
// Sin URL_ACADEMY no se agrega la ruta (y /academy sigue yendo a la web pública).
const academy = (process.env.URL_ACADEMY ?? "").replace(/\/$/, "");

// Dominio oficial. En producción, quien entre por el link de Vercel (*.vercel.app) se manda aquí,
// para que todo quede en un solo link. Las vistas previas de las ramas no se redirigen (sirven para probar).
const dominioOficial = (process.env.DOMINIO_OFICIAL ?? "astrabolivia.org").replace(/^https?:\/\//, "").replace(/\/$/, "");
const esProduccion = process.env.VERCEL_ENV === "production";

const nextConfig: NextConfig = {
  basePath: "/gerencia",
  async redirects() {
    if (!esProduccion) return [];
    return [
      {
        source: "/:ruta*",
        has: [{ type: "host", value: ".*\\.vercel\\.app" }],
        destination: `https://${dominioOficial}/:ruta*`,
        basePath: false,
        permanent: false,
      },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [],
      afterFiles: [],
      // Solo se aplican si ninguna ruta del portal respondió. Academy va antes que la web pública.
      // Excluye /gerencia para que sus 404 sigan siendo del portal.
      fallback: [
        ...(academy
          ? [
              { source: "/academy", destination: `${academy}/academy`, basePath: false as const },
              { source: "/academy/:ruta*", destination: `${academy}/academy/:ruta*`, basePath: false as const },
            ]
          : []),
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
