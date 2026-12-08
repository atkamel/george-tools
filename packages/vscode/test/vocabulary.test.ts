import { describe, expect, it } from "vitest";
import { CHECK_TYPES, suggest } from "../src/vocabulary.js";

/** Suggestions at the § in a source text. */
function at(src: string) {
  const i = src.indexOf("§");
  const text = src.slice(0, i) + src.slice(i + 1);
  const lines = text.slice(0, i).split("\n");
  return suggest(text, lines.length - 1, lines[lines.length - 1].length);
}

const ND = "#q 1\n#check ND\n\np => q, p |- q\n\n1) p => q premise\n2) p premise\n";
const ST = "#q 2\n#check ST\n\np => q, p |- q\n\n1) p => q\n2) p\n3) !q\n";

describe("check types", () => {
  it("are offered after #check", () => {
    expect(at("#q 1\n#check §")).toEqual({ kind: "check", words: CHECK_TYPES, from: 7 });
    expect(at("#check N§")?.from).toBe(7);
  });
});

describe("rules", () => {
  it("follow the nearest #check", () => {
    const nd = at(ND + "3) q by §");
    expect(nd?.kind).toBe("rule");
    expect(nd?.words).toContain("imp_e");
    expect(nd?.words).not.toContain("imp_br");

    const st = at(ST + "by §");
    expect(st?.words).toContain("imp_br");
    expect(st?.words).not.toContain("imp_e");

    expect(at("#check TP\n\np <-> p\n\n1) p\n2) p by d§")).toMatchObject({ words: expect.arrayContaining(["dm"]), from: 8 });
  });

  it("include rules already used under the same check", () => {
    const text = ND + "3) q by mystery_rule on 1,2\n#check ST\nby other_rule on 1\n#check ND\n1) q by §";
    const words = at(text)?.words;
    expect(words).toContain("mystery_rule");
    expect(words).not.toContain("other_rule");
  });

  it("skip comments and the half-typed name on the cursor's line", () => {
    const text = ND + "// proven by the fcn rule\n/* also by\nsome */\n3) q by imp§";
    const words = at(text)?.words;
    expect(words).not.toContain("the");
    expect(words).not.toContain("some");
    expect(words).not.toContain("imp");
  });

  it("offer PC rules after by and ND rules after using", () => {
    const pc = "#check PC\nproc main(x) {\n  assert(true);\n  y := 1;\n  assert(y = 1) by ";
    const words = at(pc + "§")?.words;
    expect(words).toContain("asn");
    expect(words).toContain("hist_var_intro");
    expect(words).not.toContain("log_var_intro");
    expect(at(pc + "implied using §")?.words).toContain("and_e");
  });

  it("are not offered without a known check", () => {
    expect(at("#check Z\n1) x by §")).toBeUndefined();
    expect(at("1) x by §")).toBeUndefined();
  });
});

describe("keywords", () => {
  it("cover multi-word keywords after an ND label", () => {
    expect(at(ND + "3) for ev§")).toEqual({ kind: "keyword", words: expect.arrayContaining(["for every"]), from: 3 });
    expect(at(ND + "3) p => q pre§")).toMatchObject({ words: expect.arrayContaining(["premise"]), from: 10 });
  });

  it("are not offered after by, after a space or in TP", () => {
    expect(at(ND + "3) q by imp_e on 1,2 pre§")).toBeUndefined();
    expect(at(ND + "3) p => q §")).toBeUndefined();
    expect(at("#check TP\n1) p => q pre§")).toBeUndefined();
  });

  it("offer closed at the start of an ST line", () => {
    expect(at(ST + "clo§")).toEqual({ kind: "keyword", words: ["closed on"], from: 0 });
  });
});

describe("comments", () => {
  it("get no suggestions", () => {
    expect(at(ND + "// see 3) q by §")).toBeUndefined();
    expect(at("/* #check §")).toBeUndefined();
  });

  it("end where they should", () => {
    expect(at(ND + "/* note */ 3) q by §")?.words).toContain("imp_e");
    expect(at(ND + "// see a /* here\n3) q by §")?.words).toContain("imp_e");
  });
});
