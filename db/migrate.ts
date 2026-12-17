import { readFile } from "node:fs/promises";
import { Pool } from "pg";
import {loadEnvConfig} from "@next/env";
loadEnvConfig(process.cwd());
if (!process.env.DATABASE_URL) throw Error("Set DATABASE_URL before migrating.");
const pool = new Pool({connectionString:process.env.DATABASE_URL});
try {
  await pool.query(await readFile(new URL("./schema.sql", import.meta.url),"utf8"));
  console.log("Database schema ready.");
} finally { await pool.end(); }
