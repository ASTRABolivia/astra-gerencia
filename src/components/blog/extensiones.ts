"use client";

import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { VistaFigura } from "./vista-figura";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    destacado: { alternarDestacado: () => ReturnType };
    sabiasQue: { alternarSabiasQue: () => ReturnType };
    figura: { insertarFigura: (attrs: { src: string; alt?: string; pie?: string }) => ReturnType };
  }
}

/** Frase destacada: una frase grande y centrada para remarcar una idea. */
export const Destacado = Node.create({
  name: "destacado",
  group: "block",
  content: "paragraph+",
  defining: true,
  parseHTML: () => [{ tag: "blockquote.destacado", priority: 100 }],
  renderHTML: ({ HTMLAttributes }) => ["blockquote", mergeAttributes(HTMLAttributes, { class: "destacado" }), 0],
  addCommands() {
    return { alternarDestacado: () => ({ commands }) => commands.toggleWrap(this.name) };
  },
});

/** Bloque naranja "¿Sabías que…?" (el título lo pone el diseño). */
export const SabiasQue = Node.create({
  name: "sabiasQue",
  group: "block",
  content: "paragraph+",
  defining: true,
  parseHTML: () => [{ tag: "aside.sabias-que" }],
  renderHTML: ({ HTMLAttributes }) => ["aside", mergeAttributes(HTMLAttributes, { class: "sabias-que" }), 0],
  addCommands() {
    return { alternarSabiasQue: () => ({ commands }) => commands.toggleWrap(this.name) };
  },
});

/** Imagen con pie de foto y texto alternativo. */
export const Figura = Node.create({
  name: "figura",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return { src: { default: null }, alt: { default: "" }, pie: { default: "" } };
  },
  parseHTML: () => [
    {
      tag: "figure",
      getAttrs: (el) => {
        const img = (el as HTMLElement).querySelector("img");
        if (!img) return false;
        return {
          src: img.getAttribute("src"),
          alt: img.getAttribute("alt") ?? "",
          pie: (el as HTMLElement).querySelector("figcaption")?.textContent ?? "",
        };
      },
    },
    { tag: "img[src]", getAttrs: (el) => ({ src: (el as HTMLElement).getAttribute("src"), alt: (el as HTMLElement).getAttribute("alt") ?? "" }) },
  ],
  renderHTML: ({ node }) => {
    const { src, alt, pie } = node.attrs as { src: string; alt: string; pie: string };
    return pie ? ["figure", ["img", { src, alt }], ["figcaption", {}, pie]] : ["figure", ["img", { src, alt }]];
  },
  addNodeView() {
    return ReactNodeViewRenderer(VistaFigura);
  },
  addCommands() {
    return {
      insertarFigura:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs }),
    };
  },
});
