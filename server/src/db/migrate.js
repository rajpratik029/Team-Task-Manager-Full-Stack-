import { schemaSql } from "./schema.js";

export async function migrate(db) {
  await db.exec(schemaSql);
}

