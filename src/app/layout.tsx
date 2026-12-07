import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Gerencia · ASTRA Bolivia",
  description: "Portal interno de tareas del equipo de ASTRA Bolivia",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="min-h-screen bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
