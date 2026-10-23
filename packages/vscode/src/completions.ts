import * as vscode from "vscode";
import { suggest } from "./vocabulary.js";

const KINDS = {
  check: vscode.CompletionItemKind.EnumMember,
  rule: vscode.CompletionItemKind.Function,
  keyword: vscode.CompletionItemKind.Keyword,
};

/**
 * Check types, rule names and proof keywords. Registered with space as a
 * trigger character so the list opens right after `by ` and `#check `.
 */
export const completionProvider: vscode.CompletionItemProvider = {
  provideCompletionItems(doc, pos) {
    if (!vscode.workspace.getConfiguration("george").get<boolean>("completions", true)) return undefined;
    const s = suggest(doc.getText(), pos.line, pos.character);
    if (!s) return undefined;
    // Covers all of a multi-word keyword typed so far, like `for ev`.
    const range = new vscode.Range(pos.line, s.from, pos.line, pos.character);
    return s.words.map((word) => {
      const item = new vscode.CompletionItem(word, KINDS[s.kind]);
      item.range = range;
      return item;
    });
  },
};
