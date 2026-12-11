import "server-only";

import { cookies } from "next/headers";
import { listDepartments } from "@/lib/data";
import { DEPARTMENT_COOKIE } from "@/lib/department-cookie";
import { getAllowedDepartmentIds } from "@/lib/department-scope";
import { departmentDescendantIds } from "@/lib/department-tree";
import type { Department, UserProfile } from "@/lib/types";

export interface SelectedDepartmentScope {
  departments: Department[];
  selected: Department | null;
  scope: Set<string>;
}

export async function getSelectedDepartmentScope(user: UserProfile): Promise<SelectedDepartmentScope> {
  const [allDepartments, allowed, cookieStore] = await Promise.all([
    listDepartments(),
    getAllowedDepartmentIds(user),
    cookies(),
  ]);
  const departments = allDepartments.filter((department) => allowed.has(department.id));
  const stored = cookieStore.get(DEPARTMENT_COOKIE)?.value;
  const selected = departments.find((department) => department.id === stored) ?? departments[0] ?? null;
  return {
    departments,
    selected,
    scope: selected ? departmentDescendantIds(departments, selected.id) : new Set<string>(),
  };
}
