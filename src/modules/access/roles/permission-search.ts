import { normalizeForSearch } from "@/platform/list-query";

import {
  findActionKeywords,
  type PermissionEntry,
  type PermissionModule,
  type PermissionModuleSection,
} from "./permission-modules";

// Por debajo de cinco letras, tolerar un error confunde palabras distintas, como "ver" y "ser".
const TYPO_TOLERANT_MIN_LENGTH = 5;
const WORD_SEPARATOR = /[^\p{L}\p{N}]+/u;

function toWords(texts: readonly string[]): string[] {
  return texts.flatMap((text) =>
    normalizeForSearch(text)
      .split(WORD_SEPARATOR)
      .filter((word) => word !== ""),
  );
}

export function toSearchTokens(query: string): string[] {
  return toWords([query]);
}

function isWithinOneEdit(first: string, second: string): boolean {
  if (Math.abs(first.length - second.length) > 1) {
    return false;
  }
  let firstIndex = 0;
  let secondIndex = 0;
  let edits = 0;
  while (firstIndex < first.length && secondIndex < second.length) {
    if (first[firstIndex] === second[secondIndex]) {
      firstIndex += 1;
      secondIndex += 1;
      continue;
    }
    edits += 1;
    if (edits > 1) {
      return false;
    }
    if (first.length >= second.length) {
      firstIndex += 1;
    }
    if (second.length >= first.length) {
      secondIndex += 1;
    }
  }
  return (
    edits + (first.length - firstIndex) + (second.length - secondIndex) <= 1
  );
}

// Una parte de la palabra alcanza; desde cinco letras, también con una letra de más, de menos o cambiada.
function matchesWord(token: string, word: string): boolean {
  if (word.includes(token)) {
    return true;
  }
  if (token.length < TYPO_TOLERANT_MIN_LENGTH) {
    return false;
  }
  return [token.length - 1, token.length, token.length + 1].some((length) =>
    isWithinOneEdit(token, word.slice(0, length)),
  );
}

function matchesEveryToken(
  tokens: readonly string[],
  words: readonly string[],
): boolean {
  return tokens.every((token) =>
    words.some((word) => matchesWord(token, word)),
  );
}

function findMatchingPermissions(
  tokens: readonly string[],
  module: PermissionModule,
  section: PermissionModuleSection,
): PermissionEntry[] {
  return section.permissions.filter((permission) =>
    matchesEveryToken(
      tokens,
      toWords([
        module.label,
        ...module.keywords,
        section.title ?? "",
        ...section.keywords,
        permission.label,
        ...findActionKeywords(permission.key),
      ]),
    ),
  );
}

// RF-ROL-06: sin tildes ni mayúsculas, en cualquier orden, con partes de palabras y palabras clave.
export function searchPermissionModules(
  modules: readonly PermissionModule[],
  query: string,
): PermissionModule[] {
  const tokens = toSearchTokens(query);
  if (tokens.length === 0) {
    return [];
  }
  return modules.flatMap((module) => {
    const sections = module.sections.flatMap((section) => {
      const permissions = findMatchingPermissions(tokens, module, section);
      return permissions.length > 0 ? [{ ...section, permissions }] : [];
    });
    return sections.length > 0 ? [{ ...module, sections }] : [];
  });
}
