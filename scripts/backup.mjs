import { DatabaseSync, backup } from "node:sqlite";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
  chmodSync,
  mkdirSync,
  existsSync,
  linkSync,
} from "node:fs";
import { join, dirname, resolve } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
export async function transfer(mode, source, target, keyHex) {
  if (!/^[0-9a-f]{64}$/i.test(keyHex || ""))
    throw Error("Defina BACKUP_KEY_HEX com 32 bytes aleatórios.");
  if (
    !["backup", "restore"].includes(mode) ||
    !source ||
    !target ||
    existsSync(target)
  )
    throw Error("Use uma origem existente e um destino novo.");
  const key = Buffer.from(keyHex, "hex"),
    magic = Buffer.from("FELDB01"),
    dir = mkdtempSync(join(tmpdir(), "fel-")),
    tmp = join(dir, "snapshot");
  try {
    mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
    if (mode === "backup") {
      const db = new DatabaseSync(source, { readOnly: true });
      try {
        await backup(db, tmp);
      } finally {
        db.close();
      }
      const iv = randomBytes(12),
        cipher = createCipheriv("aes-256-gcm", key, iv);
      cipher.setAAD(magic);
      const data = Buffer.concat([
        cipher.update(readFileSync(tmp)),
        cipher.final(),
      ]);
      const stage = mkdtempSync(join(dirname(target), ".backup-"));
      try {
        const file = join(stage, "archive");
        writeFileSync(
          file,
          Buffer.concat([magic, iv, cipher.getAuthTag(), data]),
          { flag: "wx", mode: 0o600 },
        );
        linkSync(file, target);
      } finally {
        rmSync(stage, { recursive: true, force: true });
      }
    } else {
      const data = readFileSync(source);
      if (!data.subarray(0, 7).equals(magic)) throw Error("Formato inválido");
      const cipher = createDecipheriv("aes-256-gcm", key, data.subarray(7, 19));
      cipher.setAAD(magic);
      cipher.setAuthTag(data.subarray(19, 35));
      writeFileSync(
        tmp,
        Buffer.concat([cipher.update(data.subarray(35)), cipher.final()]),
        { mode: 0o600 },
      );
      const db = new DatabaseSync(tmp);
      try {
        if (db.prepare("PRAGMA integrity_check").get().integrity_check !== "ok")
          throw Error("Banco corrompido");
        db.exec("DELETE FROM sessions; PRAGMA wal_checkpoint(TRUNCATE)");
      } finally {
        db.close();
      }
      const staged = mkdtempSync(join(dirname(target), ".restore-"));
      try {
        const out = join(staged, "archive");
        writeFileSync(out, readFileSync(tmp), { mode: 0o600 });
        linkSync(out, target);
        chmodSync(target, 0o600);
      } finally {
        rmSync(staged, { recursive: true, force: true });
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
)
  await transfer(...process.argv.slice(2, 5), process.env.BACKUP_KEY_HEX);
