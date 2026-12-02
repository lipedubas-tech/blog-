import { DatabaseSync } from "node:sqlite";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const [source, destination] = process.argv.slice(2);
if (!source || !destination)
  throw Error(
    "Uso: node scripts/export.mjs banco.sqlite diretório-novo-privado",
  );
const db = new DatabaseSync(source, { readOnly: true });
mkdirSync(destination, { mode: 0o700 });
mkdirSync(join(destination, "media"), { mode: 0o700 });
try {
  db.exec("BEGIN");
  const records = { schemaVersion: 1 };
  for (const table of [
    "docs",
    "history",
    "releases",
    "designs",
    "templates",
    "public_history",
  ])
    records[table] = db
      .prepare("SELECT * FROM " + table)
      .all()
      .map((r) => ({ ...r, data: JSON.parse(r.data) }));
  records.liveDesign = JSON.parse(
    db.prepare("SELECT value FROM settings WHERE key='liveDesign'").get().value,
  );
  writeFileSync(
    join(destination, "arquivo.json"),
    JSON.stringify(records, null, 2),
    { mode: 0o600 },
  );
  for (const { id, bytes } of db.prepare("SELECT * FROM media").iterate())
    writeFileSync(join(destination, "media", id + ".webp"), bytes, {
      mode: 0o600,
    });
  db.exec("COMMIT");
} finally {
  db.close();
}
