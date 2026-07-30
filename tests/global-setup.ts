import { readFileSync, rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

export function setup() {
  rmSync("test.db", { force: true });
  const database = new DatabaseSync("test.db");
  const migration = readFileSync(
    "prisma/migrations/20260729122345_init/migration.sql",
    "utf8"
  );
  database.exec(migration);
  database.close();
}

export function teardown() {
  rmSync("test.db", { force: true });
  rmSync("test.db-journal", { force: true });
}
