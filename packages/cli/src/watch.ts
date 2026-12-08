import { unwatchFile, watchFile, type Stats } from "node:fs";
import path from "node:path";

/**
 * Calls `onChange(file)` each time one of the files is saved, and returns a
 * function that stops watching. It polls, because editors that save by writing
 * a new file and renaming it over the old one leave fs.watch holding the old one.
 * A file that is deleted is reported again once it is back. A file given twice,
 * even spelled two ways, is watched once.
 */
export function watchFiles(files: string[], onChange: (file: string) => void, intervalMs = 250): () => void {
  const listeners = new Map<string, (curr: Stats, prev: Stats) => void>();
  for (const file of files) {
    const full = path.resolve(file);
    if (listeners.has(full)) continue;
    const listener = (curr: Stats, prev: Stats) => {
      // mtime 0 means the file is missing. Size 0 is an editor that empties the
      // file before writing it; the write that follows is reported.
      if (curr.mtimeMs === 0 || curr.size === 0) return;
      if (curr.mtimeMs !== prev.mtimeMs || curr.size !== prev.size) onChange(file);
    };
    listeners.set(full, listener);
    watchFile(full, { interval: intervalMs }, listener);
  }
  return () => {
    for (const [full, listener] of listeners) unwatchFile(full, listener);
  };
}

/**
 * Returns `add(item)`, which runs `run(item)` for every item added, one at a
 * time and in order. An item added again while it waits is run once; added while
 * it is running, it is run once more afterwards. A run that throws does not stop
 * the ones behind it.
 */
export function oneAtATime<T>(run: (item: T) => Promise<void>): (item: T) => void {
  const pending = new Set<T>();
  let busy = false;
  const drain = async () => {
    if (busy) return;
    busy = true;
    for (const item of pending) {
      pending.delete(item);
      await run(item).catch(() => {});
    }
    busy = false;
  };
  return (item) => {
    pending.add(item);
    void drain();
  };
}
