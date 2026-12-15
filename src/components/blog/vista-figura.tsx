"use client";

import { NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react";

/** Cómo se ve una imagen dentro del editor: con su pie de foto y su descripción editables. */
export function VistaFigura({ node, updateAttributes, deleteNode, selected }: ReactNodeViewProps) {
  const { src, alt, pie } = node.attrs as { src: string; alt: string; pie: string };
  return (
    <NodeViewWrapper as="figure" className={`figura-editor group ${selected ? "seleccionada" : ""}`} data-drag-handle>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} draggable={false} />
      <div contentEditable={false} className="mt-2 space-y-1.5">
        <input
          value={pie}
          onChange={(e) => updateAttributes({ pie: e.target.value })}
          placeholder="Escribe un pie de foto (opcional)"
          className="w-full border-0 bg-transparent text-center text-sm text-[#475569] outline-none placeholder:text-slate-400"
        />
        <div className="flex items-center justify-center gap-2 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100 [.seleccionada_&]:opacity-100">
          <input
            value={alt}
            onChange={(e) => updateAttributes({ alt: e.target.value })}
            placeholder="Describe la imagen para quien no la ve"
            aria-label="Descripción de la imagen"
            className="w-72 rounded-lg border border-[#e5e9f0] bg-white px-2.5 py-1 text-xs text-slate-600 outline-none focus:border-[#2F6FEB]"
          />
          <button
            type="button"
            onClick={() => deleteNode()}
            className="rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-500 hover:bg-red-50 hover:text-red-700"
          >
            Quitar imagen
          </button>
        </div>
      </div>
    </NodeViewWrapper>
  );
}
