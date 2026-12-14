import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { transfer } from "./backup.mjs";
export async function backupDay(
  { DB_PATH, BACKUP_DIR, BACKUP_KEY_HEX, BACKUP_DAYS },
  date = new Date(),
) {
  const ymd = date.toISOString().slice(0, 10),
    name = "archive-" + ymd + ".felbackup";
  mkdirSync(BACKUP_DIR, { recursive: true, mode: 0o700 });
  if (!readdirSync(BACKUP_DIR).includes(name))
    await transfer("backup", DB_PATH, join(BACKUP_DIR, name), BACKUP_KEY_HEX);
  const days = Math.max(1, Math.floor(Number(BACKUP_DAYS)) || 30);
  const cutoff = new Date(+date - days * 86400000).toISOString().slice(0, 10);
  for (const f of readdirSync(BACKUP_DIR))
    if (
      /^archive-\d{4}-\d\d-\d\d\.felbackup$/.test(f) &&
      f.slice(8, 18) < cutoff
    )
      rmSync(join(BACKUP_DIR, f));
}
