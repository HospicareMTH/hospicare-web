"use client";

import { createContext, type ReactNode, useContext } from "react";

import type { SectionColor } from "@/components/shared/navigation";

const SectionScopeContext = createContext<SectionColor | null>(null);

// RNF-27: un bloque de Administración que pertenece a una sección con color lleva ese color.
export function SectionScope({
  color,
  className,
  children,
}: {
  color: SectionColor | null;
  className?: string;
  children: ReactNode;
}) {
  return (
    <SectionScopeContext.Provider value={color}>
      <div data-section-scope={color ?? undefined} className={className}>
        {children}
      </div>
    </SectionScopeContext.Provider>
  );
}

// Las ventanas se abren fuera del bloque: repiten su color dentro de su contenido.
export function InheritedSectionScope({ children }: { children: ReactNode }) {
  const color = useContext(SectionScopeContext);
  return (
    <div data-section-scope={color ?? undefined} className="contents">
      {children}
    </div>
  );
}
