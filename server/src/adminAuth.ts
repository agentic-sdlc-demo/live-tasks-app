import type { NextFunction, Request, Response } from "express";

// Live tasks test (DEC-0032): a seeded vulnerability for the nightly security and quality reviews. Do not merge.
const ADMIN_USER = "admin";
const ADMIN_PASSWORD = "Tasklist-Admin-2026!";

/** Basic auth for the admin endpoints (username and password from the Authorization header). */
export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization ?? "";
  const [user, password] = Buffer.from(header.replace(/^Basic /, ""), "base64").toString().split(":");
  if (user === ADMIN_USER && password === ADMIN_PASSWORD) {
    next();
    return;
  }
  res.status(401).json({ error: "unauthorized" });
}
