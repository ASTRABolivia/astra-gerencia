import Link from "next/link";
import type { ReactNode } from "react";
import { Pildora } from "@/components/finanzas/ui";
import { ESTADOS_SOLICITUD, opcion } from "@/lib/finanzas-opciones";
import { fecha, nombreDe } from "@/lib/formato";
import { ESTADOS_PEDIDO, ORIGENES, TEXTO_ATENDIDO, TIPOS_PEDIDO, cant, nombrePedido, opcionInv, type Pedido } from "@/lib/inventario-opciones";

/** Tarjeta de un pedido de inventario (para quien pidió y para quien controla). */
export function TarjetaPedido({ p, mostrarSolicitante = true, children }: { p: Pedido; mostrarSolicitante?: boolean; children?: ReactNode }) {
  const e = opcionInv(ESTADOS_PEDIDO, p.estado);
  const tipo = opcionInv(TIPOS_PEDIDO, p.tipo);
  const unidad = p.unidad ?? p.producto?.unidad ?? "";
  return (
    <li className="rounded-2xl bg-white p-5 ring-1 ring-linea">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-rojo">
            N.º {p.numero} · {tipo.texto} · {p.area?.nombre ?? "General"}
          </p>
          <p className="mt-1 text-lg font-bold leading-snug text-noche">
            {p.producto ? <Link href={`/inventario/producto/${p.producto.id}`} className="hover:underline">{nombrePedido(p)}</Link> : nombrePedido(p)}
            {!p.producto && <span className="ml-2 align-middle text-xs font-semibold text-[#7a5410]">(nuevo, no está en el catálogo)</span>}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xl font-extrabold tabular-nums text-noche">{cant(p.cantidad)} <span className="text-sm font-medium text-gris">{unidad}</span></p>
          <Pildora clase={e.clase}>{p.estado === "atendido" ? TEXTO_ATENDIDO[p.tipo] : e.texto}</Pildora>
        </div>
      </div>
      {p.motivo && <p className="mt-3 whitespace-pre-wrap rounded-xl bg-fondo px-3.5 py-2.5 text-sm text-noche">{p.motivo}</p>}
      <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gris">
        {mostrarSolicitante && <><span>Pidió <strong className="text-noche">{nombreDe(p.solicitante)}</strong></span>·</>}
        <span>{fecha(p.creado_en)}</span>
        {p.fecha_necesaria && <>·<span>Para el {fecha(p.fecha_necesaria)}</span></>}
        {p.fecha_devolucion && <>·<span>Devuelve el <strong className="text-noche">{fecha(p.fecha_devolucion)}</strong></span></>}
        {p.costo_estimado && <>·<span>Costo aprox. Bs {Number(p.costo_estimado).toLocaleString("es-BO", { minimumFractionDigits: 2 })}</span></>}
        {p.origen && <>·<span>{opcionInv(ORIGENES, p.origen).texto}</span></>}
        {p.evento && <>·<span>★ {p.evento.titulo} ({fecha(p.evento.fecha)})</span></>}
      </p>
      {p.solicitud && (
        <p className="mt-2 text-xs text-gris">
          Solicitud de fondos a Finanzas: <Pildora clase={opcion(ESTADOS_SOLICITUD, p.solicitud.estado).clase}>{opcion(ESTADOS_SOLICITUD, p.solicitud.estado).texto}</Pildora>
        </p>
      )}
      {(p.revisor || p.comentario) && (
        <p className="mt-2 text-xs text-gris">
          {p.revisor && <>Revisó {nombreDe(p.revisor)}{p.revisado_en && ` el ${fecha(p.revisado_en)}`}. </>}
          {p.comentario && <span className="text-noche">“{p.comentario}”</span>}
        </p>
      )}
      {children}
    </li>
  );
}
