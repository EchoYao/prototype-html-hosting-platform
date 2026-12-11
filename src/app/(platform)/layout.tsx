import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/lib/auth";
import { listDepartments } from "@/lib/data";
import { getAllowedDepartmentIds } from "@/lib/department-scope";

export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [allDepartments, allowed] = await Promise.all([
    listDepartments(),
    getAllowedDepartmentIds(user),
  ]);
  const departments = allDepartments.filter((department) => allowed.has(department.id));
  return <AppShell user={user} departments={departments}>{children}</AppShell>;
}
