import { z } from "zod";

/** Validated server environment. Never import from client components. */
const schema = z.object({
  DATABASE_URL: z.string().url().or(z.string().startsWith("postgres")),
  ALLOCATION_SEED: z.string().min(32),
  SESSION_PEPPER: z.string().min(32),
  APP_ORIGIN: z.string().url().optional(),
  LLM_MODE: z.enum(["LIVE", "FIXTURE"]).default("LIVE"),
  LLM_DAILY_REQUEST_LIMIT: z.coerce.number().int().positive().default(800),
  LLM_MAX_CONCURRENCY: z.coerce.number().int().positive().default(6),
  EXPERIMENT_ID: z.string().default("cc-lab-2027"),
  TRADITIONAL_DELAY_MS: z.coerce.number().int().min(0).max(5000).default(900),
});

export type Env = z.infer<typeof schema>;
let cached: Env | null = null;

export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const keys = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Invalid server environment: ${keys}`);
  }
  if (process.env.VERCEL_ENV === "production" && parsed.data.LLM_MODE !== "LIVE") {
    throw new Error("LLM_MODE must be LIVE in production");
  }
  cached = parsed.data;
  return cached;
}

export function resetEnvCache() { cached = null; }
