import type { NextConfig } from "next";

// Dominios desde los que se abrirá el portal (la web principal lo muestra en /gerencia).
const dominios = (process.env.DOMINIOS_PERMITIDOS ?? "astrabolivia.org,www.astrabolivia.org")
  .split(",")
  .map((d) => d.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  basePath: "/gerencia",
  experimental: {
    serverActions: { allowedOrigins: dominios },
  },
};

export default nextConfig;
