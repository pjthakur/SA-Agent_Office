# Backup and recovery

Stop the application with `npm run stop`, then run `npm run backup`. Stop any independently launched worker too. The backup command refuses a live launcher or recent worker heartbeat. It takes a consistent SQLite backup and archives data, employee/task workspaces and a manifest into `backups/`.

Backups contain private company information and the local founder access code. Archives are local, unencrypted and restricted to the current user by file permissions. Store them securely and exclude them from Git and external sharing. Symbolic links and special files are skipped to avoid following files outside the approved trees; skipped counts are reported. A regular file with multiple hard links stops the backup so the operator can inspect its ownership before retrying. Configured root directories must pass the shared separation and symlink checks before backup. [FILE_STRUCTURE.md](../../FILE_STRUCTURE.md) is the authoritative location and artifact-version map.

## Restore

1. Stop the web application and worker. Preserve the current data and workspaces in a separate private location before replacing anything.
2. Inspect an archive you trust with `tar -tzf <archive>`. Expected top-level entries are `data/`, `workspaces/` and `manifest.json`.
3. Extract it into a fresh private staging directory. Do not extract an untrusted archive directly over a live project.
4. Copy the restored data and workspaces to the configured local directories. Remove stale `launcher.json`, `worker.lock`, SQLite `-wal` and `-shm` files from the destination before installing the clean snapshot. Do not mix an old database with newer WAL files.
5. Start with `npm run dev`, authenticate with the restored private code, and inspect employee histories, tasks and artifacts. Resume interrupted work deliberately after checking the runtime account and billing settings.

A backup includes operational files and records, not application source or node_modules. Preserve the source repository and lockfile separately. Changing the founder access code invalidates existing browser sessions; stop the application before replacing that file.

New version/hash-named artifact files and supported earlier flat files are both retained. Artifact reads resolve within the currently configured data root and verify their exact recorded bytes; restoring to a different root must include the complete artifact tree, not only the database. Configuration changes do not move or merge an existing company directory automatically.

An unclean shutdown may leave interrupted tasks for the worker's recovery logic. Inspect their recorded state before resuming. If SQLite reports corruption, keep the failed database intact and restore a known good backup; do not overwrite your only copy.
