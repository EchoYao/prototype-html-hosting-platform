import "server-only";

import { createPrototypeZip } from "@/lib/project-download";
import type { PrototypeUpload } from "@/lib/prototype-upload";

export interface UpdateSnapshot {
  content: Uint8Array;
  name: string;
  contentType: string;
  extension: string;
}

/**
 * Keep the exact uploaded artifact for the history record: the original
 * HTML/ZIP/RAR bytes when available, or a ZIP built from folder upload assets.
 */
export async function buildUpdateSnapshot(upload: PrototypeUpload): Promise<UpdateSnapshot> {
  if (upload.sourceKind === "html") {
    return {
      content: upload.sourceBytes
        ?? upload.assets.find((asset) => asset.path === upload.entryPath)?.content
        ?? upload.assets[0].content,
      name: upload.sourceName,
      contentType: "text/html; charset=utf-8",
      extension: "html",
    };
  }
  if (upload.sourceKind === "zip") {
    return {
      content: upload.sourceBytes ?? await createPrototypeZip(upload.assets),
      name: upload.sourceName,
      contentType: "application/zip",
      extension: "zip",
    };
  }
  if (upload.sourceKind === "rar") {
    return {
      content: upload.sourceBytes ?? await createPrototypeZip(upload.assets),
      name: upload.sourceName,
      contentType: "application/vnd.rar",
      extension: "rar",
    };
  }
  return {
    content: await createPrototypeZip(upload.assets),
    name: upload.sourceName,
    contentType: "application/zip",
    extension: "zip",
  };
}
