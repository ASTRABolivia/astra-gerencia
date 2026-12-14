import type { ReactNode } from "react";
import { PildoraEvento } from "@/components/finanzas/campo-evento";
import { Pildora } from "@/components/finanzas/ui";
import { ESTADOS_SOLICITUD, FACTURAS, TIPOS_SOLICITUD, bs, entidad, opcion, type Solicitud } from "@/lib/finanzas";
import { fecha, nombreDe } from "@/lib/formato";

/** Tarjeta de una solicitud de fondos (vista de Finanzas y vista de quien la pidió). */
export function TarjetaSolicitud({ s, mostrarSolicitante = true, children }: { s: Solicitud; mostrarSolicitante?: boolean; children?: ReactNode }) {
  const e = opcion(ESTADOS_SOLICITUD, s.estado);
  const f = opcion(FACTURAS, s.factura);
  return (
    <li className="rounded-2xl bg-white p-5 ring-1 ring-linea">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-rojo">
            {opcion(TIPOS_SOLICITUD, s.tipo).texto} · {s.area?.nombre ?? "General"} · Fondos de {entidad(s.caja).texto}
          </p>
          <p className="mt-1 text-lg font-bold leading-snug text-noche">{s.concepto}</p>
          {s.evento && <p className="mt-1.5"><PildoraEvento evento={s.evento} /></p>}
        </div>
        <div className="text-right">
          <p className="text-xl font-extrabold tabular-nums text-noche">{bs(s.monto)}</p>
          <Pildora clase={e.clase}>{e.texto}</Pildora>
        </div>
      </div>
      {s.detalle && <p className="mt-3 whitespace-pre-wrap rounded-xl bg-fondo px-3.5 py-2.5 text-sm text-noche">{s.detalle}</p>}
      <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gris">
        {mostrarSolicitante && <><span>Pidió <strong className="text-noche">{nombreDe(s.solicitante)}</strong></span>·</>}
        <span>{fecha(s.creado_en)}</span>
        {s.fecha_necesaria && <>·<span>Lo necesita para el {fecha(s.fecha_necesaria)}</span></>}
        <Pildora clase={f.clase}>{f.texto}</Pildora>
        ·
        {/* Descarga directa (no es una página): <a> y no Link. Ruta con basePath. */}
        <a href={`/gerencia/solicitudes/${s.id}/word`} download className="font-semibold text-rojo hover:underline" title="Descargar en Word con el membrete de ASTRA">
          ⬇ Word
        </a>
      </p>
      {(s.revisor || s.comentario) && (
        <p className="mt-2 text-xs text-gris">
          {s.revisor && <>Revisó {nombreDe(s.revisor)}{s.revisado_en && ` el ${fecha(s.revisado_en)}`}. </>}
          {s.comentario && <span className="text-noche">“{s.comentario}”</span>}
        </p>
      )}
      {children}
    </li>
  );
}
