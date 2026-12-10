interface BrowserFileEntry {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  file: (success: (file: File) => void, failure?: (error: DOMException) => void) => void;
  createReader?: () => {
    readEntries: (
      success: (entries: BrowserFileEntry[]) => void,
      failure?: (error: DOMException) => void,
    ) => void;
  };
}

async function filesFromEntry(entry: BrowserFileEntry, parent = ""): Promise<Array<{ file: File; path: string }>> {
  const relativePath = parent ? `${parent}/${entry.name}` : entry.name;
  if (entry.isFile) {
    return new Promise((resolve, reject) => entry.file(
      (file) => resolve([{ file, path: relativePath }]),
      reject,
    ));
  }
  if (!entry.isDirectory || !entry.createReader) return [];
  const reader = entry.createReader();
  const children: BrowserFileEntry[] = [];
  await new Promise<void>((resolve, reject) => {
    const readBatch = () => reader.readEntries((entries) => {
      if (!entries.length) return resolve();
      children.push(...entries);
      readBatch();
    }, reject);
    readBatch();
  });
  return (await Promise.all(children.map((child) => filesFromEntry(child, relativePath)))).flat();
}

/**
 * Reads the dropped payload, including folders (via the non-standard webkitGetAsEntry API).
 * Falls back to flat `dataTransfer.files` when the browser does not expose entries.
 */
export async function collectDroppedFiles(dataTransfer: DataTransfer): Promise<{ files: File[]; paths: string[] }> {
  const entries = Array.from(dataTransfer.items)
    .map((item) => (item as unknown as { webkitGetAsEntry?: () => BrowserFileEntry | null }).webkitGetAsEntry?.() ?? null)
    .filter((entry): entry is BrowserFileEntry => Boolean(entry));
  if (entries.length) {
    const collected = (await Promise.all(entries.map((entry) => filesFromEntry(entry)))).flat();
    return { files: collected.map((item) => item.file), paths: collected.map((item) => item.path) };
  }
  const files = Array.from(dataTransfer.files);
  return { files, paths: files.map((file) => file.name) };
}
