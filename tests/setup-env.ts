// Test environment: isolated local database, fixture inference only (never the live LLM).
process.env.DATABASE_URL ??= "postgres://cclab:cclab_local@localhost/cclab_test";
process.env.ALLOCATION_SEED ??= "test-allocation-seed-0123456789abcdef0123";
process.env.SESSION_PEPPER ??= "test-session-pepper-0123456789abcdef0123";
process.env.LLM_MODE = "FIXTURE";
process.env.TRADITIONAL_DELAY_MS = "0";
