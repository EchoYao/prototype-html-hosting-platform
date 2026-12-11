"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  BarChart3,
  ChevronDown,
  ChevronsUpDown,
  FolderKanban,
  KeyRound,
  LayoutGrid,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PanelsTopLeft,
  Tags,
  UserRound,
  UsersRound,
} from "lucide-react";
import { AnimatedSelect } from "@/components/animated-select";
import { Brand } from "@/components/brand";
import { DepartmentScopeProvider, useDepartmentScope } from "@/components/department-scope";
import { withBasePath } from "@/lib/app-path";
import type { Department, UserProfile } from "@/lib/types";

const routeTitles: Record<string, string> = {
  "/projects": "我的原型",
  "/square": "公开广场",
  "/admin/invitations": "邀请码",
  "/admin/organization": "部门人员",
  "/admin/projects": "部门原型",
  "/admin/categories": "业务分类",
  "/admin/analytics": "平台数据",
  "/profile": "个人资料",
  "/change-password": "修改密码",
};

const routeTrails: Record<string, string[]> = {
  "/projects": ["原型管理", "我的原型"],
  "/square": ["原型管理", "公开广场"],
  "/admin/projects": ["原型管理", "部门原型"],
  "/admin/invitations": ["系统管理", "邀请码"],
  "/admin/organization": ["系统管理", "部门人员"],
  "/admin/categories": ["系统管理", "业务分类"],
  "/admin/analytics": ["系统管理", "平台数据"],
  "/profile": ["账号", "个人资料"],
  "/change-password": ["账号", "修改密码"],
};

const subscribeToHydration = () => () => {};

function NavLink({
  href,
  icon,
  label,
  onNavigate,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  onNavigate: () => void;
}) {
  const pathname = usePathname();
  const active = pathname === href;
  return (
    <Link
      className={`sidenav-link${active ? " is-active" : ""}`}
      href={href}
      title={label}
      aria-current={active ? "page" : undefined}
      onClick={onNavigate}
    >
      {icon}
      <span className="sidenav-link-label">{label}</span>
    </Link>
  );
}

const roleLabels: Record<UserProfile["role"], string> = {
  super_admin: "超级管理员",
  admin: "管理员",
  user: "普通用户",
};

export function AppShell({
  user,
  departments = [],
  children,
}: {
  user: UserProfile;
  departments?: Department[];
  children: React.ReactNode;
}) {
  return (
    <DepartmentScopeProvider departments={departments}>
      <AppShellFrame user={user}>{children}</AppShellFrame>
    </DepartmentScopeProvider>
  );
}

function AppShellFrame({ user, children }: { user: UserProfile; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    departments,
    selectedId,
    selectedDepartment,
    hydrated: departmentHydrated,
    setSelectedId,
  } = useDepartmentScope();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [userMenuClosing, setUserMenuClosing] = useState(false);
  const hydrated = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const sidebarUserRef = useRef<HTMLDivElement>(null);
  const userMenuOpenRef = useRef(false);
  const userMenuTimer = useRef<number | null>(null);

  useEffect(() => {
    userMenuOpenRef.current = userMenuOpen;
  }, [userMenuOpen]);

  const closeUserMenu = useCallback(() => {
    if (!userMenuOpenRef.current) return;
    if (userMenuTimer.current) window.clearTimeout(userMenuTimer.current);
    setUserMenuClosing(true);
    userMenuTimer.current = window.setTimeout(() => {
      setUserMenuOpen(false);
      setUserMenuClosing(false);
      userMenuTimer.current = null;
    }, 260);
  }, []);

  function openUserMenu() {
    if (userMenuTimer.current) {
      window.clearTimeout(userMenuTimer.current);
      userMenuTimer.current = null;
    }
    setUserMenuClosing(false);
    setUserMenuOpen(true);
  }

  useEffect(() => () => {
    if (userMenuTimer.current) window.clearTimeout(userMenuTimer.current);
  }, []);

  const departmentSyncRef = useRef(false);
  useEffect(() => {
    if (!departmentHydrated || departmentSyncRef.current) return;
    departmentSyncRef.current = true;
    if (pathname === "/admin/projects" || pathname === "/projects") router.refresh();
  }, [departmentHydrated, pathname, router]);

  const isAdmin = user.role !== "user";
  const isSuperAdmin = user.role === "super_admin";
  const trail = routeTrails[pathname] ?? [routeTitles[pathname] ?? "工作区"];

  useEffect(() => {
    const onDocumentClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!userMenuRef.current?.contains(target) && !sidebarUserRef.current?.contains(target)) {
        closeUserMenu();
      }
    };
    document.addEventListener("click", onDocumentClick);
    return () => document.removeEventListener("click", onDocumentClick);
  }, [closeUserMenu]);

  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      closeUserMenu();
      setMobileNavOpen(false);
    };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [closeUserMenu]);

  async function logout() {
    await fetch(withBasePath("/api/auth/logout"), { method: "POST" });
    window.location.assign(withBasePath("/login"));
  }

  function closeMobileNav() {
    setMobileNavOpen(false);
  }

  return (
    <div
      className={`app-frame${collapsed ? " is-collapsed" : ""}${mobileNavOpen ? " is-mobile-nav-open" : ""}`}
      data-proto-app
      data-proto-platform="web"
      data-style="web-d"
      data-hydrated={hydrated}
    >
      <a className="skip-link" href="#main-content">跳到主内容</a>

      <aside className="sidenav" id="primary-sidenav" aria-label="主导航">
        <div className="sidenav-brand-row">
          {collapsed ? (
            <button
              className="sidenav-logo-button"
              type="button"
              aria-label="打开侧边栏"
              aria-controls="primary-sidenav"
              aria-expanded={false}
              data-tooltip="打开侧边栏"
              onClick={() => setCollapsed(false)}
            >
              <span className="app-brand-mark">
                <PanelsTopLeft size={20} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <span className="sidenav-logo-expand" aria-hidden="true">
                <PanelLeftOpen size={16} />
              </span>
            </button>
          ) : (
            <>
              <Brand compact />
              <button
                className="sidenav-collapse"
                type="button"
                title="收起导航"
                aria-label="收起导航"
                aria-controls="primary-sidenav"
                aria-expanded
                onClick={() => setCollapsed(true)}
              >
                <PanelLeftClose size={16} />
              </button>
            </>
          )}
        </div>
        <nav className="sidenav-nav">
          {!collapsed && departments.length ? (
            <AnimatedSelect
              label="部门选择"
              value={selectedId}
              options={departments.map((department) => ({ value: department.id, label: department.name }))}
              onChange={(id) => {
                if (id === selectedId) return;
                setSelectedId(id);
                if (pathname === "/admin/projects" || pathname === "/projects") router.refresh();
              }}
              className="sidenav-department"
              labelClassName="sidenav-department-label"
              triggerClassName="sidenav-department-select"
            />
          ) : null}
          <section className="sidenav-section">
            <div className="sidenav-heading">原型管理</div>
            <NavLink href="/projects" icon={<FolderKanban size={17} />} label="我的原型" onNavigate={closeMobileNav} />
            <NavLink href="/admin/projects" icon={<UsersRound size={17} />} label="部门原型" onNavigate={closeMobileNav} />
            <NavLink href="/square" icon={<LayoutGrid size={17} />} label="公开广场" onNavigate={closeMobileNav} />
          </section>
          {isAdmin ? (
            <section className="sidenav-section">
              <div className="sidenav-heading">系统管理</div>
              {isSuperAdmin ? <NavLink href="/admin/invitations" icon={<KeyRound size={17} />} label="邀请码" onNavigate={closeMobileNav} /> : null}
              <NavLink href="/admin/organization" icon={<UsersRound size={17} />} label="部门人员" onNavigate={closeMobileNav} />
              {isSuperAdmin ? <NavLink href="/admin/categories" icon={<Tags size={17} />} label="业务分类" onNavigate={closeMobileNav} /> : null}
              <NavLink href="/admin/analytics" icon={<BarChart3 size={17} />} label="平台数据" onNavigate={closeMobileNav} />
            </section>
          ) : null}
        </nav>
        <div className="sidenav-user" ref={sidebarUserRef}>
          <button
            className="sidenav-user-trigger"
            type="button"
            aria-label={`${user.name}，${roleLabels[user.role]}`}
            aria-haspopup="menu"
            aria-expanded={userMenuOpen && !userMenuClosing}
            onClick={() => (userMenuOpen && !userMenuClosing ? closeUserMenu() : openUserMenu())}
          >
            <span className="sidenav-avatar">{user.name.slice(0, 1)}</span>
            <span className="sidenav-user-meta">
              <b>{user.name}</b>
              <small>{roleLabels[user.role]}</small>
            </span>
            <ChevronsUpDown size={14} aria-hidden="true" />
          </button>
          {userMenuOpen ? (
            <div className={`user-dropdown is-up${userMenuClosing ? " is-closing" : ""}`} role="menu">
              <Link href="/profile" role="menuitem" onClick={closeUserMenu}>
                <UserRound size={16} />个人资料
              </Link>
              <Link href="/change-password" role="menuitem" onClick={closeUserMenu}>
                <KeyRound size={16} />修改密码
              </Link>
              <div className="user-dropdown-separator" role="separator" />
              <button className="danger" type="button" role="menuitem" onClick={logout}>
                <LogOut size={16} />退出登录
              </button>
            </div>
          ) : null}
        </div>
      </aside>

      <button
        className="mobile-nav-backdrop"
        type="button"
        aria-label="关闭主导航"
        tabIndex={mobileNavOpen ? 0 : -1}
        onClick={() => setMobileNavOpen(false)}
      />

      <header className="topnav">
        <div className="topnav-context">
          <button
            className="mobile-nav-trigger"
            type="button"
            title="打开主导航"
            aria-label="打开主导航"
            aria-controls="primary-sidenav"
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen(true)}
          >
            <Menu size={18} />
          </button>
          <nav className="topnav-breadcrumb" aria-label="当前位置">
            {trail.map((item, index) => (
              <span key={`${item}-${index}`}>
                {index > 0 ? <i>/</i> : null}
                <b aria-current={index === trail.length - 1 ? "page" : undefined}>{item}</b>
              </span>
            ))}
          </nav>
        </div>
        <div className="topnav-tools">
          <div className="topnav-user-wrap" ref={userMenuRef}>
            <button
              className="topnav-user"
              type="button"
              aria-label={`${user.name}，${user.departmentName}`}
              aria-haspopup="menu"
              aria-expanded={userMenuOpen}
              onClick={() => setUserMenuOpen((value) => !value)}
            >
              <span className="topnav-avatar">{user.name.slice(0, 1)}</span>
              <span className="topnav-user-meta">
                <span className="topnav-user-name">{user.name}</span>
                <span className="topnav-user-dept">{user.departmentName}</span>
              </span>
              <ChevronDown size={15} aria-hidden="true" />
            </button>
            {userMenuOpen ? (
              <div className="user-dropdown" role="menu">
                <Link href="/profile" role="menuitem" onClick={() => setUserMenuOpen(false)}>
                  <UserRound size={16} />个人资料
                </Link>
                <Link href="/change-password" role="menuitem" onClick={() => setUserMenuOpen(false)}>
                  <KeyRound size={16} />修改密码
                </Link>
                <button className="danger" type="button" role="menuitem" onClick={logout}>
                  <LogOut size={16} />退出登录
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <main
        className="content-scroll"
        id="main-content"
        tabIndex={-1}
        data-proto-scope={`page:${pathname.slice(1).replaceAll("/", "-") || "home"}`}
        data-proto-layer="0"
        data-proto-scroll-container
      >
        {children}
      </main>
    </div>
  );
}
