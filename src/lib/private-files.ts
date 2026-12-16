import {
  chmodSync,
  closeSync,
  constants,
  fchmodSync,
  fstatSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  openSync,
  readSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { dirname, resolve, sep } from "node:path";

/** The explicitly configured root may have ancestors outside our control.
 * Its own directory and every application-owned descendant must be real directories. */
export function ensurePrivateDirectory(
  root: string,
  ...segments: string[]
): string {
  return privateDirectory(root, segments, true);
}
export function requirePrivateDirectory(
  root: string,
  ...segments: string[]
): string {
  return privateDirectory(root, segments, false);
}
function privateDirectory(
  root: string,
  segments: string[],
  create: boolean,
): string {
  if (create) mkdirSync(root, { recursive: true, mode: 0o700 });
  const rootInfo = lstatSync(root);
  if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink())
    throw new Error(
      "A private application directory must not be a symbolic link.",
    );
  if ((rootInfo.mode & 0o777) !== 0o700) chmodSync(root, 0o700);
  const canonicalRoot = realpathSync(root);
  let current = canonicalRoot;
  for (const segment of segments) {
    if (!/^[a-zA-Z0-9_-]{1,120}$/.test(segment))
      throw new Error("Invalid private directory identity.");
    current = resolve(current, segment);
    if (create) mkdirSync(current, { recursive: true, mode: 0o700 });
    const info = lstatSync(current);
    if (!info.isDirectory() || info.isSymbolicLink())
      throw new Error(
        "Application-owned directories must not be symbolic links.",
      );
    if ((info.mode & 0o777) !== 0o700) chmodSync(current, 0o700);
    if (!realpathSync(current).startsWith(canonicalRoot + sep))
      throw new Error("Private directory containment could not be verified.");
  }
  return current;
}

/** Open the leaf without following links, verify the opened inode, and bound bytes before decoding. */
export function readRegularFile(
  path: string,
  maxBytes: number,
  privateMode = false,
): Buffer {
  let fd: number | undefined;
  try {
    fd = openSync(
      path,
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
    const info = fstatSync(fd),
      named = lstatSync(path);
    if (
      !info.isFile() ||
      named.isSymbolicLink() ||
      !named.isFile() ||
      info.ino !== named.ino ||
      info.dev !== named.dev ||
      info.size > maxBytes ||
      (privateMode && info.nlink !== 1)
    )
      throw new Error("Invalid private file.");
    if (privateMode && (info.mode & 0o777) !== 0o600) fchmodSync(fd, 0o600);
    const buffer = Buffer.alloc(Math.min(info.size + 1, maxBytes + 1));
    let size = 0;
    while (size < buffer.length) {
      const count = readSync(fd, buffer, size, buffer.length - size, null);
      if (!count) break;
      size += count;
    }
    // A concurrently growing file must never be silently truncated and accepted.
    if (
      size > maxBytes ||
      size !== info.size ||
      readSync(fd, Buffer.alloc(1), 0, 1, null) !== 0
    )
      throw new Error("Private file size changed.");
    return buffer.subarray(0, size);
  } catch {
    throw new Error(
      "The private file is unavailable, unsafe, or exceeds its size limit.",
    );
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

export function createPrivateFile(path: string, content: string): void {
  const fd = openSync(
    path,
    constants.O_WRONLY |
      constants.O_CREAT |
      constants.O_EXCL |
      constants.O_NOFOLLOW,
    0o600,
  );
  try {
    writeFileSync(fd, content, "utf8");
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

/** Tighten an existing database/sidecar without reading it or following a link. */
export function protectPrivateFile(path: string): void {
  const fd = openSync(
    path,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const info = fstatSync(fd),
      named = lstatSync(path);
    if (
      !info.isFile() ||
      named.isSymbolicLink() ||
      info.ino !== named.ino ||
      info.dev !== named.dev ||
      info.nlink !== 1
    )
      throw new Error("Application data files must be ordinary private files.");
    if ((info.mode & 0o777) !== 0o600) fchmodSync(fd, 0o600);
  } finally {
    closeSync(fd);
  }
}

export function verifyContainedParent(root: string, file: string): void {
  const canonicalRoot = realpathSync(root),
    canonicalParent = realpathSync(dirname(file));
  if (
    canonicalParent !== canonicalRoot &&
    !canonicalParent.startsWith(canonicalRoot + sep)
  )
    throw new Error("Private file containment could not be verified.");
}
