import type { Metadata } from "next";
// Fuente Outfit incluida en el proyecto (no depende de descargarla de Google al compilar).
import "@fontsource-variable/outfit";
import "./globals.css";

export const metadata: Metadata = {
  title: "Gerencia · ASTRA Bolivia",
  description: "Portal interno de tareas del equipo de ASTRA Bolivia",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="min-h-screen bg-fondo font-sans text-tinta">{children}</body>
    </html>
  );
}
