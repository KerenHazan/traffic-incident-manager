import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import Database from "better-sqlite3";

export function createDatabase(databasePath = process.env.DB_PATH ?? resolve("data", "incidents.db")): Database.Database {
  if (databasePath !== ":memory:") {
    mkdirSync(dirname(databasePath), { recursive: true });
  }

  const database = new Database(databasePath);
  database.pragma("journal_mode = WAL");
  database.exec(`
    CREATE TABLE IF NOT EXISTS incidents (
      id TEXT PRIMARY KEY,
      intersection_name TEXT NOT NULL CHECK (length(intersection_name) BETWEEN 1 AND 120),
      description TEXT NOT NULL CHECK (length(description) BETWEEN 1 AND 1000),
      severity TEXT NOT NULL CHECK (severity IN ('Low', 'Medium', 'High')),
      status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'In Progress', 'Resolved')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);
  return database;
}
