import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { findGrgFiles } from "../src/walk.js";

let root: string;

async function touch(...parts: string[]) {
  const file = path.join(root, ...parts);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, "");
}

/** Paths relative to the temp root, with forward slashes on every platform. */
async function found() {
  return (await findGrgFiles(root)).map((f) => path.relative(root, f).split(path.sep).join("/"));
}

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "george-walk-"));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("findGrgFiles", () => {
  it("finds files in the folders download creates", async () => {
    await touch("Assignment 1", "a01q02.grg");
    await touch("Assignment 1", "a01q01.grg");
    await touch("Homework", "h01.grg");
    expect(await found()).toEqual(["Assignment 1/a01q01.grg", "Assignment 1/a01q02.grg", "Homework/h01.grg"]);
  });

  it("lists top-level files before subfolders", async () => {
    await touch("Homework", "h01.grg");
    await touch("scratch.grg");
    expect(await found()).toEqual(["scratch.grg", "Homework/h01.grg"]);
  });

  it("orders numbered folders naturally", async () => {
    await touch("Assignment 10", "a10q01.grg");
    await touch("Assignment 2", "a02q01.grg");
    expect(await found()).toEqual(["Assignment 2/a02q01.grg", "Assignment 10/a10q01.grg"]);
  });

  it("skips dot-folders, node_modules and other file types", async () => {
    await touch(".git", "hidden.grg");
    await touch("node_modules", "pkg", "dep.grg");
    await touch("Homework", "notes.txt");
    await touch("Homework", "h01.grg.bak");
    await touch("Homework", "h01.grg");
    expect(await found()).toEqual(["Homework/h01.grg"]);
  });

  it("treats a folder named like a .grg file as a folder", async () => {
    await touch("odd.grg", "inner.grg");
    expect(await found()).toEqual(["odd.grg/inner.grg"]);
  });

  it.skipIf(process.platform === "win32" || process.getuid?.() === 0)("skips subfolders it cannot read", async () => {
    await touch("Homework", "h01.grg");
    await touch("locked", "x.grg");
    await chmod(path.join(root, "locked"), 0o000);
    try {
      expect(await found()).toEqual(["Homework/h01.grg"]);
    } finally {
      await chmod(path.join(root, "locked"), 0o755);
    }
  });
});
