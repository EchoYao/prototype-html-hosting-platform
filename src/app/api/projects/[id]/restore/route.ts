import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getProjectById } from "@/lib/data";
import { query } from "@/lib/db";
import { demoStore } from "@/lib/demo-store";
import { isDemoMode } from "@/lib/env";
import { canManageProject } from "@/lib/project-permission";
import { rejectInvalidOrigin } from "@/lib/security";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const originError = rejectInvalidOrigin(request);
  if (originError) return originError;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ message: "请先登录" }, { status: 401 });
  const { id } = await context.params;
  const project = await getProjectById(id);
  if (!project || !(await canManageProject(user, project))) {
    return NextResponse.json({ message: "原型不存在或无权操作" }, { status: 404 });
  }
  if (!project.deletedAt) return NextResponse.json({ ok: true });

  if (isDemoMode) {
    const stored = demoStore.projects.find((item) => item.id === project.id);
    if (stored) stored.deletedAt = null;
    return NextResponse.json({ ok: true });
  }

  await query("update projects set deleted_at = null where id = $1", [project.id]);
  return NextResponse.json({ ok: true });
}
