"use client";

import { useState } from "react";
import { CampoEvento } from "@/components/finanzas/campo-evento";
import { campo, etiqueta } from "@/components/ui";
import { FACTURAS, METODOS, categoriasDe, entidad, type Caja, type EventoFin, type Movimiento, type TipoMovimiento } from "@/lib/finanzas-opciones";

/** Campos para registrar o editar un ingreso o gasto de una entidad (ASTRA, OAS o Patiño). */
export function CamposMovimiento({
  caja,
  hoy,
  areas = [],
  eventos = [],
  m,
}: {
  caja: Caja;
  hoy: string;
  areas?: { id: string; nombre: string }[];
  eventos?: EventoFin[];
  m?: Movimiento;
}) {
  const [tipo, setTipo] = useState<TipoMovimiento>(m?.tipo ?? "gasto");
  const [factura, setFactura] = useState<string>(m?.factura ?? "");
  const categorias = categoriasDe(caja, tipo);
  const id = (k: string) => `${k}-${m?.id ?? "nuevo"}-${caja}`;

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="caja" value={caja} />
      <fieldset className="sm:col-span-2">
          <legend className={etiqueta}>Tipo</legend>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {(["ingreso", "gasto"] as const).map((t) => (
              <label key={t} className="cursor-pointer">
                <input type="radio" name="tipo" value={t} checked={tipo === t} onChange={() => setTipo(t)} className="peer sr-only" />
                <span
                  className={`block rounded-xl px-2 py-2 text-center text-sm font-semibold ring-1 transition ${
                    tipo === t
                      ? t === "ingreso"
                        ? "bg-emerald-700 text-white ring-emerald-700"
                        : "bg-rojo text-white ring-rojo"
                      : "bg-white text-gris ring-linea"
                  } peer-focus-visible:ring-2 peer-focus-visible:ring-dorado`}
                >
                  {t === "ingreso" ? "↓ Ingreso" : "↑ Gasto"}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      <label htmlFor={id("monto")} className={etiqueta}>
        Monto (Bs)
        <input id={id("monto")} name="monto" required inputMode="decimal" defaultValue={m ? Number(m.monto).toFixed(2).replace(".", ",") : ""} className={campo} placeholder="0,00" />
      </label>
      <label htmlFor={id("fecha")} className={etiqueta}>
        Fecha
        <input id={id("fecha")} name="fecha" type="date" required defaultValue={m?.fecha ?? hoy} className={campo} />
      </label>
      <label htmlFor={id("concepto")} className={`${etiqueta} sm:col-span-2`}>
        Concepto
        <input
          id={id("concepto")}
          name="concepto"
          required
          maxLength={160}
          defaultValue={m?.concepto}
          className={campo}
          placeholder={
            caja === "oas"
              ? tipo === "ingreso" ? "Ej.: Aporte de FESA, gestión 2027" : "Ej.: Mantenimiento del telescopio"
              : caja === "patino"
                ? tipo === "ingreso" ? "Ej.: Talleres de noviembre con la Fundación Patiño" : "Ej.: Materiales para el taller"
                : tipo === "ingreso" ? "Ej.: Taller de cohetería, Colegio X" : "Ej.: Compra de tubos de cartón"
          }
        />
      </label>
      <label htmlFor={id("categoria")} className={etiqueta}>
        Categoría
        <select key={tipo} id={id("categoria")} name="categoria" defaultValue={m?.tipo === tipo ? m.categoria : categorias[0].valor} className={campo}>
          {categorias.map((c) => (
            <option key={c.valor} value={c.valor}>{c.texto}</option>
          ))}
        </select>
      </label>
      <label htmlFor={id("area")} className={etiqueta}>
        Área
        <select id={id("area")} name="area_id" defaultValue={m?.area_id ?? ""} className={campo}>
          <option value="">General ({entidad(caja).texto})</option>
          {areas.map((a) => (
            <option key={a.id} value={a.id}>{a.nombre}</option>
          ))}
        </select>
      </label>
      <label htmlFor={id("metodo")} className={etiqueta}>
        Método
        <select id={id("metodo")} name="metodo" defaultValue={m?.metodo ?? "efectivo"} className={campo}>
          {METODOS.map((x) => (
            <option key={x.valor} value={x.valor}>{x.texto}</option>
          ))}
        </select>
      </label>
      <fieldset>
        <legend className={etiqueta}>Factura</legend>
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          {FACTURAS.map((f) => (
            <label key={f.valor} className="cursor-pointer">
              <input type="radio" name="factura" value={f.valor} required checked={factura === f.valor} onChange={() => setFactura(f.valor)} className="peer sr-only" />
              <span className="block rounded-xl bg-white px-2 py-2 text-center text-sm font-semibold text-gris ring-1 ring-linea transition peer-checked:bg-noche peer-checked:text-white peer-checked:ring-noche peer-focus-visible:ring-2 peer-focus-visible:ring-dorado">
                {f.texto}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {factura === "con" && (
        <label htmlFor={id("nro")} className={`${etiqueta} sm:col-span-2`}>
          N.º de factura (opcional)
          <input id={id("nro")} name="nro_factura" maxLength={40} defaultValue={m?.nro_factura ?? ""} className={campo} placeholder="Ej.: 001234" />
        </label>
      )}
      <CampoEvento id={id("evento")} eventos={eventos} valor={m?.evento_id} className="sm:col-span-2" ayuda="¿Este dinero entró o salió por un evento? Vincúlalo para saber a dónde fue." />
      <label htmlFor={id("notas")} className={`${etiqueta} sm:col-span-2`}>
        Notas
        <input id={id("notas")} name="notas" defaultValue={m?.notas ?? ""} className={campo} placeholder="Proveedor, detalle, quién pagó…" />
      </label>
    </div>
  );
}
