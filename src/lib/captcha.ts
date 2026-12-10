import { randomInt } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { env } from "@/lib/env";

function secret() {
  if (process.env.NODE_ENV === "production" && (!env.sessionSigningSecret || env.sessionSigningSecret.length < 32)) {
    throw new Error("生产环境 SESSION_SIGNING_SECRET 至少需要 32 个字符");
  }
  return new TextEncoder().encode(env.sessionSigningSecret ?? "prototype-local-demo-signing-secret-change-me");
}

export function createCaptchaText() {
  const chars = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  return Array.from({ length: 4 }, () => chars[randomInt(chars.length)]).join("");
}

export async function createCaptchaToken(answer: string) {
  return new SignJWT({ answer: answer.toUpperCase() })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(secret());
}

export async function verifyCaptchaToken(token: string | undefined, answer: string) {
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload.answer === answer.trim().toUpperCase();
  } catch {
    return false;
  }
}

export function createCaptchaSvg(answer: string) {
  const lines = Array.from({ length: 5 }, (_, index) => {
    const y = 7 + index * 7;
    return `<path d="M4 ${y} C 28 ${y + 8}, 68 ${y - 7}, 92 ${y + 3}" stroke="#${index % 2 ? "9AA6B8" : "6C7A90"}" stroke-opacity=".3" fill="none"/>`;
  }).join("");
  const text = answer
    .split("")
    .map(
      (char, index) =>
        `<text x="${15 + index * 20}" y="27" font-size="18" font-family="Arial, sans-serif" font-weight="700" fill="#1f1f1f" transform="rotate(${index % 2 ? 6 : -5} ${15 + index * 20} 27)">${char}</text>`,
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="40" viewBox="0 0 96 40"><rect width="96" height="40" rx="8" fill="#F8F8F7"/>${lines}${text}</svg>`;
}
