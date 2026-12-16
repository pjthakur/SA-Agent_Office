import { randomBytes, randomUUID } from "node:crypto";
import {
  chmodSync,
  closeSync,
  constants,
  fchmodSync,
  fstatSync,
  fsyncSync,
  linkSync,
  lstatSync,
  mkdirSync,
  openSync,
  readSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { assertStorageAncestry } from "./storage-paths.mjs";

/** @param {string} dataDir */
function privateDirectory(dataDir) {
  assertStorageAncestry(dataDir);
  let directory;
  try {
    directory = lstatSync(dataDir);
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error).code !== "ENOENT")
      throw error;
    mkdirSync(dataDir, { recursive: true, mode: 0o700 });
    assertStorageAncestry(dataDir);
    directory = lstatSync(dataDir);
  }
  if (!directory.isDirectory() || directory.isSymbolicLink())
    throw new Error(
      "The access-code directory must be a private ordinary directory.",
    );
  if ((directory.mode & 0o777) !== 0o700) chmodSync(dataDir, 0o700);
}

/** Publish only a fully written secret; a competing initializer never overwrites the winner.
 * @param {string} dataDir
 * @param {string} file
 */
function initializeCode(dataDir, file) {
  const temporary = path.join(dataDir, `access-code-pending-${randomUUID()}`);
  const fd = openSync(
    temporary,
    constants.O_WRONLY |
      constants.O_CREAT |
      constants.O_EXCL |
      constants.O_NOFOLLOW,
    0o600,
  );
  try {
    writeFileSync(fd, randomBytes(24).toString("hex"), "utf8");
    fsyncSync(fd);
  } catch (error) {
    closeSync(fd);
    unlinkSync(temporary);
    throw error;
  }
  closeSync(fd);
  try {
    assertStorageAncestry(dataDir);
    try {
      linkSync(temporary, file);
    } catch (error) {
      if (/** @type {NodeJS.ErrnoException} */ (error).code !== "EEXIST")
        throw error;
    }
  } finally {
    unlinkSync(temporary);
  }
}

/** Shared by the plain-Node launcher and HTTP authentication. Never cache the secret itself.
 * @param {string} dataDir
 */
export function readLocalAccessCode(dataDir) {
  privateDirectory(dataDir);
  const file = path.join(dataDir, "local-access-code");
  let fd;
  try {
    try {
      fd = openSync(
        file,
        constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
      );
    } catch (error) {
      if (/** @type {NodeJS.ErrnoException} */ (error).code !== "ENOENT")
        throw error;
      initializeCode(dataDir, file);
      fd = openSync(
        file,
        constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
      );
    }
    let info = fstatSync(fd);
    // A winning publisher briefly owns a second link until its temporary name is
    // removed. Wait only for that bounded publication window; persistent links fail closed.
    if (info.nlink === 2) {
      const wait = new Int32Array(new SharedArrayBuffer(4));
      for (let attempt = 0; attempt < 10 && info.nlink === 2; attempt++) {
        Atomics.wait(wait, 0, 0, 2);
        info = fstatSync(fd);
      }
    }
    const named = lstatSync(file);
    assertStorageAncestry(dataDir);
    if (
      !info.isFile() ||
      named.isSymbolicLink() ||
      info.ino !== named.ino ||
      info.dev !== named.dev ||
      info.nlink !== 1 ||
      info.size > 256
    )
      throw new Error("Unsafe private file.");
    if ((info.mode & 0o777) !== 0o600) fchmodSync(fd, 0o600);
    const bytes = Buffer.alloc(257);
    let size = 0;
    while (size < bytes.length) {
      const count = readSync(fd, bytes, size, bytes.length - size, null);
      if (!count) break;
      size += count;
    }
    if (size > 256 || size !== info.size)
      throw new Error("Unsafe private file.");
    const value = bytes.subarray(0, size).toString("utf8").trim();
    if (!/^[a-f0-9]{48}$/.test(value))
      throw new Error(
        "The local access-code file is invalid. Restore a valid private access code before signing in.",
      );
    return value;
  } catch (error) {
    if (error instanceof Error && error.message.includes("file is invalid"))
      throw error;
    throw new Error(
      "The private file for the local access code is unavailable or unsafe.",
    );
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}
