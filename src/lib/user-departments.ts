import type { DepartmentRef } from "@/lib/types";

/**
 * 把聚合出来的部门列表映射成用户档案上的字段。
 * departmentId/departmentName 代表主部门（列表第一项），departmentIds/departmentNames 是全部部门。
 */
export function userDepartmentFields(departments: DepartmentRef[] | null | undefined) {
  const list = (departments ?? []).filter((item) => item?.id);
  return {
    departmentId: list[0]?.id ?? "",
    departmentName: list[0]?.name ?? "未分配部门",
    departmentIds: list.map((item) => item.id),
    departmentNames: list.map((item) => item.name),
  };
}
