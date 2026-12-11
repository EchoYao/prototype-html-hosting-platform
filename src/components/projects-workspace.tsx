"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileCode2,
  Folder,
  FolderPlus,
  Globe2,
  History,
  Link2,
  LoaderCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { useDepartmentScope } from "@/components/department-scope";
import { PlatformSelect, PlatformTreeSelect } from "@/components/platform-select";
import { SuccessMessage } from "@/components/success-message";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  PrototypeUploadPicker,
  PrototypeUploadProgressBar,
  type PrototypeUploadSelection,
} from "@/components/prototype-upload-picker";
import { copyText } from "@/lib/client-clipboard";
import { withBasePath } from "@/lib/app-path";
import { toDatetimeLocalValue } from "@/lib/datetime-local";
import { createTemporaryPassword } from "@/lib/temp-password";
import { formatShareDetails } from "@/lib/share-details";
import { collectDroppedFiles } from "@/lib/prototype-drop";
import {
  appendPrototypeUpload,
  createPrototypeUploadSelection,
  FOLDER_PACKING_COMPLETE_PERCENT,
  uploadPrototypeForm,
  type PrototypeUploadProgress,
} from "@/lib/prototype-upload-client";
import type { BusinessCategory, ProjectUpdate, PrototypeGroup, PrototypeProject } from "@/lib/types";

type Dialog = "upload" | "edit" | "share" | "public" | "group" | "history" | null;
type SharePreset = "1d" | "7d" | "30d" | "forever" | "custom";
type DeleteTarget = { type: "group"; item: PrototypeGroup } | { type: "project"; item: PrototypeProject };

function formatDate(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function dayBucket(value: string) {
  const date = new Date(value);
  const now = new Date();
  const dayStart = (input: Date) => new Date(input.getFullYear(), input.getMonth(), input.getDate()).getTime();
  const days = Math.round((dayStart(now) - dayStart(date)) / 86_400_000);
  if (days <= 0) return "今天";
  if (days === 1) return "昨天";
  if (days <= 7) return "本周";
  return "更早";
}

function categoryLabel(project: PrototypeProject) {
  const value = project.categoryName?.trim();
  return !value || value === "null" ? "未分类" : value;
}

function relativeLabel(value: string) {
  const date = new Date(value);
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60_000));
  if (minutes < 1) return "刚刚";
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} 天前`;
  return new Intl.DateTimeFormat("zh-CN", { month: "2-digit", day: "2-digit" }).format(date);
}

function formatBytes(value: number) {
  if (value < 1024 * 1024) return `${Math.ceil(value / 1024)}KB`;
  return `${(value / 1024 / 1024).toFixed(1)}MB`;
}

function Modal({ title, description, children, onClose, footer, wide = false }: {
  title: string;
  description?: string;
  children: React.ReactNode;
  onClose: () => void;
  footer: React.ReactNode;
  wide?: boolean;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    // Only focus the frame when the dialog has no autofocused field;
    // refocusing on every render would steal focus from inputs mid-typing.
    if (!dialogRef.current?.contains(document.activeElement)) {
      dialogRef.current?.focus();
    }
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className={`modal${wide ? " modal-wide" : ""}`} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} ref={dialogRef}>
        <header className="modal-header">
          <div className="modal-heading">
            <h2 className="modal-title" id={titleId}>{title}</h2>
            {description ? <p className="modal-description">{description}</p> : null}
          </div>
          <button className="icon-button" type="button" title="关闭" onClick={onClose}><X size={18} /></button>
        </header>
        <div className="modal-body">{children}</div>
        <footer className="modal-footer">{footer}</footer>
      </section>
    </div>
  );
}

export function ProjectsWorkspace({
  initialProjects,
  initialTrash,
  initialGroups,
  categories,
  demoUrl,
  storageBytes,
  storageLimitBytes,
}: {
  initialProjects: PrototypeProject[];
  initialTrash: PrototypeProject[];
  initialGroups: PrototypeGroup[];
  categories: BusinessCategory[];
  demoUrl: string;
  storageBytes: number;
  storageLimitBytes: number;
}) {
  const router = useRouter();
  const [projects, setProjects] = useState(initialProjects);
  const [trash, setTrash] = useState(initialTrash);
  const [trashMode, setTrashMode] = useState(false);
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);
  const [projectsSource, setProjectsSource] = useState(initialProjects);
  const [groups, setGroups] = useState(initialGroups);
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | "public" | "shared">("all");
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedTrashId, setSelectedTrashId] = useState<string | null>(null);
  const [groupPanelOpen, setGroupPanelOpen] = useState(false);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [search, setSearch] = useState("");
  const { selectedId: selectedDepartmentId, selectedDepartment } = useDepartmentScope();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [dialogClosing, setDialogClosing] = useState(false);
  const dialogCloseTimer = useRef<number | null>(null);
  const [updateHistory, setUpdateHistory] = useState<ProjectUpdate[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [activeProject, setActiveProject] = useState<PrototypeProject | null>(null);
  const [uploadSelection, setUploadSelection] = useState<PrototypeUploadSelection | null>(null);
  const [uploadProgress, setUploadProgress] = useState<PrototypeUploadProgress | null>(null);
  const [name, setName] = useState("");
  const [groupId, setGroupId] = useState<string>("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [publicEnabled, setPublicEnabled] = useState(false);
  const [shareEnabled, setShareEnabled] = useState(false);
  const [shareExpiresAt, setShareExpiresAt] = useState("");
  const [sharePreset, setSharePreset] = useState<SharePreset>("forever");
  const [sharePassword, setSharePassword] = useState("");
  const [groupName, setGroupName] = useState("");
  const [groupParentId, setGroupParentId] = useState("");
  const [activeGroup, setActiveGroup] = useState<PrototypeGroup | null>(null);
  const [expandedGroups, setExpandedGroups] = useState(
    () => new Set(initialGroups.map((group) => group.id)),
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const dragDepth = useRef(0);
  const groupTriggerRef = useRef<HTMLButtonElement>(null);
  const listScrollRef = useRef<HTMLDivElement>(null);

  const pendingPreviewIds = projects
    .filter((project) => project.previewStatus === "pending")
    .map((project) => project.id)
    .sort()
    .join(",");

  if (projectsSource !== initialProjects) {
    setProjectsSource(initialProjects);
    setProjects(initialProjects);
  }

  useEffect(() => {
    const refreshVisits = () => router.refresh();
    window.addEventListener("focus", refreshVisits);
    return () => window.removeEventListener("focus", refreshVisits);
  }, [router]);

  useEffect(() => {
    if (!pendingPreviewIds) return;
    const ids = pendingPreviewIds.split(",");
    let stopped = false;
    let attempts = 0;

    const refreshPreviews = async () => {
      attempts += 1;
      const results = await Promise.all(ids.map(async (id) => {
        const response = await fetch(withBasePath(`/api/projects/${id}/preview`), { cache: "no-store" });
        if (!response.ok) return null;
        const body = await response.json();
        return { id, ...body.preview } as {
          id: string;
          status: PrototypeProject["previewStatus"];
          url: string | null;
          error: string | null;
          size: number;
          updatedAt: string;
        };
      }));
      if (stopped) return;
      const byId = new Map(results.filter((item) => item).map((item) => [item!.id, item!]));
      setProjects((items) => items.map((project) => {
        const preview = byId.get(project.id);
        if (!preview) return project;
        return {
          ...project,
          previewStatus: preview.status,
          previewUrl: preview.url,
          previewError: preview.error,
          previewSize: preview.size,
          updatedAt: preview.updatedAt,
        };
      }));
      if (attempts >= 24) window.clearInterval(timer);
    };

    const timer = window.setInterval(() => void refreshPreviews(), 2500);
    void refreshPreviews();
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [pendingPreviewIds]);

  const filteredProjects = useMemo(
    () => {
      const selectedIds = selectedGroup ? new Set([selectedGroup]) : null;
      if (selectedIds) {
        let changed = true;
        while (changed) {
          changed = false;
          groups.forEach((group) => {
            if (group.parentId && selectedIds.has(group.parentId) && !selectedIds.has(group.id)) {
              selectedIds.add(group.id);
              changed = true;
            }
          });
        }
      }
      return projects.filter((project) => {
        const matchesGroup = !selectedIds || Boolean(project.groupId && selectedIds.has(project.groupId));
        const matchesStatus =
          statusFilter === "all"
          || (statusFilter === "public" && project.isPublic)
          || (statusFilter === "shared" && project.shareEnabled);
        const keyword = search.trim().toLowerCase();
        return matchesGroup && matchesStatus && (!keyword || project.name.toLowerCase().includes(keyword));
      });
    },
    [groups, projects, search, selectedGroup, statusFilter],
  );

  const trashFiltered = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return trash.filter((project) => !keyword || project.name.toLowerCase().includes(keyword));
  }, [search, trash]);

  const sortedProjects = useMemo(
    () => [...filteredProjects].sort((left, right) => new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime()),
    [filteredProjects],
  );
  const sortedTrash = useMemo(
    () => [...trashFiltered].sort((left, right) => new Date(right.deletedAt ?? right.updatedAt).getTime() - new Date(left.deletedAt ?? left.updatedAt).getTime()),
    [trashFiltered],
  );
  const listItems = trashMode ? sortedTrash : sortedProjects;
  const selectedId = trashMode ? selectedTrashId : selectedProjectId;
  const currentProject = listItems.find((project) => project.id === selectedId) ?? listItems[0] ?? null;
  const currentIndex = currentProject ? listItems.findIndex((project) => project.id === currentProject.id) : -1;
  const previousProject = currentIndex > 0 ? listItems[currentIndex - 1] : null;
  const nextProject = currentIndex >= 0 && currentIndex < listItems.length - 1 ? listItems[currentIndex + 1] : null;
  const listBuckets = useMemo(() => {
    const items = trashMode ? sortedTrash : sortedProjects;
    return items.reduce<{ label: string; items: PrototypeProject[] }[]>((buckets, project) => {
      const label = dayBucket(trashMode ? project.deletedAt ?? project.updatedAt : project.updatedAt);
      const bucket = buckets[buckets.length - 1];
      if (bucket?.label === label) bucket.items.push(project);
      else buckets.push({ label, items: [project] });
      return buckets;
    }, []);
  }, [sortedProjects, sortedTrash, trashMode]);
  const selectedGroupName = groups.find((group) => group.id === selectedGroup)?.name ?? "全部分组";
  useEffect(() => {
    listScrollRef.current?.scrollTo({ top: 0 });
  }, [selectedGroup, statusFilter, search, trashMode]);

  useEffect(() => {
    if (!groupPanelOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setGroupPanelOpen(false);
      groupTriggerRef.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [groupPanelOpen]);
  const selectProject = (id: string) => {
    if (trashMode) setSelectedTrashId(id);
    else setSelectedProjectId(id);
    setMobileDetailOpen(true);
  };
  const switchTrashMode = (next: boolean) => {
    setTrashMode(next);
    setSelectedGroup(null);
    setMobileDetailOpen(false);
  };

  const resetDialog = () => {
    if (dialogCloseTimer.current) {
      window.clearTimeout(dialogCloseTimer.current);
      dialogCloseTimer.current = null;
    }
    setDialogClosing(false);
    setDialog(null);
    setError("");
    setUploadSelection(null);
    setUploadProgress(null);
    setActiveProject(null);
    setActiveGroup(null);
  };

  const closeDialog = () => {
    if (loading || dialogClosing) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      resetDialog();
      return;
    }
    setDialogClosing(true);
    dialogCloseTimer.current = window.setTimeout(() => resetDialog(), 160);
  };

  useEffect(() => () => {
    if (dialogCloseTimer.current) window.clearTimeout(dialogCloseTimer.current);
  }, []);

  function beginDialog(next: Exclude<Dialog, null>) {
    if (dialogCloseTimer.current) {
      window.clearTimeout(dialogCloseTimer.current);
      dialogCloseTimer.current = null;
    }
    setDialogClosing(false);
    setDialog(next);
  }

  function isFileDrag(event: React.DragEvent) {
    return Array.from(event.dataTransfer.types).includes("Files");
  }

  function handleDragEnter(event: React.DragEvent<HTMLElement>) {
    if (trashMode || dialog || loading || !isFileDrag(event)) return;
    event.preventDefault();
    dragDepth.current += 1;
    setDropActive(true);
  }

  function handleDragOver(event: React.DragEvent<HTMLElement>) {
    if (dialog || loading || !isFileDrag(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  }

  function handleDragLeave() {
    if (!dropActive) return;
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDropActive(false);
  }

  async function handleDrop(event: React.DragEvent<HTMLElement>) {
    if (trashMode || dialog || loading || !isFileDrag(event)) return;
    event.preventDefault();
    dragDepth.current = 0;
    setDropActive(false);
    try {
      const { files, paths } = await collectDroppedFiles(event.dataTransfer);
      const selection = createPrototypeUploadSelection(files, paths);
      setActiveProject(null);
      setName(selection.suggestedName);
      setGroupId(selectedGroup ?? "");
      setUploadSelection(selection);
      setUploadProgress(null);
      setError("");
      beginDialog("upload");
    } catch (dropError) {
      setError(dropError instanceof Error ? dropError.message : "无法读取拖入的内容");
    }
  }

  function openUpload(project?: PrototypeProject) {
    setActiveProject(project ?? null);
    setName(project?.name ?? "");
    setGroupId(project?.groupId ?? selectedGroup ?? "");
    setUploadSelection(null);
    setUploadProgress(null);
    setError("");
    beginDialog("upload");
  }

  function openEdit(project: PrototypeProject) {
    setActiveProject(project);
    setName(project.name);
    setGroupId(project.groupId ?? "");
    beginDialog("edit");
  }

  async function openHistory(project: PrototypeProject) {
    beginDialog("history");
    setHistoryLoading(true);
    setHistoryError("");
    setUpdateHistory([]);
    try {
      const response = await fetch(withBasePath(`/api/projects/${project.id}/updates`));
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message ?? "更新记录加载失败");
      setUpdateHistory(Array.isArray(result.updates) ? result.updates : []);
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : "更新记录加载失败");
    } finally {
      setHistoryLoading(false);
    }
  }

  function openShare(project: PrototypeProject) {
    setActiveProject(project);
    setShareEnabled(project.shareEnabled);
    setShareExpiresAt(toDatetimeLocalValue(project.shareExpiresAt));
    setSharePreset(project.shareExpiresAt ? "custom" : "forever");
    setSharePassword(project.sharePassword ?? "");
    beginDialog("share");
  }

  function openPublic(project: PrototypeProject) {
    setActiveProject(project);
    setPublicEnabled(project.isPublic);
    setCategoryId(project.categoryId ?? "");
    setError("");
    beginDialog("public");
  }

  async function uploadSelected() {
    if (!uploadSelection) return setError("请选择 HTML、ZIP、RAR 或项目文件夹");
    const updating = Boolean(activeProject);
    setLoading(true);
    setError("");
    try {
      const endpoint = withBasePath(activeProject ? `/api/projects/${activeProject.id}/file` : "/api/projects");
      const form = new FormData();
      setUploadProgress({
        phase: uploadSelection.kind === "folder" ? "packing" : "uploading",
        percent: 0,
      });
      await appendPrototypeUpload(form, uploadSelection, setUploadProgress);
      if (name.trim()) form.set("name", name.trim());
      if (groupId) form.set("groupId", groupId);
      if (!activeProject && selectedDepartmentId) form.set("departmentId", selectedDepartmentId);
      const result = await uploadPrototypeForm<{ project: PrototypeProject }>(
        endpoint,
        form,
        setUploadProgress,
        uploadSelection.kind === "folder" ? FOLDER_PACKING_COMPLETE_PERCENT : 0,
      );
      if (activeProject) {
        setProjects((items) => items.map((item) => item.id === result.project.id ? result.project : item));
      } else {
        setProjects((items) => [result.project, ...items]);
      }
      resetDialog();
      setMessage(updating ? "原型已更新" : "原型已上传");
      router.refresh();
    } catch (cause) {
      setUploadProgress(null);
      setError(cause instanceof Error ? cause.message : "上传失败");
    } finally {
      setLoading(false);
    }
  }

  async function updateProject(project: PrototypeProject, changes: Record<string, unknown>) {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(withBasePath(`/api/projects/${project.id}`), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? "保存失败");
      setProjects((items) => items.map((item) => {
        if (item.id !== project.id) return item;
        if (result.project) return result.project;
        return { ...item, ...changes, updatedAt: new Date().toISOString() } as PrototypeProject;
      }));
      setDialog(null);
      router.refresh();
      return (result.project ?? null) as PrototypeProject | null;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "保存失败");
    } finally {
      setLoading(false);
    }
    return null;
  }

  async function saveEdit() {
    if (!activeProject) return;
    const saved = await updateProject(activeProject, { name, groupId: groupId || null });
    if (saved) setMessage("原型信息已保存");
  }

  async function savePublic() {
    if (!activeProject) return;
    if (publicEnabled && !categoryId) return setError("请选择业务分类");
    const saved = await updateProject(activeProject, {
      isPublic: publicEnabled,
      ...(publicEnabled ? { categoryId } : {}),
    });
    if (saved) setMessage(publicEnabled ? "已公开到广场" : "已取消公开");
  }

  function applySharePreset(preset: SharePreset) {
    setSharePreset(preset);
    if (preset === "forever") {
      setShareExpiresAt("");
      return;
    }
    if (preset === "custom") return;
    const days = preset === "1d" ? 1 : preset === "7d" ? 7 : 30;
    setShareExpiresAt(toDatetimeLocalValue(new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()));
  }

  async function saveShare() {
    if (!activeProject) return;
    if (shareEnabled && sharePreset === "custom" && !shareExpiresAt) {
      setError("请选择自定义时间");
      return;
    }
    const changes: Record<string, unknown> = {
      shareEnabled,
      shareExpiresAt: shareExpiresAt ? new Date(shareExpiresAt).toISOString() : null,
    };
    if (shareEnabled) changes.sharePassword = sharePassword;
    const saved = await updateProject(activeProject, changes);
    if (!saved) return;
    if (!shareEnabled) {
      setMessage("分享已关闭");
      return;
    }
    if (await copyText(formatShareDetails(saved, shareUrl(saved)))) {
      setMessage(saved.sharePassword ? "分享链接和密码已自动复制" : "分享链接已自动复制");
    } else {
      setMessage("分享已保存，但浏览器未授权自动复制");
    }
  }

  async function saveGroup() {
    if (!groupName.trim()) return setError("请输入分组名称");
    setLoading(true);
    const response = await fetch(withBasePath(activeGroup ? `/api/groups/${activeGroup.id}` : "/api/groups"), {
      method: activeGroup ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: groupName, parentId: groupParentId || null }),
    });
    const result = await response.json();
    setLoading(false);
    if (!response.ok) return setError(result.message ?? "保存失败");
    setGroups((items) => activeGroup
      ? items.map((item) => item.id === activeGroup.id ? { ...item, ...result.group } : item)
      : [...items, result.group]);
    setExpandedGroups((items) => new Set([...items, groupParentId].filter(Boolean)));
    setGroupName("");
    setActiveGroup(null);
    setDialog(null);
    setMessage(activeGroup ? "分组信息已保存" : "分组已新增");
  }

  async function removeGroup(group: PrototypeGroup) {
    const response = await fetch(withBasePath(`/api/groups/${group.id}`), { method: "DELETE" });
    const result = await response.json();
    if (!response.ok) {
      setDeleteTarget(null);
      return setError(result.message ?? "删除失败");
    }
    setGroups((items) => items.filter((item) => item.id !== group.id));
    if (selectedGroup === group.id) setSelectedGroup(null);
    setDeleteTarget(null);
    setMessage("分组已删除");
  }

  async function removeProject(project: PrototypeProject) {
    const response = await fetch(withBasePath(`/api/projects/${project.id}`), { method: "DELETE" });
    const result = await response.json().catch(() => ({}));
    setDeleteTarget(null);
    if (!response.ok) {
      setError(result.message ?? "删除失败");
      return;
    }
    const deletedAt = typeof result.deletedAt === "string" ? result.deletedAt : new Date().toISOString();
    setProjects((items) => items.filter((item) => item.id !== project.id));
    setTrash((items) => [{ ...project, deletedAt, shareEnabled: false, isPublic: false }, ...items]);
    setMessage("原型已移入回收站");
  }

  async function restoreProject(project: PrototypeProject) {
    const response = await fetch(withBasePath(`/api/projects/${project.id}/restore`), { method: "POST" });
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      setError(result.message ?? "恢复失败");
      return;
    }
    setTrash((items) => items.filter((item) => item.id !== project.id));
    setProjects((items) => [{ ...project, deletedAt: null }, ...items]);
    setMessage("原型已恢复");
  }

  async function emptyTrash() {
    const response = await fetch(withBasePath("/api/projects/trash"), { method: "DELETE" });
    const result = await response.json().catch(() => ({}));
    setConfirmEmptyTrash(false);
    if (!response.ok) {
      setError(result.message ?? "清空回收站失败");
      return;
    }
    setTrash([]);
    setMessage("回收站已清空");
    router.refresh();
  }

  async function retryPreview(project: PrototypeProject) {
    setProjects((items) => items.map((item) => item.id === project.id
      ? { ...item, previewStatus: "pending", previewError: null }
      : item));
    const response = await fetch(withBasePath(`/api/projects/${project.id}/preview`), { method: "POST" });
    if (!response.ok) {
      const result = await response.json();
      setProjects((items) => items.map((item) => item.id === project.id
        ? { ...item, previewStatus: "failed" }
        : item));
      setError(result.message ?? "预览图重试失败");
    } else {
      setMessage("预览图已重新加入生成队列");
    }
  }

  const projectUrl = (project: PrototypeProject) => `${demoUrl}/project/${project.publicCode}/`;
  const shareUrl = (project: PrototypeProject) => `${demoUrl}/share/${project.shareCode}/`;
  const downloadUrl = (project: PrototypeProject) => withBasePath(`/api/projects/${project.id}/download`);
  const usagePercent = Math.min(100, (storageBytes / storageLimitBytes) * 100);

  async function copyShare(project: PrototypeProject) {
    if (!project.shareEnabled) return;
    if (await copyText(formatShareDetails(project, shareUrl(project)))) {
      setMessage(project.sharePassword ? "分享链接和密码已复制" : "分享链接已复制");
    } else {
      setMessage("浏览器未授权复制，请在分享弹窗中查看");
    }
  }

  async function copyCurrentShareDetails() {
    if (!activeProject) return;
    const details = formatShareDetails({
      ...activeProject,
      sharePassword,
      shareExpiresAt: shareExpiresAt ? new Date(shareExpiresAt).toISOString() : null,
    }, shareUrl(activeProject));
    if (await copyText(details)) setMessage("分享信息已复制");
    else setError("浏览器未授权复制，请手动选择分享信息");
  }

  function openGroupDialog(group?: PrototypeGroup, parentId?: string) {
    setGroupPanelOpen(false);
    setActiveGroup(group ?? null);
    setGroupName(group?.name ?? "");
    setGroupParentId(group ? group.parentId ?? "" : parentId ?? selectedGroup ?? "");
    setError("");
    beginDialog("group");
  }

  function groupDescendantIds(rootId: string) {
    const ids = new Set([rootId]);
    let changed = true;
    while (changed) {
      changed = false;
      groups.forEach((group) => {
        if (group.parentId && ids.has(group.parentId) && !ids.has(group.id)) {
          ids.add(group.id);
          changed = true;
        }
      });
    }
    return ids;
  }

  function groupProjectCount(rootId: string) {
    const ids = groupDescendantIds(rootId);
    return projects.filter((project) => project.groupId && ids.has(project.groupId)).length;
  }

  function renderGroups(parentId: string | null, depth = 0): React.ReactNode {
    const children = groups.filter((group) =>
      group.parentId === parentId
      || (parentId === null && group.parentId && !groups.some((item) => item.id === group.parentId)),
    );
    return children.map((group) => {
      const hasChildren = groups.some((item) => item.parentId === group.id);
      return (
        <div key={group.id}>
          <div className={`group-tree-row${selectedGroup === group.id ? " is-active" : ""}`} style={{ paddingLeft: 8 + depth * 18 }}>
            <button
              className={`group-toggle${expandedGroups.has(group.id) ? " is-open" : ""}`}
              type="button"
              disabled={!hasChildren}
              title={expandedGroups.has(group.id) ? "收起" : "展开"}
              onClick={() => setExpandedGroups((items) => {
                const next = new Set(items);
                if (next.has(group.id)) next.delete(group.id);
                else next.add(group.id);
                return next;
              })}
            >
              {hasChildren ? <ChevronRight size={13} /> : <span />}
            </button>
            <button className="group-tree-name" type="button" onClick={() => { setSelectedGroup(group.id); setTrashMode(false); setGroupPanelOpen(false); groupTriggerRef.current?.focus(); }}>
              <Folder size={16} />
              <span>{group.name}</span>
              <b>{groupProjectCount(group.id)}</b>
            </button>
            <span className="group-row-actions">
              <button className="icon-button" type="button" title="新增下级分组" onClick={() => openGroupDialog(undefined, group.id)}><FolderPlus size={14} /></button>
              <button className="icon-button" type="button" title="编辑分组" onClick={() => openGroupDialog(group)}><Edit3 size={14} /></button>
              <button className="icon-button danger" type="button" title="删除分组" onClick={() => setDeleteTarget({ type: "group", item: group })}><Trash2 size={14} /></button>
            </span>
          </div>
          {hasChildren && expandedGroups.has(group.id) ? renderGroups(group.id, depth + 1) : null}
        </div>
      );
    });
  }

  return (
    <section
      className={`proto-workspace${mobileDetailOpen ? " is-mobile-detail" : ""}${dialogClosing ? " is-dialog-closing" : ""}`}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={(event) => void handleDrop(event)}
    >
      <SuccessMessage message={message} onClose={() => setMessage("")} />
      {dropActive ? (
        <div className="projects-drop-target" aria-hidden="true">
          <div>
            <UploadCloud size={28} />
            <b>松开鼠标，上传原型</b>
            <span>支持单 HTML、ZIP、RAR 或整个项目文件夹</span>
          </div>
        </div>
      ) : null}

      <aside className="proto-list-pane">
        <header className="proto-pane-head">
          <div className="proto-pane-title">
            <h1>{trashMode ? "回收站" : "原型库"}</h1>
            <span>{listItems.length} 个</span>
          </div>
          <div className="proto-pane-actions">
            {!trashMode ? (
              <button className="ui-button ui-button-primary proto-icon-button" type="button" title="上传原型" aria-label="上传原型" onClick={() => openUpload()}>
                <Plus size={16} />
              </button>
            ) : null}
          </div>
        </header>

        <div className="proto-list-tools">
          <label className="search-box">
            <input
              className="ui-input"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="搜索原型名称"
              aria-label="搜索原型名称"
            />
            <Search size={15} />
          </label>
          {!trashMode ? (
            <div className="proto-filter-row">
              <div className="proto-segment" role="tablist" aria-label="原型筛选">
                {([
                  ["all", "全部"],
                  ["public", "已公开"],
                  ["shared", "已共享"],
                ] as const).map(([value, label]) => (
                  <button
                    key={value}
                    className={statusFilter === value ? "is-active" : ""}
                    type="button"
                    role="tab"
                    aria-selected={statusFilter === value}
                    onClick={() => setStatusFilter(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="proto-group-anchor">
                <button
                  ref={groupTriggerRef}
                  className={`proto-group-trigger${selectedGroup ? " is-active" : ""}`}
                  type="button"
                  title={selectedGroup ? `分组：${selectedGroupName}` : "选择原型分组"}
                  aria-label={selectedGroup ? `原型分组：${selectedGroupName}` : "选择原型分组"}
                  aria-haspopup="true"
                  aria-expanded={groupPanelOpen}
                  onClick={() => setGroupPanelOpen((value) => !value)}
                >
                  <Folder size={13} />
                  <span>{selectedGroupName}</span>
                  <ChevronDown size={12} />
                </button>
                {groupPanelOpen ? (
                  <>
                    <button className="proto-popover-backdrop" type="button" aria-label="关闭分组面板" onClick={() => setGroupPanelOpen(false)} />
                    <div className="proto-group-popover" role="group" aria-label="原型分组">
                      <div className="group-tree-head">
                        <span>原型分组</span>
                        <button className="icon-button" type="button" title="新增分组" onClick={() => { setGroupPanelOpen(false); openGroupDialog(); }}>
                          <FolderPlus size={17} />
                        </button>
                      </div>
                      <div className="group-tree-scroll">
                        <button
                          className={`group-item${selectedGroup === null ? " is-active" : ""}`}
                          type="button"
                          onClick={() => { setSelectedGroup(null); setTrashMode(false); setGroupPanelOpen(false); groupTriggerRef.current?.focus(); }}
                        >
                          <Folder size={16} /><span>全部原型</span><b>{projects.length}</b>
                        </button>
                        {renderGroups(null)}
                      </div>
                      <div className="group-tree-trash">
                        <button
                          className="group-item"
                          type="button"
                          onClick={() => { setGroupPanelOpen(false); switchTrashMode(true); }}
                        >
                          <Trash2 size={16} /><span>回收站</span><b>{trash.length}</b>
                        </button>
                      </div>
                    </div>
                  </>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        <div className="proto-list-scroll" ref={listScrollRef}>
          {listItems.length === 0 ? (
            <div className="proto-list-empty">{trashMode ? "回收站为空" : "没有匹配的原型"}</div>
          ) : (
            listBuckets.map((bucket) => (
              <div className="proto-list-group" key={bucket.label}>
                <div className="proto-list-group-label">{bucket.label}</div>
                {bucket.items.map((project) => (
                  <button
                    className={`proto-row${currentProject?.id === project.id ? " is-active" : ""}`}
                    type="button"
                    key={project.id}
                    aria-current={currentProject?.id === project.id}
                    onClick={() => selectProject(project.id)}
                  >
                    <span className="proto-row-thumb">
                      {project.previewUrl
                        ? <Image src={project.previewUrl} alt="" fill sizes="44px" unoptimized />
                        : <FileCode2 size={15} />}
                    </span>
                    <span className="proto-row-main">
                      <span className="proto-row-top">
                        <b>{project.name}</b>
                        <time>{relativeLabel(trashMode ? project.deletedAt ?? project.updatedAt : project.updatedAt)}</time>
                      </span>
                      <span className="proto-row-sub">
                        {trashMode
                          ? `删除于 ${formatDate(project.deletedAt ?? project.updatedAt)}`
                          : `${categoryLabel(project)} · ${project.departmentName}`}
                      </span>
                    </span>
                    {!trashMode && (project.isPublic || project.shareEnabled) ? (
                      <span className="proto-row-flags">
                        {project.isPublic ? <Globe2 size={12} aria-label="已公开" /> : null}
                        {project.shareEnabled ? <Link2 size={12} aria-label="已共享" /> : null}
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
            ))
          )}
        </div>

        <footer className="proto-list-foot">
          <button className={`proto-foot-link${trashMode ? " is-active" : ""}`} type="button" onClick={() => switchTrashMode(!trashMode)}>
            <Trash2 size={15} />回收站<b>{trash.length}</b>
          </button>
          <div className="proto-storage">
            <div><span>存储用量</span><b>{formatBytes(storageBytes)} / {formatBytes(storageLimitBytes)}</b></div>
            <span className="storage-track"><i style={{ width: `${usagePercent}%` }} /></span>
          </div>
        </footer>
      </aside>

      <section className="proto-detail-pane">
        <header className="proto-pane-head">
          <div className="proto-pane-title">
            <button className="icon-button proto-back" type="button" title="返回列表" aria-label="返回列表" onClick={() => setMobileDetailOpen(false)}>
              <ChevronLeft size={17} />
            </button>
            <h1>{trashMode ? "回收站预览" : "原型预览"}</h1>
            <span>{listItems.length ? `${currentIndex + 1} / ${listItems.length}` : "0 / 0"}</span>
          </div>
          <div className="proto-pane-actions">
            <button className="icon-button" type="button" title="上一个" aria-label="上一个" disabled={!previousProject} onClick={() => previousProject && selectProject(previousProject.id)}>
              <ChevronUp size={17} />
            </button>
            <button className="icon-button" type="button" title="下一个" aria-label="下一个" disabled={!nextProject} onClick={() => nextProject && selectProject(nextProject.id)}>
              <ChevronDown size={17} />
            </button>
            {currentProject ? (
              <a className="icon-button" href={projectUrl(currentProject)} target="_blank" rel="noreferrer" title="打开原型" aria-label="打开原型">
                <ExternalLink size={17} />
              </a>
            ) : null}
            {currentProject && !trashMode ? (
              <button className="icon-button" type="button" title="分享设置" aria-label="分享设置" onClick={() => openShare(currentProject)}>
                <Share2 size={17} />
              </button>
            ) : null}
            {currentProject && currentProject.previewStatus === "failed" ? (
              <button className="icon-button" type="button" title="重新生成预览图" aria-label="重新生成预览图" onClick={() => void retryPreview(currentProject)}>
                <RefreshCw size={17} />
              </button>
            ) : null}
          </div>
        </header>

        <div className="proto-detail-scroll">
          {currentProject ? (
            <>
              <div className="proto-detail-title">
                <h2>{currentProject.name}</h2>
                <div className="proto-detail-tags">
                  {trashMode ? (
                    <span className="status-tag">已移入回收站</span>
                  ) : (
                    <>
                      <span className={`status-tag${currentProject.isPublic ? " status-tag-success" : ""}`}>{currentProject.isPublic ? "已公开" : "未公开"}</span>
                      <span className={`status-tag${currentProject.shareEnabled ? " status-tag-primary" : ""}`}>{currentProject.shareEnabled ? "已共享" : "未共享"}</span>
                      <span className="status-tag">{categoryLabel(currentProject)}</span>
                    </>
                  )}
                </div>
                <p>
                  {currentProject.ownerName} · {currentProject.departmentName} · 更新于{" "}
                  {new Date(currentProject.updatedAt).toLocaleString("zh-CN", { hour12: false })}
                  {!trashMode ? (
                    <button
                      className="proto-history-inline"
                      type="button"
                      title="更新记录"
                      aria-label="更新记录"
                      onClick={() => void openHistory(currentProject)}
                    >
                      <History size={13} />
                    </button>
                  ) : null}
                  {" · "}
                  <span className="proto-visit-count">{currentProject.visitCount}</span> 次访问
                </p>
              </div>

              <a
                className="proto-preview-frame"
                href={trashMode ? undefined : projectUrl(currentProject)}
                target={trashMode ? undefined : "_blank"}
                rel="noreferrer"
                aria-label={`预览 ${currentProject.name}`}
                onClick={trashMode ? (event) => event.preventDefault() : undefined}
              >
                {currentProject.previewUrl ? (
                  <Image
                    src={currentProject.previewUrl}
                    alt={`${currentProject.name}首页预览`}
                    fill
                    sizes="(max-width: 1200px) 100vw, 60vw"
                    unoptimized
                  />
                ) : (
                  <span className={`proto-preview-empty${currentProject.previewStatus === "failed" ? " is-failed" : ""}`}>
                    {currentProject.previewStatus === "failed" ? (
                      <>
                        <FileCode2 size={28} />
                        <b>预览图生成失败</b>
                        <button className="ui-button ui-button-sm" type="button" onClick={(event) => { event.preventDefault(); void retryPreview(currentProject); }}>
                          重新生成
                        </button>
                      </>
                    ) : (
                      <>
                        <LoaderCircle className="preview-spinner" size={26} />
                        <b>预览图生成中</b>
                      </>
                    )}
                  </span>
                )}
                {trashMode ? (
                  <span className="proto-preview-note"><Trash2 size={13} />已移入回收站，不可预览</span>
                ) : (
                  <span className="proto-preview-cta"><ExternalLink size={14} />打开原型</span>
                )}
              </a>

              <div className="proto-detail-actions">
                {trashMode ? (
                  <>
                    <button className="ui-button ui-button-primary" type="button" onClick={() => void restoreProject(currentProject)}>
                      <RotateCcw size={16} />恢复原型
                    </button>
                    <button className="ui-button ui-button-danger" type="button" disabled={trash.length === 0} onClick={() => setConfirmEmptyTrash(true)}>
                      <Trash2 size={16} />清空回收站
                    </button>
                  </>
                ) : (
                  <>
                    <button className="ui-button" type="button" onClick={() => openEdit(currentProject)}><Edit3 size={16} />编辑信息</button>
                    <button className="ui-button" type="button" onClick={() => openUpload(currentProject)}><RefreshCw size={16} />更新文件</button>
                    <button className="ui-button" type="button" onClick={() => window.location.assign(downloadUrl(currentProject))}><Download size={16} />下载</button>
                    <button className="ui-button" type="button" onClick={() => openShare(currentProject)}><Share2 size={16} />分享设置</button>
                    <button className="ui-button proto-compact-only" type="button" onClick={() => openPublic(currentProject)}><Eye size={16} />公开设置</button>
                    <button className="ui-button ui-button-danger proto-compact-only" type="button" onClick={() => setDeleteTarget({ type: "project", item: currentProject })}><Trash2 size={16} />移入回收站</button>
                  </>
                )}
              </div>
            </>
          ) : (
            <div className="proto-detail-empty">
              <FileCode2 size={30} />
              <b>{trashMode ? "回收站为空" : filteredProjects.length ? "选择一个原型查看预览" : projects.length ? "没有匹配的原型" : "还没有原型"}</b>
              <p>{trashMode ? "删除的原型会先放到这里，可随时恢复。" : projects.length ? "调整关键词或筛选条件后再试。" : "上传 HTML、ZIP、RAR 或项目文件夹后，会自动生成首页预览。"}</p>
              {!trashMode ? (
                <button className="ui-button ui-button-primary" type="button" onClick={() => openUpload()}>
                  <UploadCloud size={16} />上传原型
                </button>
              ) : null}
            </div>
          )}
        </div>
      </section>

      <aside className="proto-info-pane">
        {currentProject ? (
          <>
            <div className="proto-owner">
              <span className="proto-owner-avatar">{currentProject.ownerName.slice(0, 1)}</span>
              <b>{currentProject.ownerName}</b>
              <small>{currentProject.departmentName}</small>
            </div>
            <div className="proto-info-actions">
              {trashMode ? (
                <button className="ui-button ui-button-primary" type="button" onClick={() => void restoreProject(currentProject)}>
                  <RotateCcw size={16} />恢复原型
                </button>
              ) : (
                <a className="ui-button ui-button-primary" href={projectUrl(currentProject)} target="_blank" rel="noreferrer">
                  <ExternalLink size={16} />打开原型
                </a>
              )}
              {!trashMode ? (
                <button className="ui-button" type="button" onClick={() => openShare(currentProject)}>
                  <Share2 size={16} />分享
                </button>
              ) : null}
            </div>

            <section className="proto-info-section">
              <h3>详情</h3>
              <dl className="proto-info-list">
                <div><dt>业务分类</dt><dd>{categoryLabel(currentProject)}</dd></div>
                <div><dt>所属分组</dt><dd>{groups.find((group) => group.id === currentProject.groupId)?.name ?? "未分组"}</dd></div>
                <div><dt>文件大小</dt><dd>{formatBytes(currentProject.fileSize)}</dd></div>
                <div><dt>访问量</dt><dd>{currentProject.visitCount}</dd></div>
                <div><dt>创建时间</dt><dd>{new Date(currentProject.createdAt).toLocaleDateString("zh-CN")}</dd></div>
                <div>
                  <dt>更新时间</dt>
                  <dd className="proto-info-time">
                    <time>{new Date(currentProject.updatedAt).toLocaleString("zh-CN", { hour12: false })}</time>
                    {!trashMode ? (
                      <button
                        className="proto-history-inline"
                        type="button"
                        title="更新记录"
                        aria-label="更新记录"
                        onClick={() => void openHistory(currentProject)}
                      >
                        <History size={14} />
                      </button>
                    ) : null}
                  </dd>
                </div>
                {trashMode && currentProject.deletedAt ? (
                  <div><dt>删除时间</dt><dd>{new Date(currentProject.deletedAt).toLocaleString("zh-CN", { hour12: false })}</dd></div>
                ) : null}
              </dl>
            </section>

            {!trashMode ? (
              <section className="proto-info-section">
                <h3>分享状态</h3>
                <dl className="proto-info-list">
                  <div><dt>公开广场</dt><dd><span className={`status-tag${currentProject.isPublic ? " status-tag-success" : ""}`}>{currentProject.isPublic ? "已公开" : "未公开"}</span></dd></div>
                  <div><dt>分享链接</dt><dd><span className={`status-tag${currentProject.shareEnabled ? " status-tag-primary" : ""}`}>{currentProject.shareEnabled ? "已开启" : "已关闭"}</span></dd></div>
                  {currentProject.shareEnabled ? (
                    <div><dt>有效期</dt><dd>{currentProject.shareExpiresAt ? new Date(currentProject.shareExpiresAt).toLocaleDateString("zh-CN") : "长期有效"}</dd></div>
                  ) : null}
                  {currentProject.shareEnabled ? (
                    <div><dt>访问密码</dt><dd>{currentProject.shareHasPassword ? "已设置" : "无"}</dd></div>
                  ) : null}
                </dl>
                <div className="proto-info-buttons">
                  <button className="ui-button ui-button-sm" type="button" onClick={() => openPublic(currentProject)}><Eye size={14} />公开设置</button>
                  {currentProject.shareEnabled ? (
                    <button className="ui-button ui-button-sm" type="button" onClick={() => void copyShare(currentProject)}><Copy size={14} />复制分享</button>
                  ) : null}
                </div>
              </section>
            ) : null}

            <div className="proto-info-foot">
              {!trashMode ? (
                <button className="ui-button ui-button-danger" type="button" onClick={() => setDeleteTarget({ type: "project", item: currentProject })}>
                  <Trash2 size={15} />移入回收站
                </button>
              ) : null}
            </div>
          </>
        ) : (
          <div className="proto-info-empty">选择原型后显示详细信息</div>
        )}
      </aside>

      <ConfirmDialog open={Boolean(deleteTarget)} title={deleteTarget ? `删除“${deleteTarget.item.name}”？` : "确认删除？"} description={deleteTarget?.type === "group" ? "分组删除后无法恢复，请先确认分组内没有原型。" : "原型将移入回收站，可随时恢复；清空回收站后才会彻底删除。"} onCancel={() => setDeleteTarget(null)} onConfirm={() => { if (deleteTarget?.type === "group") void removeGroup(deleteTarget.item); if (deleteTarget?.type === "project") void removeProject(deleteTarget.item); }} />

      <ConfirmDialog
        open={confirmEmptyTrash}
        title="清空回收站？"
        description="请谨慎操作，清空回收站后无法恢复，可单独恢复某一个项目。"
        onCancel={() => setConfirmEmptyTrash(false)}
        onConfirm={() => void emptyTrash()}
      />

      {dialog === "history" && currentProject ? (
        <Modal
          title="更新记录"
          description="查看每次上传与文件更新的记录"
          onClose={closeDialog}
          footer={<button className="ui-button" onClick={closeDialog}>关闭</button>}
        >
          <div className="proto-history">
            <div className="proto-history-head">
              <span>{currentProject.name}</span>
              <small>{historyLoading ? "加载中" : `${updateHistory.length} 条记录`}</small>
            </div>
            {historyLoading ? (
              <div className="proto-history-state">正在加载更新记录…</div>
            ) : historyError ? (
              <div className="field-error">{historyError}</div>
            ) : updateHistory.length === 0 ? (
              <div className="proto-history-state">暂无更新记录</div>
            ) : (
              <ol className="proto-history-list">
                {updateHistory.map((item) => (
                  <li key={item.id}>
                    <span className={`proto-history-dot${item.kind === "initial" ? " is-initial" : ""}`} aria-hidden="true" />
                    <div className="proto-history-main">
                      <div className="proto-history-top">
                        <b>{item.kind === "initial" ? "首次上传" : "更新文件"}</b>
                        <time>{new Date(item.createdAt).toLocaleString("zh-CN", { hour12: false })}</time>
                      </div>
                      {item.hasArchive ? (
                        <a
                          className="proto-history-file is-download"
                          href={withBasePath(`/api/projects/${currentProject.id}/updates/${item.id}/download`)}
                          download
                          title={`下载 ${item.sourceName}`}
                        >
                          <FileCode2 size={14} />
                          <span>{item.sourceName}</span>
                          <small>{formatBytes(item.fileSize)}</small>
                          <Download size={13} className="proto-history-download" />
                        </a>
                      ) : (
                        <div className="proto-history-file">
                          <FileCode2 size={14} />
                          <span title={item.sourceName}>{item.sourceName}</span>
                          <small>{formatBytes(item.fileSize)}</small>
                          <em className="proto-history-missing">未归档</em>
                        </div>
                      )}
                      <small className="proto-history-actor">操作人：{item.actorName}</small>
                    </div>
                  </li>
                ))}
              </ol>
            )}
            <p className="proto-history-note">首次上传与每次更新文件都会记录在这里。</p>
          </div>
        </Modal>
      ) : null}

      {dialog === "upload" ? <Modal title={activeProject ? "更新原型" : "上传原型"} description="上传后自动生成首页预览，并生成独立访问入口" onClose={closeDialog} footer={<><button className="ui-button" onClick={closeDialog}>取消</button><button className="ui-button ui-button-primary" disabled={loading || !uploadSelection} onClick={() => void uploadSelected()}><UploadCloud size={16} />{loading ? "正在处理..." : activeProject ? "确认更新" : "确认上传"}</button></>}>
        <div className="dialog-form">
          <PrototypeUploadPicker disabled={loading} selection={uploadSelection} onError={setError} onChange={(selection) => { setUploadSelection(selection); if (!name.trim()) setName(selection.suggestedName); }} />
          {uploadProgress ? <PrototypeUploadProgressBar progress={uploadProgress} /> : null}
          <label className="form-field"><span className="form-label">原型名称</span><input className="ui-input" value={name} onChange={(event) => setName(event.target.value)} placeholder="留空则使用文件名" maxLength={80} /></label>
          {!activeProject ? <><label className="form-field"><span className="form-label">所属分组</span><PlatformTreeSelect value={groupId} onChange={setGroupId} emptyLabel="未分组" nodes={groups.map((group) => ({ id: group.id, label: group.name, parentId: group.parentId }))} /></label><p className="form-hint">归属部门：{selectedDepartment?.name ?? "未选择部门"}</p></> : <div className="replace-note"><RefreshCw size={16} /><span>更新成功后，新文件会直接替换旧文件，旧文件将被删除。</span></div>}
          {error ? <div className="field-error">{error}</div> : null}
        </div>
      </Modal> : null}

      {dialog === "edit" && activeProject ? <Modal title="编辑原型" description="修改原型名称和所属分组" onClose={closeDialog} footer={<><button className="ui-button" onClick={closeDialog}>取消</button><button className="ui-button ui-button-primary" disabled={loading} onClick={() => void saveEdit()}>{loading ? "保存中..." : "保存"}</button></>}><div className="dialog-form"><label className="form-field"><span className="form-label form-label-required">原型名称</span><input className="ui-input" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} /></label><label className="form-field"><span className="form-label">所属分组</span><PlatformTreeSelect value={groupId} onChange={setGroupId} emptyLabel="未分组" nodes={groups.map((group) => ({ id: group.id, label: group.name, parentId: group.parentId }))} /></label>{error ? <div className="field-error">{error}</div> : null}</div></Modal> : null}

      {dialog === "public" && activeProject ? <Modal title="公开设置" description="控制原型是否展示在公开广场" onClose={closeDialog} footer={<><button className="ui-button" onClick={closeDialog}>取消</button><button className="ui-button ui-button-primary" disabled={loading} onClick={() => void savePublic()}>{loading ? "保存中..." : "保存公开设置"}</button></>}><div className="dialog-form"><div className="share-switch-row"><div><b>公开到广场</b><p>开启后，所有已登录人员均可在公开广场访问。</p></div><button className={`toggle-switch${publicEnabled ? " is-on" : ""}`} type="button" role="switch" aria-label="公开到广场" aria-checked={publicEnabled} onClick={() => setPublicEnabled((value) => !value)} /></div>{publicEnabled ? <label className="form-field"><span className="form-label form-label-required">业务分类</span><PlatformSelect value={categoryId} onChange={setCategoryId} placeholder="请选择一级分类" options={categories.filter((item) => item.enabled).map((category) => ({ value: category.id, label: category.name }))} /></label> : null}{error ? <div className="field-error">{error}</div> : null}</div></Modal> : null}

      {dialog === "share" && activeProject ? (
        <Modal
          title="分享设置"
          description="配置分享链接、有效期和访问密码"
          onClose={closeDialog}
          footer={<><button className="ui-button" onClick={closeDialog}>取消</button><button className="ui-button ui-button-primary" disabled={loading} onClick={() => void saveShare()}>{loading ? "保存中..." : "保存分享设置"}</button></>}
        >
          <div className="dialog-form">
            <div className="share-switch-row">
              <div><b>开启分享链接</b><p>开启后，获得分享链接的人员可访问原型。</p></div>
              <button className={`toggle-switch${shareEnabled ? " is-on" : ""}`} type="button" role="switch" aria-label="开启分享" aria-checked={shareEnabled} onClick={() => setShareEnabled((value) => !value)} />
            </div>
            {shareEnabled ? (
              <>
                <label className="form-field">
                  <span className="form-label">有效期</span>
                  <PlatformSelect
                    value={sharePreset}
                    onChange={(value) => applySharePreset(value as SharePreset)}
                    options={[
                      { value: "1d", label: "1 天" },
                      { value: "7d", label: "7 天" },
                      { value: "30d", label: "30 天" },
                      { value: "forever", label: "永久有效" },
                      { value: "custom", label: "自定义时间" },
                    ]}
                  />
                  <span className="field-help">
                    {sharePreset === "forever"
                      ? "链接长期有效，可随时关闭"
                      : shareExpiresAt
                        ? `截止 ${new Date(shareExpiresAt).toLocaleString("zh-CN", { hour12: false })}`
                        : "请选择自定义时间"}
                  </span>
                </label>
                {sharePreset === "custom" ? (
                  <label className="form-field">
                    <span className="form-label">截止时间</span>
                    <input className="ui-input" type="datetime-local" aria-label="截止时间" value={shareExpiresAt} onChange={(event) => setShareExpiresAt(event.target.value)} />
                  </label>
                ) : null}
                <div className="form-field">
                  <span className="share-details-heading">
                    <span className="form-label">访问密码</span>
                    <button
                      className="ui-button ui-button-sm"
                      type="button"
                      title="生成随机密码"
                      onClick={() => setSharePassword(createTemporaryPassword())}
                    >
                      随机密码
                    </button>
                  </span>
                  <input className="ui-input" type="text" aria-label="访问密码" value={sharePassword} onChange={(event) => setSharePassword(event.target.value)} placeholder="留空表示无需密码" maxLength={64} autoComplete="off" />
                </div>
                <div className="form-field">
                  <span className="share-details-heading">
                    <span className="form-label">分享信息</span>
                    <button className="icon-button" type="button" title="复制分享信息" aria-label="复制分享信息" onClick={() => void copyCurrentShareDetails()}><Copy size={15} /></button>
                  </span>
                  <pre className="share-details-preview">{formatShareDetails({ ...activeProject, sharePassword, shareExpiresAt: shareExpiresAt ? new Date(shareExpiresAt).toISOString() : null }, shareUrl(activeProject))}</pre>
                </div>
              </>
            ) : null}
            {error ? <div className="field-error">{error}</div> : null}
          </div>
        </Modal>
      ) : null}

      {dialog === "group" ? <Modal title={activeGroup ? "编辑分组" : "新增分组"} description="用分组整理当前账号下的原型" onClose={closeDialog} footer={<><button className="ui-button" onClick={closeDialog}>取消</button><button className="ui-button ui-button-primary" disabled={loading} onClick={() => void saveGroup()}>{activeGroup ? <Edit3 size={16} /> : <FolderPlus size={16} />}{loading ? "保存中..." : "保存"}</button></>}><div className="dialog-form"><label className="form-field"><span className="form-label form-label-required">分组名称</span><input className="ui-input" value={groupName} onChange={(event) => setGroupName(event.target.value)} placeholder="请输入分组名称" maxLength={30} autoFocus /></label><label className="form-field"><span className="form-label">上级分组</span><PlatformTreeSelect value={groupParentId} onChange={setGroupParentId} emptyLabel="无，作为一级分组" nodes={groups.filter((group) => !activeGroup || !groupDescendantIds(activeGroup.id).has(group.id)).map((group) => ({ id: group.id, label: group.name, parentId: group.parentId }))} /></label>{error ? <div className="field-error">{error}</div> : null}</div></Modal> : null}
    </section>
  );
}
