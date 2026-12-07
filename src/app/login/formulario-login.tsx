"use client";

import { useActionState } from "react";
import { Boton, Mensaje } from "@/components/formulario";
import { campo, etiqueta } from "@/components/ui";
import { iniciarSesion } from "@/lib/acciones/auth";

export function FormularioLogin({ aviso }: { aviso?: string }) {
  const [estado, despachar] = useActionState(iniciarSesion, aviso ? { error: aviso } : {});
  return (
    <form action={despachar} className="space-y-4">
      <div>
        <label htmlFor="email" className={etiqueta}>Correo</label>
        <input id="email" name="email" type="email" autoComplete="email" required className={campo} placeholder="nombre@astrabolivia.org" />
      </div>
      <div>
        <label htmlFor="password" className={etiqueta}>Contraseña</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className={campo} />
      </div>
      <Boton className="w-full">Entrar</Boton>
      <Mensaje estado={estado} />
    </form>
  );
}
