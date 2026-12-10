import { NextResponse } from "next/server";
import { normalizeBasePath, prefixWithBasePath, urlUnderBase, withBasePath } from "@/lib/app-path";
import { env } from "@/lib/env";
import { VISITOR_COOKIE } from "@/lib/visitor-session";

export function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function absoluteUrl(pathname: string, request: Request) {
  if (env.demoUrl) return new URL(urlUnderBase(env.demoUrl, pathname));
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const protocol = request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol.replace(":", "");
  const origin = host ? `${protocol}://${host}` : new URL(request.url).origin;
  return new URL(withBasePath(pathname), origin);
}

export function redirectToLogin(request: Request) {
  const login = absoluteUrl("/login", request);
  if (env.demoUrl) {
    login.searchParams.set("returnTo", viewerReturnTo(request.url, env.demoUrl).toString());
  } else {
    const requested = new URL(request.url);
    login.searchParams.set("returnTo", `${requested.pathname}${requested.search}`);
  }
  return NextResponse.redirect(login);
}

export function viewerReturnTo(requestUrl: string, demoUrl: string) {
  const requested = new URL(requestUrl);
  const returnTo = new URL(demoUrl);
  const demoBasePath = normalizeBasePath(returnTo.pathname);
  returnTo.pathname = prefixWithBasePath(requested.pathname, demoBasePath);
  returnTo.search = requested.search;
  returnTo.hash = "";
  return returnTo;
}

export function attachVisitorCookie(response: NextResponse, visitorId: string) {
  response.cookies.set(VISITOR_COOKIE, visitorId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 365 * 24 * 60 * 60,
  });
  return response;
}

function normalizeViewerBase(basePath: string) {
  return `/${basePath.replace(/^\/+|\/+$/g, "")}/`;
}

/**
 * 原型包（Vite/Webpack/Axure 产物）里常见 `src="/assets/x.js"` 这类根路径引用，
 * 直接访问会落到应用根而不是 /project/{code}/ 下，导致 404、页面空白。
 * 这里把根绝对路径改写到原型自己的 basePath 下；CSS 文件里的 url(/...) 同样处理。
 */
export function rewriteRootRelativeUrls(text: string, basePath: string) {
  const base = normalizeViewerBase(basePath);
  const mapUrl = (url: string) => {
    if (!url.startsWith("/") || url.startsWith("//")) return url;
    return url.startsWith(base) ? url : `${base}${url.slice(1)}`;
  };
  return text
    .replace(
      /(\s(?:src|href|poster|action)\s*=\s*)(["'])(\/(?!\/)[^"']*)\2/gi,
      (_match, prefix: string, quote: string, url: string) => `${prefix}${quote}${mapUrl(url)}${quote}`,
    )
    .replace(
      /(\ssrcset\s*=\s*)(["'])([^"']*)\2/gi,
      (_match, prefix: string, quote: string, value: string) => {
        const rewritten = value
          .split(",")
          .map((part) => {
            const [url, ...descriptor] = part.trim().split(/\s+/);
            return [mapUrl(url), ...descriptor].filter(Boolean).join(" ");
          })
          .join(", ");
        return `${prefix}${quote}${rewritten}${quote}`;
      },
    )
    .replace(
      /url\(\s*(["']?)(\/(?!\/)[^)"']*)\1\s*\)/gi,
      (_match, quote: string, url: string) => `url(${quote}${mapUrl(url)}${quote})`,
    );
}

/**
 * 部分打包产物（尤其是 Vite 生成的 JS）把资源路径硬编码成 `"/assets/x.png"` 或
 * `"/src/assets/x.png"` 字符串，浏览器会请求应用根路径。这里把这类字符串改写到
 * 原型自己的 basePath 下，避免图片、字体 404。
 */
export function rewriteRootAssetStrings(text: string, basePath: string) {
  const base = normalizeViewerBase(basePath);
  return text.replace(
    /(["'`(])\/(?:src\/)?assets\//g,
    (_match, prefix: string) => `${prefix}${base}assets/`,
  );
}

function injectBaseTag(html: string, basePath: string) {
  const rewritten = rewriteRootRelativeUrls(html, basePath);
  if (/<base\s/i.test(rewritten)) return rewritten;
  const base = `<base href="${escapeHtml(normalizeViewerBase(basePath))}">`;
  return /<head(?:\s[^>]*)?>/i.test(rewritten)
    ? rewritten.replace(/<head(?:\s[^>]*)?>/i, (head) => `${head}${base}`)
    : `${base}${rewritten}`;
}

export function prototypeHtmlResponse(
  html: string,
  options: { basePath: string; visitorId?: string },
) {
  const response = new NextResponse(injectBaseTag(html, options.basePath), {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, no-store, max-age=0",
      "x-content-type-options": "nosniff",
      "referrer-policy": "same-origin",
    },
  });
  return options.visitorId ? attachVisitorCookie(response, options.visitorId) : response;
}

export function assetContentType(assetPath: string) {
  const extension = assetPath.toLowerCase().split(".").pop() ?? "";
  const types: Record<string, string> = {
    html: "text/html; charset=utf-8",
    htm: "text/html; charset=utf-8",
    css: "text/css; charset=utf-8",
    js: "text/javascript; charset=utf-8",
    mjs: "text/javascript; charset=utf-8",
    json: "application/json; charset=utf-8",
    svg: "image/svg+xml",
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
    ico: "image/x-icon",
    woff: "font/woff",
    woff2: "font/woff2",
    ttf: "font/ttf",
    eot: "application/vnd.ms-fontobject",
    mp3: "audio/mpeg",
    mp4: "video/mp4",
    pdf: "application/pdf",
    xml: "application/xml; charset=utf-8",
    txt: "text/plain; charset=utf-8",
  };
  return types[extension] ?? "application/octet-stream";
}

export function prototypeAssetResponse(
  content: Uint8Array,
  assetPath: string,
  options: { visitorId?: string; basePath?: string } = {},
) {
  const extension = assetPath.toLowerCase().split(".").pop();
  const isTextAsset = extension === "css" || extension === "js" || extension === "mjs";
  const body = isTextAsset && options.basePath
    ? Buffer.from(rewriteRootAssetStrings(
        rewriteRootRelativeUrls(Buffer.from(content).toString("utf8"), options.basePath),
        options.basePath,
      ))
    : Buffer.from(content);
  const response = new NextResponse(body, {
    headers: {
      "content-type": assetContentType(assetPath),
      "cache-control": "private, no-store, max-age=0",
      "x-content-type-options": "nosniff",
      "referrer-policy": "same-origin",
    },
  });
  return options.visitorId ? attachVisitorCookie(response, options.visitorId) : response;
}

export function viewerMessagePage(input: {
  title: string;
  message: string;
  code?: number;
  passwordForm?: boolean;
  error?: string;
}) {
  const error = input.error ? `<div class="error">${escapeHtml(input.error)}</div>` : "";
  const form = input.passwordForm
    ? `<form method="post"><label for="share-password">访问密码</label><div class="row"><input id="share-password" name="password" type="password" autofocus required maxlength="64" placeholder="请输入分享密码"><button type="submit">访问原型</button></div></form>`
    : `<a href="${escapeHtml(urlUnderBase(env.manageUrl, "/projects"))}">返回原型中心</a>`;
  const mark = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/></svg>';
  const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(input.title)}</title><style>*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;padding:24px;color:#333;background:#f4f4f3;font:14px/22px Inter,"PingFang SC","Microsoft YaHei",system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased}.box{width:min(420px,100%);padding:28px;border:1px solid #e8e8e6;border-radius:14px;background:#fff;box-shadow:0 18px 40px rgba(15,23,42,.06)}.mark{width:36px;height:36px;display:grid;place-items:center;margin-bottom:20px;color:#fff;border-radius:9px;background:#0077e6}h1{margin:0 0 6px;color:#1a1a1a;font-size:20px;line-height:28px;font-weight:600;letter-spacing:-.01em}p{margin:0 0 20px;color:#777;font-size:13.5px;line-height:22px}label{display:block;margin-bottom:6px;color:#333;font-size:13px;font-weight:500}.row{display:grid;grid-template-columns:1fr auto;gap:8px}input{height:36px;padding:0 10px;color:#333;border:1px solid #e8e8e6;border-radius:8px;outline:none;background:#fff;font-size:13px}input::placeholder{color:#8a8a86}input:focus{border-color:#0077e6;box-shadow:0 0 0 3px rgba(0,119,230,.12)}button,a{height:36px;display:inline-flex;align-items:center;justify-content:center;padding:0 14px;color:#fff;border:0;border-radius:8px;background:#0077e6;font-size:13px;font-weight:500;text-decoration:none;cursor:pointer}button:hover,a:hover{background:#0066c7}.error{margin-bottom:12px;padding:8px 10px;color:#e5484d;background:#fdecec;border-radius:8px;font-size:13px}</style></head><body><main class="box"><div class="mark">${mark}</div><h1>${escapeHtml(input.title)}</h1><p>${escapeHtml(input.message)}</p>${error}${form}</main></body></html>`;
  return new NextResponse(html, {
    status: input.code ?? 200,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}
