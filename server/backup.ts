import fs from 'fs';
import path from 'path';
import { db, getDbPath } from './db.ts';

const MAX_BACKUPS_TO_KEEP = 14;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export interface BackupInfo {
  filename: string;
  sizeBytes: number;
  createdAt: string;
}

export function getBackupsDir(): string {
  const dir = path.join(path.dirname(getDbPath()), 'backups');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function runDatabaseBackup(tag?: string): BackupInfo {
  const backupsDir = getBackupsDir();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const safeTag = tag ? `-${tag.replace(/[^a-zA-Z0-9_-]/g, '')}` : '';
  const filename = `sorteos-${stamp}${safeTag}.db`;
  const targetPath = path.join(backupsDir, filename);

  // Safe hot backup in WAL mode using VACUUM INTO
  const escapedPath = targetPath.replace(/'/g, "''");
  db.exec(`VACUUM INTO '${escapedPath}'`);

  pruneOldBackups();

  const stats = fs.statSync(targetPath);
  return {
    filename,
    sizeBytes: stats.size,
    createdAt: stats.mtime.toISOString(),
  };
}

export function pruneOldBackups(): void {
  const backupsDir = getBackupsDir();
  const files = fs
    .readdirSync(backupsDir)
    .filter((f) => f.endsWith('.db'))
    .map((f) => ({
      name: f,
      fullPath: path.join(backupsDir, f),
      mtime: fs.statSync(path.join(backupsDir, f)).mtimeMs,
    }))
    .sort((a, b) => b.mtime - a.mtime);

  for (let i = MAX_BACKUPS_TO_KEEP; i < files.length; i++) {
    try {
      fs.unlinkSync(files[i].fullPath);
    } catch {
      // Ignore deletion errors
    }
  }
}

export function listBackups(): BackupInfo[] {
  const backupsDir = getBackupsDir();
  return fs
    .readdirSync(backupsDir)
    .filter((f) => f.endsWith('.db'))
    .map((filename) => {
      const stats = fs.statSync(path.join(backupsDir, filename));
      return {
        filename,
        sizeBytes: stats.size,
        createdAt: stats.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getBackupFilePath(filename: string): string | null {
  const safeName = path.basename(filename);
  if (!safeName.endsWith('.db') || safeName !== filename) return null;
  const fullPath = path.join(getBackupsDir(), safeName);
  if (!fs.existsSync(fullPath)) return null;
  return fullPath;
}

export function startBackupScheduler(): NodeJS.Timeout {
  // Create an initial backup if none was created in the last 20 hours
  try {
    const existing = listBackups();
    const latestMs = existing[0] ? Date.parse(existing[0].createdAt) : 0;
    if (Date.now() - latestMs > 20 * 60 * 60 * 1000) {
      runDatabaseBackup('auto');
    }
  } catch (err) {
    console.error('Initial backup check failed:', err);
  }

  const timer = setInterval(() => {
    try {
      runDatabaseBackup('auto');
      console.log('Scheduled SQLite daily backup completed.');
    } catch (err) {
      console.error('Scheduled SQLite backup failed:', err);
    }
  }, ONE_DAY_MS);

  timer.unref();
  return timer;
}
