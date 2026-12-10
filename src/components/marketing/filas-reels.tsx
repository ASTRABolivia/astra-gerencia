"use client";

import { useState } from "react";
import { campo, etiqueta } from "@/components/ui";

/** Reels de una sesión de grabación: cuántos, con su título y descripción. */
export function FilasReels({ inicial = 6 }: { inicial?: number }) {
  const [n, setN] = useState(inicial);
  return (
    <div className="space-y-3">
      <label className="flex items-center gap-3">
        <span className={etiqueta}>¿Cuántos reels se graban?</span>
        <input
          type="number"
          min={1}
          max={20}
          value={n}
          onChange={(e) => setN(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
          className={`${campo} !mt-0 w-24`}
        />
      </label>
      <ol className="space-y-3">
        {Array.from({ length: n }, (_, i) => (
          <li key={i} className="grid gap-2 rounded-xl bg-fondo p-3 ring-1 ring-linea sm:grid-cols-[2rem_minmax(0,1fr)_minmax(0,1.4fr)] sm:items-start">
            <span className="flex size-8 items-center justify-center rounded-full bg-violet-600 text-sm font-bold text-white">{i + 1}</span>
            <input name="reel_titulo" required maxLength={160} placeholder="Título del reel" aria-label={`Título del reel ${i + 1}`} className={`${campo} !mt-0`} />
            <textarea name="reel_descripcion" rows={1} placeholder="De qué trata (opcional)" aria-label={`Descripción del reel ${i + 1}`} className={`${campo} !mt-0`} />
          </li>
        ))}
      </ol>
    </div>
  );
}
