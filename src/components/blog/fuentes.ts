import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";

/** Las mismas letras de la web (astrabolivia.org), para que el editor se vea como el artículo publicado. */
const titulo = Space_Grotesk({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-blog-titulo" });
const texto = Inter({ subsets: ["latin"], variable: "--font-blog-texto" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["500", "600"], variable: "--font-blog-mono" });

export const fuentesBlog = `${titulo.variable} ${texto.variable} ${mono.variable}`;
