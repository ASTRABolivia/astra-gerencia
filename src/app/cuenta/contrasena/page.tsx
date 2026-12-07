import Link from "next/link";
import { Boton, Formulario } from "@/components/formulario";
import { PantallaAcceso } from "@/components/pantalla-acceso";
import { campo, etiqueta } from "@/components/ui";
import { cambiarClave } from "@/lib/acciones/auth";
import { nombreDe } from "@/lib/formato";
import { obtenerSesion } from "@/lib/sesion";

export default async function CambiarClavePage() {
  const { perfil } = await obtenerSesion({ permitirCambioClave: true });
  const obligatorio = perfil.debe_cambiar_clave;

  return (
    <PantallaAcceso
      titulo={obligatorio ? `Hola, ${nombreDe(perfil).split(" ")[0]}` : "Cambiar contraseña"}
      subtitulo={
        obligatorio
          ? "Antes de seguir, crea tu propia contraseña. Solo tú la sabrás."
          : "Elige una contraseña nueva de al menos 8 caracteres."
      }
      pie={
        !obligatorio && (
          <Link href="/" className="font-medium text-rojo hover:underline">
            ← Volver al portal
          </Link>
        )
      }
    >
      <Formulario accion={cambiarClave} className="space-y-5">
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
    </PantallaAcceso>
  );
}
