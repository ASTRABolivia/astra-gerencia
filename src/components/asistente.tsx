"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";

type Mensaje = { rol: "usuario" | "asistente"; texto: string };

const URL_ASISTENTE = "/gerencia/api/asistente";
const SUGERENCIAS = ["¿Cómo pido prestado algo del inventario?", "¿Hay tijeras disponibles?", "¿Cómo van mis pedidos?", "¿Cómo solicito fondos?"];

/** Texto en línea: **negrita** y [enlace](/ruta) (solo rutas internas del portal). */
function enLinea(texto: string): ReactNode[] {
  const partes: ReactNode[] = [];
  const patron = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let ultimo = 0;
  for (const m of texto.matchAll(patron)) {
    if (m.index > ultimo) partes.push(texto.slice(ultimo, m.index));
    if (m[1]) partes.push(<b key={m.index} className="font-semibold text-noche">{m[1]}</b>);
    else if (m[3].startsWith("/") && !m[3].startsWith("//")) {
      partes.push(
        <Link key={m.index} href={m[3]} className="font-semibold text-rojo underline underline-offset-2">
          {m[2]}
        </Link>,
      );
    } else partes.push(m[2]);
    ultimo = m.index + m[0].length;
  }
  if (ultimo < texto.length) partes.push(texto.slice(ultimo));
  return partes;
}

/** Markdown muy simple: párrafos, listas con viñetas o números y títulos. */
function Formato({ texto }: { texto: string }) {
  const bloques: ReactNode[] = [];
  let lista: { ordenada: boolean; items: string[] } | null = null;
  const cerrarLista = () => {
    if (!lista) return;
    const Tag = lista.ordenada ? "ol" : "ul";
    bloques.push(
      <Tag key={bloques.length} className={`${lista.ordenada ? "list-decimal" : "list-disc"} space-y-1 pl-5`}>
        {lista.items.map((t, i) => <li key={i}>{enLinea(t)}</li>)}
      </Tag>,
    );
    lista = null;
  };
  for (const linea of texto.split("\n")) {
    const vineta = linea.match(/^\s*[-*•]\s+(.*)/);
    const numero = linea.match(/^\s*\d+[.)]\s+(.*)/);
    if (vineta || numero) {
      const ordenada = Boolean(numero);
      if (lista && lista.ordenada !== ordenada) cerrarLista();
      lista ??= { ordenada, items: [] };
      lista.items.push((vineta ?? numero)![1]);
      continue;
    }
    cerrarLista();
    if (!linea.trim()) continue;
    const titulo = linea.match(/^#{1,4}\s+(.*)/);
    bloques.push(
      titulo ? <p key={bloques.length} className="font-semibold text-noche">{enLinea(titulo[1])}</p> : <p key={bloques.length}>{enLinea(linea)}</p>,
    );
  }
  cerrarLista();
  return <div className="space-y-2">{bloques.map((b, i) => <Fragment key={i}>{b}</Fragment>)}</div>;
}

/** Botón flotante "¿Ayuda?" con el chat del asistente (Claude). */
export function Asistente({ nombre }: { nombre: string }) {
  const ruta = usePathname();
  const [abierto, setAbierto] = useState(false);
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [texto, setTexto] = useState("");
  const [esperando, setEsperando] = useState(false);
  const final = useRef<HTMLDivElement>(null);
  const entrada = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    final.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [mensajes, esperando, abierto]);
  useEffect(() => {
    if (abierto) entrada.current?.focus();
  }, [abierto]);
  // En el celular el chat tapa la página: al seguir un enlace se cierra (la conversación queda).
  useEffect(() => {
    if (window.innerWidth < 640) setAbierto(false);
  }, [ruta]);

  async function enviar(pregunta: string) {
    const limpia = pregunta.trim();
    if (!limpia || esperando) return;
    const nuevos: Mensaje[] = [...mensajes, { rol: "usuario", texto: limpia.slice(0, 2000) }];
    setMensajes(nuevos);
    setTexto("");
    setEsperando(true);
    let respuesta: string;
    try {
      const r = await fetch(URL_ASISTENTE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mensajes: nuevos, ruta }),
      });
      const datos = r.headers.get("content-type")?.includes("application/json") ? ((await r.json()) as { texto?: string }) : null;
      respuesta = datos?.texto ?? "Tu sesión terminó. Recarga la página e inicia sesión otra vez.";
    } catch {
      respuesta = "No pude conectarme. Revisa tu internet e intenta de nuevo.";
    }
    setMensajes((m) => [...m, { rol: "asistente", texto: respuesta }]);
    setEsperando(false);
  }

  return (
    <>
      {!abierto && (
        <button
          onClick={() => setAbierto(true)}
          className="fixed right-4 bottom-4 z-40 flex items-center gap-2 rounded-full bg-noche px-4 py-3 text-sm font-semibold text-white shadow-lg ring-1 ring-dorado/40 hover:bg-[#0b1240] sm:right-6 sm:bottom-6"
          aria-label="Abrir el asistente de ayuda"
        >
          <span className="grid size-6 place-items-center rounded-full bg-dorado text-xs font-extrabold text-noche">?</span>
          ¿Ayuda?
        </button>
      )}

      {abierto && (
        <section
          className="fixed inset-x-0 bottom-0 z-40 flex h-[85dvh] flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl ring-1 ring-linea sm:inset-x-auto sm:right-6 sm:bottom-6 sm:h-[36rem] sm:w-[24rem] sm:rounded-2xl"
          aria-label="Asistente de ayuda"
        >
          <header className="flex items-center justify-between gap-3 bg-noche px-4 py-3 text-white">
            <div>
              <p className="text-sm font-semibold">Asistente del portal</p>
              <p className="text-[11px] text-dorado">Te ayuda a usar el portal y el inventario</p>
            </div>
            <div className="flex items-center gap-1">
              {mensajes.length > 0 && (
                <button onClick={() => setMensajes([])} className="rounded-full px-2.5 py-1 text-xs text-slate-300 hover:text-white" disabled={esperando}>
                  Nueva
                </button>
              )}
              <button onClick={() => setAbierto(false)} className="rounded-full px-2.5 py-1 text-lg leading-none text-slate-300 hover:text-white" aria-label="Cerrar">
                ×
              </button>
            </div>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto bg-fondo px-4 py-4 text-sm leading-relaxed text-[#2b3150]">
            <div className="rounded-2xl rounded-tl-sm bg-white px-3.5 py-2.5 ring-1 ring-linea">
              <p>
                Hola{nombre ? `, ${nombre.split(" ")[0]}` : ""}. Pregúntame cómo usar el portal: el inventario, tus tareas, cómo pedir fondos… También puedo revisar si algo está en el inventario o cómo van tus pedidos.
              </p>
            </div>
            {mensajes.length === 0 && (
              <div className="flex flex-wrap gap-1.5">
                {SUGERENCIAS.map((s) => (
                  <button key={s} onClick={() => enviar(s)} className="rounded-full bg-white px-3 py-1.5 text-left text-xs text-noche ring-1 ring-linea hover:ring-noche">
                    {s}
                  </button>
                ))}
              </div>
            )}
            {mensajes.map((m, i) =>
              m.rol === "usuario" ? (
                <div key={i} className="ml-8 rounded-2xl rounded-tr-sm bg-noche px-3.5 py-2.5 whitespace-pre-wrap text-white">
                  {m.texto}
                </div>
              ) : (
                <div key={i} className="mr-4 rounded-2xl rounded-tl-sm bg-white px-3.5 py-2.5 ring-1 ring-linea">
                  <Formato texto={m.texto} />
                </div>
              ),
            )}
            {esperando && (
              <div className="mr-4 inline-flex items-center gap-1 rounded-2xl rounded-tl-sm bg-white px-3.5 py-3 ring-1 ring-linea" aria-label="Escribiendo">
                <span className="size-1.5 animate-bounce rounded-full bg-gris [animation-delay:-0.3s]" />
                <span className="size-1.5 animate-bounce rounded-full bg-gris [animation-delay:-0.15s]" />
                <span className="size-1.5 animate-bounce rounded-full bg-gris" />
              </div>
            )}
            <div ref={final} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              enviar(texto);
            }}
            className="flex items-end gap-2 border-t border-linea bg-white p-3"
          >
            <textarea
              ref={entrada}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  enviar(texto);
                }
              }}
              rows={1}
              maxLength={2000}
              placeholder="Escribe tu pregunta…"
              className="max-h-28 min-h-10 flex-1 resize-none rounded-xl bg-fondo px-3 py-2.5 text-sm text-noche ring-1 ring-linea outline-none focus:ring-noche"
            />
            <button disabled={esperando || !texto.trim()} className="rounded-xl bg-rojo px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40">
              Enviar
            </button>
          </form>
          <p className="bg-white px-3 pb-2 text-center text-[10px] text-gris">Es una inteligencia artificial (Claude) y puede equivocarse. Lo importante, confírmalo con tu jefe de área.</p>
        </section>
      )}
    </>
  );
}
