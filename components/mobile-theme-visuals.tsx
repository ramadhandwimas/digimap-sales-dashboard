"use client";
import type {ReactNode} from "react";
import type {ThemeArtwork as Artwork} from "@/lib/m238-theme-presets";

// Paint-only art: it never captures pointer events or adds a network request.
// The same CSS and markup are used by the actual mobile shell and the demo.
export function ThemeArtwork({artwork}:{artwork:Artwork}){
 if(artwork==="none")return null;
 return <span className="m238-theme-artwork" data-artwork={artwork} aria-hidden="true"><i/><i/><i/></span>;
}
export function ThemeStage({children}:{children:ReactNode}){
 return <div className="m238-theme-stage">{children}</div>;
}
