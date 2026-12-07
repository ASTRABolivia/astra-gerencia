import type { Metadata } from "next";
import { Outfit } from "next/font/google";
import "./globals.css";

const outfit = Outfit({
  subsets: ["latin"],
  weight: ["400", "500", "600", "800"],
  variable: "--fuente-outfit",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Gerencia · ASTRA Bolivia",
  description: "Portal interno de tareas del equipo de ASTRA Bolivia",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={outfit.variable}>
      <body className="min-h-screen bg-fondo font-sans text-tinta">{children}</body>
    </html>
  );
}
