import { mkdtemp, rename, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { oneAtATime, watchFiles } from "../src/watch.js";

const INTERVAL = 20;
const settle = () => new Promise((r) => setTimeout(r, INTERVAL * 10));
/** Saves by renaming a new file over the old one, so a poll never sees the file half written. */
async function save(file: string, text: string): Promise<void> {
  await writeFile(`${file}.tmp`, text);
  await rename(`${file}.tmp`, file);
}

describe("watchFiles", () => {
  let dir: string;
  let stop: () => void = () => {};
  let seen: string[];

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "george-watch-"));
    seen = [];
  });
  afterEach(async () => {
    stop();
    await rm(dir, { recursive: true, force: true });
  });

  /** Creates the files with an old mtime, starts watching them, and waits for the first poll. */
  async function watch(...files: string[]): Promise<void> {
    for (const f of files) {
      await writeFile(f, "#u abc\n");
      await utimes(f, 1000, 1000);
    }
    stop = watchFiles(files, (f) => seen.push(path.basename(f)), INTERVAL);
    await settle();
  }

  it("reports a file when it is saved, and only that file", async () => {
    const a = path.join(dir, "a.grg");
    await watch(a, path.join(dir, "b.grg"));
    expect(seen).toEqual([]);
    await save(a, "#u abc\n#a 01\n");
    await vi.waitFor(() => expect(seen).toEqual(["a.grg"]));
  });

  it("says nothing when a file is deleted, and reports it when it comes back", async () => {
    const a = path.join(dir, "a.grg");
    await watch(a);
    await rm(a);
    await settle();
    expect(seen).toEqual([]);
    await save(a, "#u abc\n");
    await vi.waitFor(() => expect(seen).toEqual(["a.grg"]));
  });

  it("says nothing when a file is emptied, and reports the write that follows", async () => {
    const a = path.join(dir, "a.grg");
    await watch(a);
    await writeFile(a, "");
    await settle();
    expect(seen).toEqual([]);
    await writeFile(a, "#u abc\n#a 02\n");
    await vi.waitFor(() => expect(seen).toEqual(["a.grg"]));
  });

  it("reports a file once per save when it is given twice, spelled two ways", async () => {
    const a = path.join(dir, "a.grg");
    await watch(a, path.join(dir, "sub", "..", "a.grg"));
    await save(a, "#u abc\n#a 03\n");
    await settle();
    expect(seen).toEqual(["a.grg"]);
  });

  it("stops reporting after stop()", async () => {
    const a = path.join(dir, "a.grg");
    await watch(a);
    stop();
    await save(a, "#u abc\n#a 04\n");
    await settle();
    expect(seen).toEqual([]);
  });
});

describe("oneAtATime", () => {
  /** A `run` that records each start and waits to be told to finish. */
  function manual() {
    const started: string[] = [];
    const finish: Array<(err?: Error) => void> = [];
    const run = (item: string) =>
      new Promise<void>((resolve, reject) => {
        started.push(item);
        finish.push((err) => (err ? reject(err) : resolve()));
      });
    const tick = () => new Promise((r) => setTimeout(r, 0));
    return { started, finish, run, tick };
  }

  it("runs one item at a time, in the order added", async () => {
    const { started, finish, run, tick } = manual();
    const add = oneAtATime(run);
    add("a");
    add("b");
    await tick();
    expect(started).toEqual(["a"]);
    finish[0]();
    await tick();
    expect(started).toEqual(["a", "b"]);
  });

  it("runs an item once when it is added again while it waits", async () => {
    const { started, finish, run, tick } = manual();
    const add = oneAtATime(run);
    add("a");
    add("b");
    add("b");
    finish[0]();
    await tick();
    finish[1]();
    await tick();
    expect(started).toEqual(["a", "b"]);
  });

  it("runs an item once more when it is added while it is running", async () => {
    const { started, finish, run, tick } = manual();
    const add = oneAtATime(run);
    add("a");
    await tick();
    add("a");
    add("a");
    finish[0]();
    await tick();
    expect(started).toEqual(["a", "a"]);
  });

  it("keeps going after a run throws", async () => {
    const { started, finish, run, tick } = manual();
    const add = oneAtATime(run);
    add("a");
    add("b");
    finish[0](new Error("george is unreachable"));
    await tick();
    expect(started).toEqual(["a", "b"]);
    finish[1]();
    await tick();
    add("a");
    expect(started).toEqual(["a", "b", "a"]);
  });
});
