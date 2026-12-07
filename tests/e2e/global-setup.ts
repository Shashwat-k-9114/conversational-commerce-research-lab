import { execSync } from "node:child_process";
import { randomBytes, scryptSync } from "node:crypto";
import postgres from "postgres";
import { E2E_ENV } from "../../playwright.config";

export const RESEARCHER = { email: "e2e-researcher@test.local", password: "E2e-Research-Passphrase-2026!" };

export default async function globalSetup() {
  execSync(`su postgres -c "dropdb --if-exists cclab_e2e; createdb -O cclab cclab_e2e"`, { stdio: "ignore" });
  execSync("node scripts/migrate.mjs", { env: { ...process.env, DATABASE_URL: E2E_ENV.DATABASE_URL }, stdio: "ignore" });
  const sql = postgres(E2E_ENV.DATABASE_URL, { max: 1, onnotice: () => {} });
  const salt = randomBytes(16);
  const key = scryptSync(RESEARCHER.password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  await sql`insert into researchers (email, display_name, password_hash) values (${RESEARCHER.email}, 'E2E Researcher', ${`scrypt$32768$8$1$${salt.toString("base64")}$${key.toString("base64")}`})`;
  await sql.end();
}
