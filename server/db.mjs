import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { defaults } from "./model.mjs";
export function database(path) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS docs(id TEXT PRIMARY KEY, rev INTEGER NOT NULL, data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS history(id TEXT,rev INTEGER,data TEXT,at TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(id,rev),FOREIGN KEY(id) REFERENCES docs ON DELETE CASCADE);
 CREATE TABLE IF NOT EXISTS schedule(id TEXT PRIMARY KEY REFERENCES docs ON DELETE CASCADE,rev INTEGER,at INTEGER);
 CREATE TABLE IF NOT EXISTS mail_counts(day TEXT PRIMARY KEY,n INTEGER);
 CREATE TABLE IF NOT EXISTS releases(id TEXT PRIMARY KEY REFERENCES docs ON DELETE CASCADE, data TEXT NOT NULL,rev INTEGER);
 CREATE TABLE IF NOT EXISTS public_history(id TEXT REFERENCES releases ON DELETE CASCADE,rev INTEGER,data TEXT,PRIMARY KEY(id,rev));
 CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY, bytes BLOB NOT NULL);
 CREATE TABLE IF NOT EXISTS designs(rev INTEGER PRIMARY KEY,data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS templates(id TEXT PRIMARY KEY,name TEXT,data TEXT);
 CREATE TABLE IF NOT EXISTS comments(id TEXT PRIMARY KEY,post TEXT REFERENCES releases ON DELETE CASCADE,parent TEXT REFERENCES comments ON DELETE CASCADE,anchor TEXT,body TEXT,kind TEXT,reported INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS readers(email TEXT PRIMARY KEY,confirmed INTEGER DEFAULT 0,token TEXT UNIQUE,created INTEGER);
 CREATE TABLE IF NOT EXISTS mail_jobs(campaign TEXT,email TEXT,status TEXT, PRIMARY KEY(campaign,email));
 CREATE TABLE IF NOT EXISTS events(day TEXT,post TEXT,target TEXT,kind TEXT,n INTEGER,PRIMARY KEY(day,post,target,kind));
 CREATE TABLE IF NOT EXISTS limits(key TEXT PRIMARY KEY,n INTEGER,expires INTEGER);
 CREATE TABLE IF NOT EXISTS blocked(key TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS authors(comment TEXT PRIMARY KEY REFERENCES comments ON DELETE CASCADE,key TEXT);
 `);
  db.prepare("INSERT OR IGNORE INTO designs VALUES(1,?)").run(
    JSON.stringify(defaults),
  );
  db.prepare("INSERT OR IGNORE INTO settings VALUES('liveDesign',?)").run(
    JSON.stringify(defaults),
  );
  return db;
}
export function atomic(db, fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const r = fn();
    db.exec("COMMIT");
    return r;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
