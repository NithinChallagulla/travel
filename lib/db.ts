import { Pool } from "pg";
export const databaseReady = () => !!process.env.DATABASE_URL;
const globalDb = globalThis as typeof globalThis & {travelPool?:Pool};
export function db() {
  if (!process.env.DATABASE_URL) throw Error("Database is not configured");
  return globalDb.travelPool ??= new Pool({connectionString:process.env.DATABASE_URL,max:3,connectionTimeoutMillis:5000,idleTimeoutMillis:10000});
}
