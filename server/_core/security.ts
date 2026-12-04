import type { NextFunction, Request, Response } from "express";
import { randomUUID } from "node:crypto";

const buckets = new Map<string, { windowStart: number; count: number }>();
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 60;

export function securityMiddleware(req: Request, res: Response, next: NextFunction) {
  const requestId = typeof req.headers["x-request-id"] === "string" && req.headers["x-request-id"].length < 80 ? req.headers["x-request-id"] : randomUUID();
  res.setHeader("X-Request-ID", requestId);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
}

export function rateLimit(maxRequests = MAX_REQUESTS) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip ?? "unknown"}:${req.path.split("/").slice(0, 4).join("/")}`;
    const now = Date.now();
    const current = buckets.get(key);
    if (!current || now - current.windowStart >= WINDOW_MS) {
      buckets.set(key, { windowStart: now, count: 1 });
      next();
      return;
    }
    current.count += 1;
    if (current.count > maxRequests) {
      res.setHeader("Retry-After", "60");
      res.status(429).json({ error: "Too many requests. Please retry shortly.", requestId: res.getHeader("X-Request-ID") });
      return;
    }
    next();
  };
}

export function requestLogger(req: Request, res: Response, next: NextFunction) {
  const started = Date.now();
  res.on("finish", () => {
    if (req.path.startsWith("/api/")) console.info(JSON.stringify({ event: "http_request", requestId: res.getHeader("X-Request-ID"), method: req.method, path: req.path, status: res.statusCode, durationMs: Date.now() - started }));
  });
  next();
}
