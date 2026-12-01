const DNI_SEPARATORS = /[.\-\s]/g;

const dniFormatter = new Intl.NumberFormat("es-AR", { useGrouping: true });

export function removeDniSeparators(candidate: string): string {
  return candidate.replace(DNI_SEPARATORS, "");
}

export function formatDni(digits: string): string {
  return dniFormatter.format(Number(digits));
}

const DNI_LIKE_SEARCH = /^[\d.\-\s]+$/;

// Una búsqueda que parece un DNI se compara sin separadores, como se guarda (RN-10).
export function toDniSearchTerm(search: string): string {
  return DNI_LIKE_SEARCH.test(search) ? removeDniSeparators(search) : search;
}
