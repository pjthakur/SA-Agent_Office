import { createHmac, timingSafeEqual } from "node:crypto";
import { readLocalAccessCode } from "./access-code.mjs";
import { resolveStoragePaths } from "./storage-paths.mjs";
const cookieName = "sa_founder";
let validatedConfiguration: { key: string; dataDir: string } | undefined;
function code() {
  const key = JSON.stringify([
    process.cwd(),
    process.env.SA_DATA_DIR || "",
    process.env.SA_WORKSPACE_DIR || "",
  ]);
  if (!validatedConfiguration || validatedConfiguration.key !== key) {
    validatedConfiguration = { key, dataDir: resolveStoragePaths().dataDir };
  }
  // Read the actual file every time: rotation invalidates existing cookies,
  // and the reader checks the relevant live ancestry instead of all app roots.
  return readLocalAccessCode(validatedConfiguration.dataDir);
}
function equal(a: string, b: string) {
  const left = Buffer.from(a),
    right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
export function authenticateCode(value: unknown) {
  if (typeof value !== "string") return false;
  const expected = code();
  return /^[a-f0-9]{48}$/.test(value) && equal(value, expected);
}
export function createSessionCookie(secure = false) {
  const expires = Date.now() + 7 * 86400000;
  const sig = createHmac("sha256", code())
    .update(String(expires))
    .digest("hex");
  return `${cookieName}=${expires}.${sig}; Path=/; HttpOnly; SameSite=Strict; Max-Age=604800${secure ? "; Secure" : ""}`;
}
export function isAuthenticated(req: Request) {
  const raw = req.headers
    .get("cookie")
    ?.split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith(cookieName + "="))
    ?.slice(cookieName.length + 1);
  if (!raw) return false;
  const match = /^(\d{13})\.([a-f0-9]{64})$/.exec(raw);
  if (!match) return false;
  const [, expires, sig] = match;
  if (Number(expires) < Date.now()) return false;
  return equal(sig, createHmac("sha256", code()).update(expires).digest("hex"));
}
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);
function loopbackPort(value: string, protocol: string) {
  const raw = value.trim().toLowerCase();
  if (!raw || /[,\s/]/.test(raw)) return null;
  let name = raw;
  let port = "";
  if (raw.startsWith("[")) {
    const end = raw.indexOf("]");
    if (end < 2) return null;
    name = raw.slice(1, end);
    const rest = raw.slice(end + 1);
    if (rest !== "" && !/^:\d{1,5}$/.test(rest)) return null;
    port = rest.slice(1);
  } else {
    const colon = raw.lastIndexOf(":");
    if (colon !== -1) {
      port = raw.slice(colon + 1);
      if (!/^\d{1,5}$/.test(port)) return null;
      name = raw.slice(0, colon);
    }
  }
  if (!LOOPBACK_HOSTS.has(name)) return null;
  const numeric = Number(port || (protocol === "https:" ? "443" : "80"));
  if (!Number.isInteger(numeric) || numeric < 1 || numeric > 65535) return null;
  return String(numeric);
}
export function assertLocal(req: Request, write = false) {
  const url = new URL(req.url);
  if (!["http:", "https:"].includes(url.protocol))
    throw new Error("Local HTTP access only");
  const urlPort = loopbackPort(url.host, url.protocol);
  if (!urlPort) throw new Error("Local access only");
  // Next.js rewrites 127.0.0.1 and ::1 to localhost on request.url. The browser
  // Host header still carries the address the user opened, so compare loopback
  // identity and port instead of the raw host string.
  if (loopbackPort(req.headers.get("host") || "", url.protocol) !== urlPort)
    throw new Error("Invalid local host");
  const forwardedHost = req.headers.get("x-forwarded-host");
  if (forwardedHost && loopbackPort(forwardedHost, url.protocol) !== urlPort)
    throw new Error("Forwarded hosts are not supported");
  const site = req.headers.get("sec-fetch-site");
  if (site === "cross-site")
    throw new Error("Cross-site access is not permitted");
  if (!write) return;
  let origin: URL | null = null;
  try {
    origin = req.headers.get("origin")
      ? new URL(req.headers.get("origin") || "")
      : null;
  } catch {
    origin = null;
  }
  if (
    !origin ||
    origin.protocol !== url.protocol ||
    loopbackPort(origin.host, origin.protocol) !== urlPort
  )
    throw new Error("A same-origin browser request is required");
}
