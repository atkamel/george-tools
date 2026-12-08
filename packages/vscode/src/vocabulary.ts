/**
 * Words george accepts where a completion list helps: check types after
 * `#check`, rule names after `by`, and proof keywords. The rule tables come
 * from the george manual and the SE212 summary pages and may be missing
 * names, so rules already used after `by` under the same check are offered too.
 */

export const CHECK_TYPES = [
  "PROP", "PRED", "PREDTYPES", "SEM", "SEM_T", "SEM_F", "SEM_CE", "TP", "ND", "ST", "Z", "PC", "PCrun", "PCrunVerbose", "NONE",
];

const ND_RULES = [
  "and_i", "and_e", "or_i", "or_e", "lem", "cases", "imp_i", "imp_e", "raa", "not_e", "not_not_i", "not_not_e",
  "iff_i", "iff_e", "iff_mp", "trans", "true", "forall_i", "forall_e", "exists_i", "exists_e", "eq_i", "eq_e",
  "induction", "arith", "set", "magic",
];
const TP_RULES = [
  "comm_assoc", "contr", "lem", "impl", "contrapos", "simp1", "simp2", "distr", "dm", "neg", "equiv", "idemp",
  "forall_over_and", "exists_over_or", "swap_vars", "move_exists", "move_forall", "arith", "set", "magic",
];
const ST_RULES = [
  "and_nb", "not_and_br", "or_br", "not_or_nb", "imp_br", "not_imp_nb", "not_not_nb", "iff_br", "not_iff_br",
  "forall_nb", "not_forall_nb", "exists_nb", "not_exists_nb",
];
const PC_RULES = ["asn", "array_asn", "if_then", "if_then_else", "implied", "hist_var_intro", "partial_while", "procedure", "magic"];

const RULES: Record<string, string[]> = {
  ND: ND_RULES,
  TP: TP_RULES,
  ST: ST_RULES,
  PC: PC_RULES,
  PCrun: PC_RULES,
  PCrunVerbose: PC_RULES,
};

/** Proof keywords, and where on a line each check uses them. */
const KEYWORDS: Record<string, { at: RegExp; words: string[] }> = {
  // After a line label on a line with no `by`: `3) for every xg {`, `1) p => q premise`.
  ND: {
    at: /^\s*[^\s.)]+\)\s(?!.*\bby\b).*?((?:\bfor\s+)?[a-z]+)$/,
    words: ["premise", "assume", "disprove", "case", "for every", "for some", "inductionstep"],
  },
  // At the start of a line: `closed on 3,6`.
  ST: { at: /^\s*([a-z]+)$/, words: ["closed on"] },
};

export interface Suggestions {
  kind: "check" | "rule" | "keyword";
  words: string[];
  /** Column where the text the words replace starts. It ends at the cursor. */
  from: number;
}

/** What to offer at a cursor position in a .grg document, if anything. */
export function suggest(text: string, line: number, column: number): Suggestions | undefined {
  const lines = stripComments(text).split(/\r?\n/);
  const before = lines[line].slice(0, column);

  const check = /^\s*#check\s+(\w*)$/.exec(before);
  if (check) return { kind: "check", words: CHECK_TYPES, from: column - check[1].length };

  const current = checkAt(lines, line);
  // PC writes `by implied using and_e` when a VC is proven in one ND step.
  const rule = /\b(by|using)\s+(\w*)$/.exec(before);
  if (rule) {
    const words =
      rule[1] === "by"
        ? [...new Set([...(RULES[current] ?? []), ...usedRules(lines, line, current)])]
        : current.startsWith("PC") ? ND_RULES : [];
    return words.length > 0 ? { kind: "rule", words, from: column - rule[2].length } : undefined;
  }

  const keywords = KEYWORDS[current];
  const word = keywords?.at.exec(before);
  if (word) return { kind: "keyword", words: keywords.words, from: column - word[1].length };
  return undefined;
}

/** Blanks out comments, keeping line and column positions. An unclosed block comment runs to the end. */
function stripComments(text: string): string {
  return text.replace(/\/\/.*|\/\*[\s\S]*?(?:\*\/|$)/g, (m) => m.replace(/[^\r\n]/g, " "));
}

/** The check type of the nearest `#check` at or above a line, or "" if there is none. */
function checkAt(lines: string[], line: number): string {
  for (let i = line; i >= 0; i--) {
    const m = /^\s*#check\s+(\w+)/.exec(lines[i]);
    if (m) return m[1];
  }
  return "";
}

/** Rule names used after `by` under the given check, skipping the cursor's line where a name is half typed. */
function usedRules(lines: string[], skip: number, check: string): string[] {
  const used: string[] = [];
  let current = "";
  lines.forEach((text, i) => {
    current = /^\s*#check\s+(\w+)/.exec(text)?.[1] ?? current;
    if (i === skip || current !== check) return;
    for (const m of text.matchAll(/\bby\s+([a-z]\w*)/g)) used.push(m[1]);
  });
  return used;
}
