"use client";

import { useActionState, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { Estado } from "@/lib/tipos";

type Accion = (prev: Estado, fd: FormData) => Promise<Estado>;

export function Formulario({
  accion,
  children,
  className,
}: {
  accion: Accion;
  children: ReactNode;
  className?: string;
}) {
  const [estado, despachar] = useActionState(accion, {});
  return (
    <form action={despachar} className={className}>
      {children}
      <Mensaje estado={estado} />
    </form>
  );
}

export function Mensaje({ estado }: { estado: Estado }) {
  if (estado.error) {
    return (
      <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 ring-1 ring-rose-200">
        {estado.error}
      </p>
    );
  }
  if (estado.clave) return <ClaveTemporal estado={estado} />;
  if (estado.ok) {
    return (
      <p role="status" className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700 ring-1 ring-emerald-200">
        {estado.ok}
      </p>
    );
  }
  return null;
}

function ClaveTemporal({ estado }: { estado: Estado }) {
  const [copiado, setCopiado] = useState(false);
  const mensaje = `Hola, ya tienes acceso al portal de ASTRA.\nEntra en: ${typeof window !== "undefined" ? window.location.origin : ""}/gerencia\nCorreo: ${estado.correo}\nContraseña temporal: ${estado.clave}\nAl entrar te pedirá crear tu propia contraseña.`;
  return (
    <div className="mt-3 rounded-xl bg-amber-50 p-4 text-sm ring-1 ring-amber-200">
      <p className="font-medium text-amber-900">{estado.ok}</p>
      <p className="mt-1 text-amber-800">
        Contraseña temporal para <strong>{estado.correo}</strong>:
      </p>
      <p className="mt-2 select-all rounded-lg bg-white px-3 py-2 font-mono text-base tracking-wider text-slate-900 ring-1 ring-amber-200">
        {estado.clave}
      </p>
      <p className="mt-2 text-xs text-amber-800">
        Envíasela por un canal privado. No se volverá a mostrar; al entrar, la persona creará su propia contraseña.
      </p>
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(mensaje);
          setCopiado(true);
        }}
        className="mt-3 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
      >
        {copiado ? "Mensaje copiado ✓" : "Copiar mensaje para enviar"}
      </button>
    </div>
  );
}

export function Boton({
  children,
  variante = "primario",
  className = "",
}: {
  children: ReactNode;
  variante?: "primario" | "secundario" | "peligro";
  className?: string;
}) {
  const { pending } = useFormStatus();
  const estilos = {
    primario: "bg-[var(--marca)] text-white hover:bg-[var(--marca-oscuro)]",
    secundario: "bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50",
    peligro: "bg-white text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50",
  }[variante];
  return (
    <button
      type="submit"
      disabled={pending}
      className={`inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-medium transition disabled:opacity-60 ${estilos} ${className}`}
    >
      {pending ? "Guardando…" : children}
    </button>
  );
}

/** Botón que pide confirmación y luego ejecuta una acción del servidor. */
export function BotonConfirmar({
  accion,
  pregunta,
  children,
  variante = "peligro",
}: {
  accion: () => Promise<Estado>;
  pregunta: string;
  children: ReactNode;
  variante?: "primario" | "secundario" | "peligro";
}) {
  const [estado, despachar] = useActionState(async () => accion(), {} as Estado);
  return (
    <form
      action={despachar}
      onSubmit={(e) => {
        if (!window.confirm(pregunta)) e.preventDefault();
      }}
    >
      <Boton variante={variante} className="text-xs !px-3 !py-1.5">
        {children}
      </Boton>
      <Mensaje estado={estado} />
    </form>
  );
}
