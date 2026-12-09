"use client";

import { useRouter } from "next/navigation";

/** Control segmentado (una opción activa) hecho de enlaces. */
export function Segmentos({ opciones }: { opciones: { href: string; texto: string; activo: boolean }[] }) {
  const router = useRouter();
  return (
    <div role="group" className="inline-flex max-w-full overflow-x-auto rounded-full bg-fondo p-1 ring-1 ring-linea">
      {opciones.map((o) => (
        <button
          key={o.href}
          type="button"
          aria-pressed={o.activo}
          onClick={() => router.push(o.href)}
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${o.activo ? "bg-noche text-white shadow-sm" : "text-gris hover:text-noche"}`}
        >
          {o.texto}
        </button>
      ))}
    </div>
  );
}

/** Lista desplegable que cambia de página al elegir. */
export function SelectorEnlaces({ etiqueta, valor, opciones }: { etiqueta: string; valor: string; opciones: { valor: string; texto: string; href: string }[] }) {
  const router = useRouter();
  return (
    <label className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gris">
      {etiqueta}
      <select
        value={valor}
        onChange={(e) => router.push(opciones.find((o) => o.valor === e.target.value)?.href ?? "#")}
        className="rounded-full border-0 bg-white py-1.5 pr-8 pl-3.5 text-xs font-semibold normal-case tracking-normal text-noche ring-1 ring-linea focus:ring-2 focus:ring-noche focus:outline-none"
      >
        {opciones.map((o) => (
          <option key={o.valor} value={o.valor}>{o.texto}</option>
        ))}
      </select>
    </label>
  );
}
