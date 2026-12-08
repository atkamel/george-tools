import { readdir } from "node:fs/promises";
import path from "node:path";

/**
 * Every .grg file in a folder and its subfolders, e.g. the "Assignment N" and
 * "Homework" folders that download creates. Files come before subfolders, both
 * in natural order ("Assignment 2" before "Assignment 10"). Dot-folders,
 * node_modules and subfolders that can't be read are skipped; symlinked folders
 * are not followed.
 */
export async function findGrgFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const files: string[] = [];
  const nested: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
      const inner = await findGrgFiles(full).catch((err: NodeJS.ErrnoException) => {
        // e.g. macOS-protected folders under ~: skip them instead of failing the whole check.
        if (err.code === "EACCES" || err.code === "EPERM") return [];
        throw err;
      });
      nested.push(...inner);
    } else if (entry.name.endsWith(".grg")) {
      files.push(full);
    }
  }
  return [...files, ...nested];
}
