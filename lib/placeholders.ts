/**
 * Reperes de paragraphe d'une redaction.
 *
 * Le redacteur ecrit "§x.x" la ou un chapitre du document joint devra etre
 * pointe. D'une issue a l'autre le document est reedite : le chapitre change de
 * numero, mais rarement de place. L'endroit ou il se trouvait dans l'issue
 * precedente est donc l'indication la plus utile pour le retrouver.
 *
 * Cette indication s'ecrit entre crochets, collee au repere : "§x.x[5.4]".
 *
 * Collee plutot que rangee dans une colonne separee, pour une raison precise :
 * une liste "5.4 ; 9 ; 2.1" mise en face du texte se decale d'un cran des qu'un
 * repere est insere au milieu, sans que rien ne le signale, et l'indication
 * designe alors le mauvais paragraphe. Attachee au repere, elle ne peut pas se
 * desynchroniser.
 *
 * L'indication est une aide a la recherche, jamais une reponse : elle vient
 * d'une edition anterieure du document et doit etre verifiee. Elle ne sort donc
 * jamais dans la coversheet produite.
 */

/**
 * Un repere, avec son indication facultative.
 *
 * Deux ecritures : "§x.x", et "x.x" seul pour les redactions qui citent en
 * toutes lettres ("chapter x.x[3] & x.x[4]"). La partie "[...]" est
 * optionnelle : sans elle, le repere se comporte comme avant.
 *
 * Le repere ne se termine jamais par un point. Sans cette precaution, un repere
 * place en fin de phrase ("demonstrated in §x.x.") avale la ponctuation : le
 * chapitre saisi remplacait alors le repere ET le point, et la coversheet
 * partait avec une phrase sans fin.
 */
const PLACEHOLDER_SOURCE = String.raw`(?:§\s*[\dxX]*[xX](?:[\dxX.]*[\dxX])?|\b[xX](?:\.[xX])+\b)(?:\s*\[\s*([^\]\n]{1,80}?)\s*\])?`;

/** Motif global. Recree a chaque usage : un motif global garde son lastIndex. */
export function placeholderPattern(): RegExp {
  return new RegExp(PLACEHOLDER_SOURCE, "g");
}

export function countPlaceholders(text: string | undefined): number {
  if (!text) return 0;
  return text.match(placeholderPattern())?.length ?? 0;
}

/** Repere isole dans une redaction. */
export interface PlaceholderSlot {
  kind: "slot";
  /** Rang du repere dans le texte, a partir de 0. Sert de cle de saisie. */
  index: number;
  /** Chapitre ou se trouvait l'information dans une edition anterieure. */
  hint?: string;
  /** Repere seul, indication retiree : ce qui ressort tant que rien n'est saisi. */
  marker: string;
}

interface LiteralPart {
  kind: "text";
  text: string;
}

export type TextPart = LiteralPart | PlaceholderSlot;

/**
 * Decoupe une redaction en morceaux de texte et en reperes.
 *
 * Permet d'afficher la phrase telle qu'elle est ecrite, avec un champ de saisie
 * a la place de chaque repere : on remplit le trou en le lisant dans son
 * contexte, plutot que dans une liste detachee du texte.
 */
export function splitPlaceholders(text: string): TextPart[] {
  const parts: TextPart[] = [];
  const pattern = placeholderPattern();
  let cursor = 0;
  let index = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > cursor) {
      parts.push({ kind: "text", text: text.slice(cursor, match.index) });
    }
    const hint = match[1]?.trim();
    parts.push({
      kind: "slot",
      index,
      hint: hint || undefined,
      // Le repere sans son indication : "§x.x[5.4]" laisse "§x.x".
      marker: match[0].replace(/\s*\[[^\]]*\]$/, ""),
    });
    cursor = match.index + match[0].length;
    index += 1;
  }

  if (cursor < text.length) parts.push({ kind: "text", text: text.slice(cursor) });
  return parts;
}

/** Indications rencontrees, dans l'ordre des reperes. */
export function placeholderHints(text: string | undefined): (string | undefined)[] {
  if (!text) return [];
  return splitPlaceholders(text)
    .filter((part): part is PlaceholderSlot => part.kind === "slot")
    .map((slot) => slot.hint);
}

/** Normalise ce que l'utilisateur saisit : "§5.4", " 5.4 " et "5.4" se valent. */
export function normalizeChapter(value: string): string {
  return value.trim().replace(/^§\s*/, "").trim();
}

/** Chapitres d'une saisie qui en designe plusieurs : "3.3.5, 3.3.6" ou "3 & 4". */
export function chaptersOf(value: string): string[] {
  return value
    .split(/\s*(?:[,;&]|\band\b|\bet\b)\s*/i)
    .map(normalizeChapter)
    .filter(Boolean);
}

/**
 * Ecriture d'une saisie dans le texte.
 *
 * Le signe § vient du repere, pas de la saisie : "3.1, 3.2" devant un repere
 * "§x.x" donne "§3.1, §3.2". Une annexe se cite sans signe ("Appendix B").
 */
function writeChapters(value: string, marker: string): string {
  const sign = marker.trim().startsWith("§") ? "§" : "";
  return value
    .split(/(\s*(?:[,;&]|\band\b|\bet\b)\s*)/i)
    .map((piece, index) => {
      if (index % 2 === 1) return piece;
      const chapter = normalizeChapter(piece);
      return chapter && /^\d/.test(chapter) ? `${sign}${chapter}` : chapter;
    })
    .join("");
}

/**
 * Remplace les reperes par les chapitres saisis.
 *
 * Un repere sans saisie reste un repere, indication retiree : la coversheet
 * produite montre alors "§x.x", donc un trou visible en relecture. Une
 * indication laissee dans le document final se lirait comme un chapitre cite,
 * alors qu'elle vient d'une edition anterieure et n'a pas ete verifiee.
 */
export function fillPlaceholders(
  text: string,
  values: Record<number, string | undefined>,
): string {
  return splitPlaceholders(text)
    .map((part) => {
      if (part.kind === "text") return part.text;
      const value = normalizeChapter(values[part.index] ?? "");
      return value ? writeChapters(value, part.marker) : part.marker;
    })
    .join("");
}

/**
 * Memorise les chapitres saisis comme indications pour l'edition suivante.
 *
 * C'est ce qui fait qu'une campagne terminee prepare la suivante : "§x.x[5.4]"
 * pointe en 6.1 devient "§x.x[6.1]". Un repere non pointe garde son ancienne
 * indication.
 */
export function carryHints(text: string, values: Record<number, string | undefined>): string {
  return splitPlaceholders(text)
    .map((part) => {
      if (part.kind === "text") return part.text;
      const hint = normalizeChapter(values[part.index] ?? "") || part.hint;
      return hint ? `${part.marker}[${hint}]` : part.marker;
    })
    .join("");
}

/**
 * Reporte les saisies d'un texte vers sa version modifiee.
 *
 * Les saisies sont rangees par rang de repere : inserer un repere au milieu
 * decalerait toutes les suivantes d'un cran, sans que rien ne le signale. On ne
 * garde donc que celles dont le repere se trouve dans la partie du texte restee
 * identique, avant ou apres la modification.
 */
export function remapFills(
  before: string,
  after: string,
  values: Record<number, string>,
): Record<number, string> {
  const limit = Math.min(before.length, after.length);
  let head = 0;
  while (head < limit && before[head] === after[head]) head += 1;
  let tail = 0;
  while (
    tail < limit - head &&
    before[before.length - 1 - tail] === after[after.length - 1 - tail]
  ) {
    tail += 1;
  }

  const spans = (text: string) =>
    [...text.matchAll(placeholderPattern())].map((match) => ({
      start: match.index ?? 0,
      end: (match.index ?? 0) + match[0].length,
    }));
  const oldSpans = spans(before);
  const newSpans = spans(after);
  const shift = newSpans.length - oldSpans.length;

  const kept: Record<number, string> = {};
  oldSpans.forEach((span, index) => {
    const value = values[index];
    if (value === undefined) return;
    if (before === after || span.end <= head) kept[index] = value;
    else if (span.start >= before.length - tail && index + shift >= 0) kept[index + shift] = value;
  });
  return kept;
}

/* ------------------------------------------------------------------ */
/* Variables de campagne                                               */
/* ------------------------------------------------------------------ */

/**
 * D'un standard au suivant, les chapitres ne sont pas seuls a changer : les
 * noms de standards, les references et les listes de modifications changent
 * aussi, et reviennent a l'identique dans plusieurs coversheets. Ecrits
 * "{standard}" dans le classeur, ils se saisissent une fois pour la campagne.
 */
const VARIABLE_SOURCE = String.raw`\{\s*([A-Za-zÀ-ÿ][\wÀ-ÿ .-]{0,40}?)\s*\}`;

export interface VariablePart {
  kind: "variable";
  /** Nom normalise, sans accolades, en minuscules. */
  name: string;
  /** Ecriture d'origine, accolades comprises. */
  marker: string;
}

export type RichPart = TextPart | VariablePart;

export function normalizeVariable(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Decoupe une redaction en texte, reperes et variables. */
export function splitRich(text: string): RichPart[] {
  return splitPlaceholders(text).flatMap((part): RichPart[] => {
    if (part.kind !== "text") return [part];
    const out: RichPart[] = [];
    let cursor = 0;
    for (const match of part.text.matchAll(new RegExp(VARIABLE_SOURCE, "g"))) {
      const start = match.index ?? 0;
      if (start > cursor) out.push({ kind: "text", text: part.text.slice(cursor, start) });
      out.push({ kind: "variable", name: normalizeVariable(match[1]), marker: match[0] });
      cursor = start + match[0].length;
    }
    if (cursor < part.text.length) out.push({ kind: "text", text: part.text.slice(cursor) });
    return out;
  });
}

/** Noms des variables citees par un texte, sans doublon, dans l'ordre. */
export function variablesOf(text: string | undefined): string[] {
  if (!text) return [];
  return [
    ...new Set(splitRich(text).flatMap((part) => (part.kind === "variable" ? [part.name] : []))),
  ];
}

/** Remplace les variables renseignees ; les autres restent visibles telles quelles. */
export function fillVariables(text: string, values: Record<string, string | undefined>): string {
  return text.replace(
    new RegExp(VARIABLE_SOURCE, "g"),
    (marker, name: string) => values[normalizeVariable(name)]?.trim() || marker,
  );
}

/* ------------------------------------------------------------------ */
/* Document vise par un repere                                         */
/* ------------------------------------------------------------------ */

/**
 * Rang du document joint que vise un repere, d'apres le "ref. [n]" qui le
 * precede sur la meme ligne : "SAS ref. [1] §x.x, DDP ref. [3] §x.x".
 * Rend undefined quand le texte ne precise rien.
 */
export function documentRankForSlot(text: string, slotIndex: number): number | undefined {
  let before = "";
  for (const part of splitPlaceholders(text)) {
    if (part.kind === "text") {
      before += part.text;
      continue;
    }
    if (part.index === slotIndex) {
      const line = before.slice(before.lastIndexOf("\n") + 1);
      const refs = [...line.matchAll(/\bref\.?\s*\[\s*(\d{1,2})\s*\]/gi)];
      const last = refs[refs.length - 1];
      return last ? Number(last[1]) : undefined;
    }
  }
  return undefined;
}
