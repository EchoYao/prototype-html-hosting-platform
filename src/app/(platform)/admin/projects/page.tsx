import { AdminProjectsWorkspace } from "@/components/admin-projects-workspace";
import { requireUser } from "@/lib/auth";
import { listCategories, listProjectsForDepartments } from "@/lib/data";
import { getSelectedDepartmentScope } from "@/lib/department-selection-server";
import { env } from "@/lib/env";

export default async function AdminProjectsPage() {
  const actor = await requireUser();
  const [{ departments, scope }, categories] = await Promise.all([
    getSelectedDepartmentScope(actor),
    listCategories(),
  ]);
  const projects = await listProjectsForDepartments(scope);
  return (
    <AdminProjectsWorkspace
      initialProjects={projects}
      departments={departments}
      categories={categories}
      demoUrl={env.demoUrl}
      canManage={actor.role !== "user"}
    />
  );
}
