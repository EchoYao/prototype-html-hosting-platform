import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { demoStore } from "@/lib/demo-store";
import { isDemoMode } from "@/lib/env";
import { removeStoredFile, removeStoredPrototype } from "@/lib/file-storage";
import { rejectInvalidOrigin } from "@/lib/security";

export async function DELETE(request: Request) {
  const originError = rejectInvalidOrigin(request);
  if (originError) return originError;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ message: "请先登录" }, { status: 401 });

  if (isDemoMode) {
    const removed = demoStore.projects.filter((project) => project.ownerId === user.id && project.deletedAt);
    const ids = new Set(removed.map((project) => project.id));
    demoStore.projects = demoStore.projects.filter((project) => !ids.has(project.id));
    demoStore.projectUpdates = demoStore.projectUpdates.filter((record) => {
      if (!ids.has(record.projectId)) return true;
      demoStore.updateFiles.delete(record.id);
      return false;
    });
    ids.forEach((id) => {
      demoStore.sharePasswords.delete(id);
      demoStore.previewFiles.delete(id);
    });
    const htmlKeys = new Set(removed.map((project) => project.htmlPath));
    [...demoStore.htmlFiles.keys()].forEach((key) => {
      if ([...htmlKeys].some((htmlPath) => key === htmlPath || key.startsWith(htmlPath.replace(/\/[^/]+$/, "") + "/"))) {
        demoStore.htmlFiles.delete(key);
      }
    });
    return NextResponse.json({ ok: true, removed: removed.length });
  }

  const targets = await query<{
    id: string;
    html_path: string;
    preview_path: string | null;
    archive_paths: string[] | null;
  }>(
    `select p.id, p.html_path, p.preview_path,
            array(
              select pu.archive_path from project_updates pu
               where pu.project_id = p.id and pu.archive_path is not null
            ) as archive_paths
       from projects p
      where p.owner_id = $1 and p.deleted_at is not null`,
    [user.id],
  );
  const result = await query<{ id: string }>(
    "delete from projects where owner_id = $1 and deleted_at is not null returning id",
    [user.id],
  );
  await Promise.all(
    targets.rows.flatMap((project) => [
      removeStoredPrototype(project.html_path),
      removeStoredFile(project.preview_path),
      ...(project.archive_paths ?? []).map((archivePath) => removeStoredFile(archivePath)),
    ]),
  ).catch((error) => console.error("清空回收站时文件清理失败", error));
  return NextResponse.json({ ok: true, removed: result.rows.length });
}
