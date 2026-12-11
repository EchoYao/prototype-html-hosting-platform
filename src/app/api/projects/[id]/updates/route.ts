import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getProjectById, listProjectUpdates } from "@/lib/data";
import { canViewProject } from "@/lib/project-permission";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ message: "请先登录" }, { status: 401 });
  const { id } = await context.params;
  const project = await getProjectById(id);
  if (!project || project.deletedAt || !(await canViewProject(user, project))) {
    return NextResponse.json({ message: "原型不存在或无权查看" }, { status: 404 });
  }
  return NextResponse.json({ updates: await listProjectUpdates(id) });
}
