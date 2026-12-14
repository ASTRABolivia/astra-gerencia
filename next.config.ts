import type { NextConfig } from "next";

// Dominios desde los que se abrirá el portal (la web principal lo muestra en /gerencia).
const dominios = (process.env.DOMINIOS_PERMITIDOS ?? "astrabolivia.org,www.astrabolivia.org")
  .split(",")
  .map((d) => d.trim())
  .filter(Boolean);

// Web pública de ASTRA (proyecto astra-web en Vercel). Todo lo que no es /gerencia se muestra desde ahí,
// así el mismo dominio sirve la web en la raíz y el portal en /gerencia.
const landing = (process.env.URL_LANDING ?? "https://astra-web-two-phi.vercel.app").replace(/\/$/, "");

// ASTRA Academy, la plataforma de cursos (otro proyecto de Vercel, astra-nexus, con basePath /academy).
// Se muestra en astrabolivia.org/academy. URL_ACADEMY (o URL_NEXUS, el nombre anterior) = su link de Vercel.
// Sin esa variable no se agrega la ruta (y /academy sigue yendo a la web pública).
const academy = (process.env.URL_ACADEMY ?? process.env.URL_NEXUS ?? "").replace(/\/$/, "");

// Dominio oficial. En producción, quien entre por el link de Vercel (*.vercel.app) se manda aquí,
// para que todo quede en un solo link. Las vistas previas de las ramas no se redirigen (sirven para probar).
const dominioOficial = (process.env.DOMINIO_OFICIAL ?? "astrabolivia.org").replace(/^https?:\/\//, "").replace(/\/$/, "");
const esProduccion = process.env.VERCEL_ENV === "production";

const nextConfig: NextConfig = {
  basePath: "/gerencia",
  async redirects() {
    // La plataforma se llamó "Nexus" unos días (13 dic 2026): sus enlaces viejos van a /academy.
    const nexusViejo = [
      { source: "/nexus", destination: "/academy", basePath: false as const, permanent: false },
      { source: "/nexus/:ruta*", destination: "/academy/:ruta*", basePath: false as const, permanent: false },
    ];
    // La pestaña "cursos en línea" del portal ahora vive dentro de Academy.
    nexusViejo.push(
      { source: "/gerencia/cursos-en-linea/:ruta*", destination: "/gerencia/academy/virtual/:ruta*", basePath: false as const, permanent: false },
    );
    if (!esProduccion) return nexusViejo;
    return [
      ...nexusViejo,
      {
        // Menos /gerencia/api/…: el recordatorio diario de Vercel (cron) entra por el link de Vercel y no sigue redirecciones.
        source: "/:ruta((?!gerencia/api/).*)",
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
      // Solo se aplican si ninguna ruta del portal respondió. ASTRA Academy va antes que la web pública.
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
  // La plantilla del membrete (plantillas/membrete-astra.docx) va con las descargas en Word.
  // También va con Marketing: cada publicación con archivos tiene un Word de detalles en su carpeta de Drive.
  outputFileTracingIncludes: { "**/word": ["./plantillas/**"], "/marketing/**": ["./plantillas/**"] },
  experimental: {
    // 4 MB: archivos chicos de referencia que pasan por el portal si el navegador no puede subir directo a Drive.
    serverActions: { allowedOrigins: dominios, bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
