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
      <p role="alert" className="mt-3 rounded-xl bg-[#f7e3e1] px-3.5 py-2.5 text-sm text-[#8a2a24]">
        {estado.error}
      </p>
    );
  }
  if (estado.clave) return <ClaveTemporal estado={estado} />;
  if (estado.ok) {
    return (
      <p role="status" className="mt-3 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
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
    <div className="mt-3 rounded-2xl bg-noche p-5 text-sm text-white">
      <p className="font-semibold text-dorado">{estado.ok}</p>
      <p className="mt-1 text-slate-300">
        Contraseña temporal para <strong>{estado.correo}</strong>:
      </p>
      <p className="mt-2 select-all rounded-xl bg-white px-3.5 py-2.5 font-mono text-base tracking-wider text-noche">
        {estado.clave}
      </p>
      <p className="mt-2 text-xs text-slate-300">
        Envíasela por un canal privado. No se volverá a mostrar; al entrar, la persona creará su propia contraseña.
      </p>
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(mensaje);
          setCopiado(true);
        }}
        className="mt-3 rounded-full bg-dorado px-4 py-2 text-xs font-semibold text-noche hover:bg-white"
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
    primario: "bg-noche text-white hover:bg-noche-suave",
    secundario: "bg-white text-noche ring-1 ring-linea hover:bg-fondo",
    peligro: "bg-white text-rojo ring-1 ring-[#ecc7c3] hover:bg-[#f7e3e1]",
  }[variante];
  return (
    <button
      type="submit"
      disabled={pending}
      className={`inline-flex items-center justify-center rounded-full px-5 py-2.5 text-sm font-medium transition disabled:opacity-60 ${estilos} ${className}`}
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

/** Botón de un clic que ejecuta una acción del servidor y muestra el resultado. */
export function BotonAccion({
  accion,
  children,
  variante = "primario",
  className = "",
}: {
  accion: () => Promise<Estado>;
  children: ReactNode;
  variante?: "primario" | "secundario" | "peligro";
  className?: string;
}) {
  const [estado, despachar] = useActionState(async () => accion(), {} as Estado);
  return (
    <form action={despachar} className={className}>
      <Boton variante={variante}>{children}</Boton>
      <Mensaje estado={estado} />
    </form>
  );
}
