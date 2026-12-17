import { randomBytes, timingSafeEqual } from "node:crypto";

const LOOPBACK_HOSTNAMES = new Set(["127.0.0.1", "::1", "localhost"]);

export function isLoopbackHostname(hostname) {
  if (typeof hostname !== "string") return false;
  const normalized = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  return LOOPBACK_HOSTNAMES.has(normalized);
}

export function isLoopbackAddress(address) {
  if (typeof address !== "string") return false;
  const normalized = address.trim().toLowerCase();
  if (normalized === "::1") return true;
  const ipv4 = normalized.startsWith("::ffff:") ? normalized.slice(7) : normalized;
  const parts = ipv4.split(".");
  return (
    parts.length === 4 &&
    parts[0] === "127" &&
    parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)
  );
}

function effectivePort(url) {
  if (url.port) return url.port;
  if (url.protocol === "https:") return "443";
  return "80";
}

function parseAuthority(value) {
  if (typeof value !== "string" || !value || value !== value.trim()) return null;
  try {
    const url = new URL(`http://${value}`);
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

export function isAllowedManagerHost(hostHeader, managerPort) {
  const url = parseAuthority(hostHeader);
  return Boolean(
    url &&
      url.protocol === "http:" &&
      isLoopbackHostname(url.hostname) &&
      effectivePort(url) === String(managerPort),
  );
}

export function isAllowedManagerOrigin(origin, managerPort) {
  if (origin === undefined) return true;
  if (typeof origin !== "string" || !origin) return false;
  try {
    const url = new URL(origin);
    return (
      url.protocol === "http:" &&
      isLoopbackHostname(url.hostname) &&
      effectivePort(url) === String(managerPort) &&
      url.origin === origin
    );
  } catch {
    return false;
  }
}

export function isAllowedManagerRequest(request, managerPort, { enforceHostOrigin = true } = {}) {
  if (!isLoopbackAddress(request?.socket?.remoteAddress)) return false;
  if (!enforceHostOrigin) return true;
  const hostHeader = request?.headers?.host;
  const origin = request?.headers?.origin;
  if (
    !isAllowedManagerHost(hostHeader, managerPort) ||
    !isAllowedManagerOrigin(origin, managerPort)
  ) {
    return false;
  }
  if (origin === undefined) return true;
  return new URL(origin).origin === parseAuthority(hostHeader).origin;
}

export function generateApiKey() {
  return randomBytes(9).toString("base64url");
}

export function isAuthorizedApiRequest(request, expectedApiKey) {
  if (!expectedApiKey) return true;
  const authorization = request?.headers?.authorization;
  const bearer =
    typeof authorization === "string"
      ? authorization.match(/^\s*Bearer\s+(\S+)\s*$/i)?.[1]
      : null;
  const headerKey = request?.headers?.["x-api-key"];
  const supplied = bearer || (typeof headerKey === "string" ? headerKey.trim() : "");
  if (!supplied) return false;
  const actualBytes = Buffer.from(supplied, "utf8");
  const expectedBytes = Buffer.from(expectedApiKey, "utf8");
  return (
    actualBytes.length === expectedBytes.length &&
    timingSafeEqual(actualBytes, expectedBytes)
  );
}
