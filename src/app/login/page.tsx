import { redirect } from "next/navigation";
import { PantallaAcceso } from "@/components/pantalla-acceso";
import { crearCliente } from "@/lib/supabase/server";
import { FormularioLogin } from "./formulario-login";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ motivo?: string }> }) {
  const { motivo } = await searchParams;
  const supabase = await crearCliente();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect("/");

  const aviso = motivo === "inactivo" ? "Tu cuenta no está activa. Habla con el administrador." : undefined;

  return (
    <PantallaAcceso
      titulo="Bienvenido"
      subtitulo="Entra con el correo y la contraseña que te dio el administrador"
      pie="¿Olvidaste tu contraseña? Pide al administrador que la restablezca."
    >
      <FormularioLogin aviso={aviso} />
    </PantallaAcceso>
  );
}
