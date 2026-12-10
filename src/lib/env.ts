const configuredStorageReserveRatio = Number(process.env.STORAGE_RESERVE_RATIO ?? "0.2");

/**
 * 站点地址允许只写主机名（如 192.168.2.208:666），这里补全协议并校验；
 * 留空表示使用相对路径/当前请求域名，非法值同样退回该行为，避免 new URL 抛错。
 */
function normalizeCookieDomain(value: string | undefined) {
  const trimmed = value?.trim().replace(/^\./, "");
  if (!trimmed || !trimmed.includes(".") || !/^[a-z0-9.-]+$/i.test(trimmed)) return undefined;
  return `.${trimmed}`;
}

function normalizeBaseUrl(value: string | undefined, fallback: string) {
  const trimmed = value?.trim();
  if (!trimmed) return fallback;
  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  try {
    const url = new URL(candidate);
    const host = url.hostname;
    const looksLikeHost = host === "localhost" || host.includes(".") || host.includes(":");
    if (!looksLikeHost) return fallback;
    return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
  } catch {
    return fallback;
  }
}

const manageUrl = normalizeBaseUrl(
  process.env.MANAGE_URL ?? process.env.NEXT_PUBLIC_MANAGE_URL,
  "",
);

export const env = {
  databaseUrl: process.env.DATABASE_URL,
  databasePoolMax: Number(process.env.DATABASE_POOL_MAX ?? 5),
  dataDir: process.env.DATA_DIR ?? ".data",
  backupStatusDir: process.env.BACKUP_STATUS_DIR,
  manageUrl,
  demoUrl: normalizeBaseUrl(
    process.env.DEMO_URL ?? process.env.NEXT_PUBLIC_DEMO_URL,
    manageUrl || "",
  ),
  authCookieDomain: normalizeCookieDomain(process.env.AUTH_COOKIE_DOMAIN),
  chromiumExecutablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
  sessionSigningSecret: process.env.SESSION_SIGNING_SECRET,
  sharePasswordEncryptionKey: process.env.SHARE_PASSWORD_ENCRYPTION_KEY,
  storageReserveRatio:
    Number.isFinite(configuredStorageReserveRatio) &&
    configuredStorageReserveRatio >= 0 &&
    configuredStorageReserveRatio < 1
      ? configuredStorageReserveRatio
      : 0.2,
};

const databaseConfigured = Boolean(env.databaseUrl);

export const isDemoMode =
  process.env.NODE_ENV !== "production" &&
  (process.env.DEMO_MODE === "true" || !databaseConfigured);

export function assertDatabaseConfigured() {
  if (!databaseConfigured) {
    throw new Error("缺少 DATABASE_URL，无法连接 PostgreSQL 数据库");
  }
}
