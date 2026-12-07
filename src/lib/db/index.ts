import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import { env } from "@/lib/env";

export type DB = PostgresJsDatabase<typeof schema>;
type G = { __cclabSql?: ReturnType<typeof postgres>; __cclabDb?: DB };
const g = globalThis as unknown as G;

export function db(): DB {
  if (g.__cclabDb) return g.__cclabDb;
  const sql = postgres(env().DATABASE_URL, {
    max: process.env.VERCEL ? 3 : 10,
    idle_timeout: 20,
    connect_timeout: 10,
    prepare: false, // required for transaction-mode poolers (Supabase Supavisor)
    ssl: env().DATABASE_URL.includes("localhost") || env().DATABASE_URL.includes("127.0.0.1") ? false : "require",
  });
  g.__cclabSql = sql;
  g.__cclabDb = drizzle(sql, { schema });
  return g.__cclabDb;
}

export async function closeDb() {
  await g.__cclabSql?.end({ timeout: 5 });
  g.__cclabSql = undefined;
  g.__cclabDb = undefined;
}

export { schema };
