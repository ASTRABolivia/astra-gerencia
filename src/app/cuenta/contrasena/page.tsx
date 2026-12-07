import Link from "next/link";
import { Boton, Formulario } from "@/components/formulario";
import { Marca } from "@/components/marca";
import { campo, etiqueta } from "@/components/ui";
import { cambiarClave } from "@/lib/acciones/auth";
import { nombreDe } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";

export default async function CambiarClavePage() {
  const { perfil } = await obtenerSesion({ permitirCambioClave: true });
  const obligatorio = perfil.debe_cambiar_clave;

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--noche)] px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Marca claro />
        </div>
        <div className="rounded-2xl bg-white p-7 shadow-xl">
          <h1 className="text-lg font-semibold text-slate-900">
            {obligatorio ? `Bienvenido, ${nombreDe(perfil).split(" ")[0]}` : "Cambiar contraseña"}
          </h1>
          <p className="mt-1 mb-6 text-sm text-slate-500">
            {obligatorio
              ? "Antes de seguir, crea tu propia contraseña. Solo tú la sabrás."
              : "Elige una contraseña nueva de al menos 8 caracteres."}
          </p>
          <Formulario accion={cambiarClave} className="space-y-4">
            <div>
              <label htmlFor="clave" className={etiqueta}>Nueva contraseña</label>
              <input id="clave" name="clave" type="password" minLength={8} autoComplete="new-password" required className={campo} />
            </div>
            <div>
              <label htmlFor="repetir" className={etiqueta}>Repítela</label>
              <input id="repetir" name="repetir" type="password" minLength={8} autoComplete="new-password" required className={campo} />
            </div>
            <Boton className="w-full">Guardar contraseña</Boton>
          </Formulario>
        </div>
        {!obligatorio && (
          <p className="mt-6 text-center text-xs">
            <Link href="/" className="text-slate-400 hover:text-white">← Volver al portal</Link>
          </p>
        )}
      </div>
    </div>
  );
}
