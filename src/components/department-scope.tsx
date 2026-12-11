"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { DEPARTMENT_COOKIE } from "@/lib/department-cookie";
import type { Department } from "@/lib/types";

const STORAGE_KEY = DEPARTMENT_COOKIE;

export function writeDepartmentCookie(id: string) {
  document.cookie = `${DEPARTMENT_COOKIE}=${encodeURIComponent(id)}; path=/; max-age=31536000; SameSite=Lax`;
}

interface DepartmentScopeValue {
  departments: Department[];
  selectedId: string;
  selectedDepartment: Department | null;
  hydrated: boolean;
  setSelectedId: (id: string) => void;
}

const DepartmentScopeContext = createContext<DepartmentScopeValue | null>(null);

export function DepartmentScopeProvider({
  departments,
  children,
}: {
  departments: Department[];
  children: React.ReactNode;
}) {
  const [selectedId, setSelectedIdState] = useState(departments[0]?.id ?? "");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      stored = null;
    }
    const next = stored && departments.some((department) => department.id === stored)
      ? stored
      : departments[0]?.id ?? "";
    if (next) {
      setSelectedIdState(next);
      writeDepartmentCookie(next);
    }
    setHydrated(true);
  }, [departments]);

  const setSelectedId = useCallback((id: string) => {
    if (!departments.some((department) => department.id === id)) return;
    setSelectedIdState(id);
    writeDepartmentCookie(id);
    try {
      window.localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // 浏览器禁用本地存储时仍保留当前会话内的选择。
    }
  }, [departments]);

  const selectedDepartment = useMemo(
    () => departments.find((department) => department.id === selectedId) ?? null,
    [departments, selectedId],
  );

  const value = useMemo(
    () => ({ departments, selectedId, selectedDepartment, hydrated, setSelectedId }),
    [departments, selectedId, selectedDepartment, hydrated, setSelectedId],
  );

  return (
    <DepartmentScopeContext.Provider value={value}>
      {children}
    </DepartmentScopeContext.Provider>
  );
}

export function useDepartmentScope() {
  const value = useContext(DepartmentScopeContext);
  if (!value) throw new Error("useDepartmentScope 必须在 DepartmentScopeProvider 内使用");
  return value;
}
