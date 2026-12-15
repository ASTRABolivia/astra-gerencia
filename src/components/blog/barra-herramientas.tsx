"use client";

import { useEditorState, type Editor } from "@tiptap/react";
import type { ReactNode } from "react";

const I = {
  resaltar: "M9 11l-6 6v3h9l3-3m3-11l3 3-8 8-6-6 8-8z",
  enlace: "M13.2 10.8a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.3-1.3m-.7-5.7a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.3 1.3",
  cita: "M7 7h4v4H8c0 2 1 3 3 3v2c-3 0-5-2-5-5V7zm8 0h4v4h-3c0 2 1 3 3 3v2c-3 0-5-2-5-5V7z",
  lista: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  numerada: "M10 6h10M10 12h10M10 18h10M4 5h1v4M4 9h2M4 14.5c0-.8.7-1.5 1.5-1.5S7 13.7 7 14.5c0 1-3 2-3 3.5h3",
  separador: "M4 12h2m4 0h4m4 0h2",
  imagen: "M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5M15 9.5a1.5 1.5 0 1 1 0-.01",
  deshacer: "M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3",
  rehacer: "M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3",
};

function Icono({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

function B({
  titulo,
  activo = false,
  onClick,
  children,
  disabled,
}: {
  titulo: string;
  activo?: boolean;
  onClick: () => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={titulo}
      aria-label={titulo}
      aria-pressed={activo}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()} // no quita la selección del texto
      onClick={onClick}
      className={`flex h-9 min-w-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2 text-sm transition disabled:opacity-35 ${
        activo ? "bg-[#eef4ff] text-[#2256c2]" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
      }`}
    >
      {children}
    </button>
  );
}

const Raya = () => <span className="mx-1 h-6 w-px shrink-0 bg-slate-200" aria-hidden />;

/** Barra de formato del editor (como la de Substack). */
export function BarraHerramientas({ editor, onImagen, subiendo }: { editor: Editor; onImagen: () => void; subiendo: boolean }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      negrita: e.isActive("bold"),
      cursiva: e.isActive("italic"),
      subrayado: e.isActive("underline"),
      tachado: e.isActive("strike"),
      resaltado: e.isActive("highlight"),
      enlace: e.isActive("link"),
      cita: e.isActive("blockquote"),
      destacado: e.isActive("destacado"),
      sabias: e.isActive("sabiasQue"),
      lista: e.isActive("bulletList"),
      numerada: e.isActive("orderedList"),
      deshacer: e.can().undo(),
      rehacer: e.can().redo(),
    }),
  });
  const c = () => editor.chain().focus();

  function enlace() {
    const actual = editor.getAttributes("link").href as string | undefined;
    const valor = window.prompt("Pega el enlace (deja vacío para quitarlo):", actual ?? "https://");
    if (valor === null) return;
    const limpio = valor.trim();
    if (!limpio || limpio === "https://") return c().extendMarkRange("link").unsetLink().run();
    const href = /^(https?:|mailto:)/i.test(limpio) ? limpio : `https://${limpio}`;
    c().extendMarkRange("link").setLink({ href }).run();
  }

  return (
    <div className="flex items-center gap-0.5 overflow-x-auto px-2 py-1.5" role="toolbar" aria-label="Formato del texto">
      <B titulo="Subtítulo" activo={s.h2} onClick={() => c().toggleHeading({ level: 2 }).run()}>
        <span className="font-semibold">H2</span>
      </B>
      <B titulo="Subtítulo pequeño" activo={s.h3} onClick={() => c().toggleHeading({ level: 3 }).run()}>
        <span className="text-xs font-semibold">H3</span>
      </B>
      <Raya />
      <B titulo="Negrita" activo={s.negrita} onClick={() => c().toggleBold().run()}>
        <span className="font-bold">B</span>
      </B>
      <B titulo="Cursiva" activo={s.cursiva} onClick={() => c().toggleItalic().run()}>
        <span className="font-serif italic">I</span>
      </B>
      <B titulo="Subrayado" activo={s.subrayado} onClick={() => c().toggleUnderline().run()}>
        <span className="underline">U</span>
      </B>
      <B titulo="Tachado" activo={s.tachado} onClick={() => c().toggleStrike().run()}>
        <span className="line-through">S</span>
      </B>
      <B titulo="Resaltar frase" activo={s.resaltado} onClick={() => c().toggleHighlight().run()}>
        <Icono d={I.resaltar} />
      </B>
      <B titulo="Enlace" activo={s.enlace} onClick={enlace}>
        <Icono d={I.enlace} />
      </B>
      <Raya />
      <B titulo="Cita" activo={s.cita} onClick={() => c().toggleBlockquote().run()}>
        <Icono d={I.cita} />
      </B>
      <B titulo="Frase destacada: grande y centrada" activo={s.destacado} onClick={() => c().alternarDestacado().run()}>
        <span className="text-xs font-semibold whitespace-nowrap">Frase destacada</span>
      </B>
      <B titulo="Bloque ¿Sabías que…?" activo={s.sabias} onClick={() => c().alternarSabiasQue().run()}>
        <span className="text-xs font-semibold whitespace-nowrap">¿Sabías que…?</span>
      </B>
      <Raya />
      <B titulo="Lista" activo={s.lista} onClick={() => c().toggleBulletList().run()}>
        <Icono d={I.lista} />
      </B>
      <B titulo="Lista numerada" activo={s.numerada} onClick={() => c().toggleOrderedList().run()}>
        <Icono d={I.numerada} />
      </B>
      <B titulo="Separador" onClick={() => c().setHorizontalRule().run()}>
        <Icono d={I.separador} />
      </B>
      <B titulo="Imagen" onClick={onImagen} disabled={subiendo}>
        <Icono d={I.imagen} />
        <span className="text-xs font-semibold">{subiendo ? "Subiendo…" : "Imagen"}</span>
      </B>
      <Raya />
      <B titulo="Deshacer" onClick={() => c().undo().run()} disabled={!s.deshacer}>
        <Icono d={I.deshacer} />
      </B>
      <B titulo="Rehacer" onClick={() => c().redo().run()} disabled={!s.rehacer}>
        <Icono d={I.rehacer} />
      </B>
    </div>
  );
}
