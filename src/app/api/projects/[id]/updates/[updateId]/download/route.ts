import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { getProjectById } from "@/lib/data";
import { demoStore } from "@/lib/demo-store";
import { isDemoMode } from "@/lib/env";
import { readStoredFile } from "@/lib/file-storage";
import { canDownloadProject } from "@/lib/project-permission";
import { attachmentDisposition } from "@/lib/project-download";

export const maxDuration = 60;

function demoContentType(kind: string) {
  if (kind === "html") return "text/html; charset=utf-8";
  if (kind === "rar") return "application/vnd.rar";
  return "application/zip";
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; updateId: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ message: "请先登录" }, { status: 401 });

  const { id, updateId } = await context.params;
  const project = await getProjectById(id);
  if (!project || project.deletedAt || !(await canDownloadProject(user, project))) {
    return NextResponse.json({ message: "原型不存在或无权下载" }, { status: 404 });
  }

  if (isDemoMode) {
    const record = demoStore.projectUpdates.find(
      (item) => item.id === updateId && item.projectId === project.id,
    );
    const content = record ? demoStore.updateFiles.get(record.id) : null;
    if (!record || !content) {
      return NextResponse.json({ message: "该版本没有保留原文件" }, { status: 404 });
    }
    const fileName = record.archiveName ?? record.sourceName;
    return new NextResponse(Buffer.from(content), {
      headers: {
        "Content-Type": demoContentType(record.sourceKind),
        "Content-Disposition": attachmentDisposition(fileName),
        "Content-Length": String(content.byteLength),
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  try {
    const result = await query<{
      archive_path: string | null;
      archive_name: string | null;
      archive_content_type: string | null;
      source_name: string;
    }>(
      `select archive_path, archive_name, archive_content_type, source_name
         from project_updates
        where id = $1 and project_id = $2`,
      [updateId, project.id],
    );
    const record = result.rows[0];
    if (!record?.archive_path) {
      return NextResponse.json({ message: "该版本没有保留原文件" }, { status: 404 });
    }
    const content = await readStoredFile(record.archive_path);
    return new NextResponse(Buffer.from(content), {
      headers: {
        "Content-Type": record.archive_content_type ?? "application/octet-stream",
        "Content-Disposition": attachmentDisposition(record.archive_name ?? record.source_name),
        "Content-Length": String(content.byteLength),
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("更新记录文件下载失败", error);
    return NextResponse.json({ message: "下载失败，请稍后重试" }, { status: 500 });
  }
}
