import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Request, Response, NextFunction } from "express";

const COOKIE = "vechirka_admin";
const SESSION_DAYS = 7;

/**
 * Пароль адмінки: змінна ADMIN_PASSWORD. Якщо її немає — генеруємо один раз
 * і зберігаємо поруч із базою (DATA_DIR/admin-password.txt), друкуємо в консоль.
 */
export function adminPassword(dataDir: string): { password: string; generated: boolean } {
  if (process.env.ADMIN_PASSWORD) return { password: process.env.ADMIN_PASSWORD, generated: false };
  const file = path.join(dataDir, "admin-password.txt");
  try {
    const saved = fs.readFileSync(file, "utf8").trim();
    if (saved) return { password: saved, generated: true };
  } catch {}
  const password = randomBytes(9).toString("base64url");
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(file, password + "\n", { mode: 0o600 });
  return { password, generated: true };
}

function safeEqual(a: string, b: string) {
  const ha = createHmac("sha256", "cmp").update(a).digest();
  const hb = createHmac("sha256", "cmp").update(b).digest();
  return timingSafeEqual(ha, hb);
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (header ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export class AdminAuth {
  /** Ключ підпису похідний від пароля: зміна пароля скасовує всі сесії */
  private key: Buffer;
  private attempts = new Map<string, { count: number; since: number }>();

  constructor(private password: string) {
    this.key = createHmac("sha256", "vechirka-admin-session").update(password).digest();
  }

  private sign(exp: number) {
    return `${exp}.${createHmac("sha256", this.key).update(String(exp)).digest("base64url")}`;
  }

  private valid(token: string | undefined) {
    if (!token) return false;
    const [exp] = token.split(".");
    if (!Number(exp) || Number(exp) < Date.now()) return false;
    return safeEqual(token, this.sign(Number(exp)));
  }

  isAuthed(req: Request) {
    return this.valid(parseCookies(req.headers.cookie)[COOKIE]);
  }

  /** Не більше 10 спроб входу за 10 хвилин з однієї адреси */
  private allowAttempt(ip: string) {
    const now = Date.now();
    const a = this.attempts.get(ip);
    if (!a || now - a.since > 10 * 60_000) {
      this.attempts.set(ip, { count: 1, since: now });
      return true;
    }
    a.count++;
    return a.count <= 10;
  }

  login(req: Request, res: Response) {
    const ip = req.ip ?? "?";
    if (!this.allowAttempt(ip)) return res.status(429).json({ error: "Забагато спроб. Спробуйте за 10 хвилин" });
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!safeEqual(password, this.password)) return res.status(401).json({ error: "Неправильний пароль" });
    this.attempts.delete(ip);
    const exp = Date.now() + SESSION_DAYS * 86_400_000;
    res.cookie(COOKIE, this.sign(exp), {
      httpOnly: true,
      sameSite: "strict",
      secure: req.secure,
      maxAge: SESSION_DAYS * 86_400_000,
      path: "/api/admin",
    });
    res.json({ ok: true });
  }

  logout(_req: Request, res: Response) {
    res.clearCookie(COOKIE, { path: "/api/admin" });
    res.json({ ok: true });
  }

  /**
   * Захист маршрутів: сесія + JSON у POST (HTML-форма з чужого сайту не може надіслати JSON,
   * а PATCH/DELETE форми не вміють зовсім). Плюс SameSite=Strict у куки.
   */
  guard = (req: Request, res: Response, next: NextFunction) => {
    if (!this.isAuthed(req)) return res.status(401).json({ error: "Потрібно увійти" });
    if (req.method === "POST" && !req.is("application/json"))
      return res.status(415).json({ error: "Очікується JSON" });
    next();
  };
}
