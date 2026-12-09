/** Finished exports live in the browser's private file system (OPFS): on disk, not in memory. */
const DIR = "exports";

export const opfsSupported = () =>
  typeof navigator !== "undefined" && !!navigator.storage && typeof navigator.storage.getDirectory === "function";

async function dir(create = true) {
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle(DIR, { create });
}

export async function readExport(name: string): Promise<File | null> {
  if (!opfsSupported()) return null;
  try {
    return await (await (await dir(false)).getFileHandle(name)).getFile();
  } catch {
    return null;
  }
}

export async function removeExport(name: string): Promise<void> {
  if (!opfsSupported()) return;
  try {
    await (await dir(false)).removeEntry(name);
  } catch {
    /* already gone */
  }
}

/** Total bytes of saved exports, for the storage line in the queue. */
export async function exportsSize(): Promise<number> {
  if (!opfsSupported()) return 0;
  try {
    let total = 0;
    // @ts-expect-error async iteration over directory handles is not in every TS lib yet
    for await (const [, handle] of (await dir(false)).entries()) total += (await handle.getFile()).size;
    return total;
  } catch {
    return 0;
  }
}
