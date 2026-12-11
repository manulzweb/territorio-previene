import type { NextFunction, Request, Response } from "express";

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const ALLOWED_CONTENT_TYPES = ["application/json", "multipart/form-data"];

/**
 * CSRF defence for every state-changing request (audit M-02). Replaces the deprecated `csurf`:
 * - a browser request must come from a trusted origin (Origin header, or Sec-Fetch-Site when Origin is absent);
 * - a request with a body must be JSON or multipart, so a plain HTML form (urlencoded / text/plain) is rejected.
 * Non-browser clients (curl, tests) send neither Origin nor Sec-Fetch-Site and carry no ambient cookie, so they pass.
 * Combined with the SameSite=Lax session cookie this covers cross-site and same-site (sibling subdomain) forgery.
 */
export function originGuard(trustedOrigins: readonly string[]) {
  const trusted = new Set(trustedOrigins.map((o) => o.trim()).filter(Boolean));
  return (req: Request, res: Response, next: NextFunction) => {
    if (!UNSAFE_METHODS.has(req.method)) return next();
    // Provider webhooks are server-to-server, form-encoded and authenticated by their own signature, not by cookies.
    // Browsers always send Origin or Sec-Fetch-Site, so a browser can never use this exemption.
    const path = (req.path ?? req.url ?? "").split("?")[0];
    if (path.startsWith("/api/webhooks/") && req.headers.origin === undefined && req.headers["sec-fetch-site"] === undefined) return next();

    const origin = req.headers.origin;
    if (origin !== undefined && !trusted.has(origin)) {
      return res.status(403).json({ code: "CSRF_ORIGIN", message: "Origen no permitido." });
    }
    if (origin === undefined && req.headers["sec-fetch-site"] === "cross-site") {
      return res.status(403).json({ code: "CSRF_ORIGIN", message: "Origen no permitido." });
    }

    const hasBody = Number(req.headers["content-length"] ?? 0) > 0 || req.headers["transfer-encoding"] !== undefined;
    const contentType = (req.headers["content-type"] ?? "").toLowerCase();
    if (hasBody && !ALLOWED_CONTENT_TYPES.some((t) => contentType.startsWith(t))) {
      return res.status(415).json({ code: "UNSUPPORTED_MEDIA_TYPE", message: "Tipo de contenido no permitido." });
    }
    return next();
  };
}
