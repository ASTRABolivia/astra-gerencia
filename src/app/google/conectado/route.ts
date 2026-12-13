import { NextResponse, type NextRequest } from "next/server";
import { DOMINIO_GOOGLE, canjearCodigo, leerConexion, prepararDrive, respaldarAcademy } from "@/lib/google";
import { exigirAdmin } from "@/lib/sesion";
import { crearClienteAdmin } from "@/lib/supabase/server";

/** Google vuelve aquí después de que la cuenta de ASTRA dio (o no) el permiso. */
export async function GET(request: NextRequest) {
  const { perfil } = await exigirAdmin();
  const ir = (resultado: string, detalle = "") => {
    const r = NextResponse.redirect(
      new URL(`/gerencia/equipo?google=${resultado}${detalle ? `&detalle=${encodeURIComponent(detalle)}` : ""}#google`, request.url),
    );
    r.cookies.delete({ name: "g_estado", path: "/gerencia/google" });
    return r;
  };

  const p = request.nextUrl.searchParams;
  if (p.get("error")) return ir("cancelado");
  const code = p.get("code");
  const estado = p.get("state");
  if (!code || !estado || estado !== request.cookies.get("g_estado")?.value) return ir("error", "El enlace venció. Vuelve a pulsar «Conectar con Google».");

  try {
    const volver = new URL("/gerencia/google/conectado", request.url).toString();
    const t = await canjearCodigo(code, volver);
    if (t.dominio !== DOMINIO_GOOGLE) return ir("error", `Usa una cuenta de ${DOMINIO_GOOGLE} (entraste con ${t.email || "otra cuenta"}).`);
    if (!t.alcances.includes("drive.file")) return ir("error", "Falta marcar el permiso de Google Drive. Vuelve a intentarlo y deja marcadas todas las casillas.");
    if (!t.refreshToken) return ir("error", "Google no entregó el permiso permanente. Vuelve a intentarlo.");

    const antes = await leerConexion();
    const misma = antes?.cuenta === t.email;
    const admin = crearClienteAdmin();
    const { error } = await admin.from("google_conexion").upsert(
      {
        id: 1,
        cuenta: t.email,
        refresh_token: t.refreshToken,
        // Si cambia la cuenta, las carpetas de la anterior ya no se pueden usar (drive.file).
        carpeta_raiz_id: misma ? antes?.carpeta_raiz_id ?? null : null,
        hoja_academy_id: misma ? antes?.hoja_academy_id ?? null : null,
        respaldo_pendiente: true,
        ultimo_error: null,
        conectado_por: perfil.id,
        conectado_en: new Date().toISOString(),
      },
      { onConflict: "id" },
    );
    if (error) return ir("error", "No se pudo guardar la conexión.");
    if (!misma) await admin.from("google_carpetas").delete().neq("clave", "");

    await prepararDrive();
    const r = await respaldarAcademy({ forzar: true });
    return ir(r.ok ? "ok" : "error", r.ok ? "" : r.mensaje);
  } catch (e) {
    return ir("error", e instanceof Error ? e.message.slice(0, 200) : "Error desconocido");
  }
}
