# Free-tier resource budget (target additional spend: ₹0)

Limits verified 2026-12-07/08 from the official pages: vercel.com/docs/plans/hobby, supabase.com/pricing, vercel.com/docs/ai-gateway/pricing, and the AI Gateway model catalogue.

## Providers and hard limits
| Provider | Plan | Limits that matter | Behaviour when exceeded |
|---|---|---|---|
| Vercel (hosting) | Hobby (account `shashwat-k-9114`, plan confirmed via API) | 1M function invocations; 4 active-CPU hours; 360 GB-hrs memory; 100 GB data transfer per month; 300 s max function duration | The feature **pauses** for up to 30 days. Not billed |
| Supabase (Postgres, ap-south-1) | Free (org confirmed via API) | 500 MB database; 5 GB egress; **2 active projects** (both now in use); **paused after 1 week of inactivity**; no automatic backups | Read-only or paused. Not billed unless the org is upgraded |
| Vercel AI Gateway (LLM) | Free tier | Model `nvidia/nemotron-3.5-lightning-free` at $0/token; free-tier per-model rate limits (429) | 429 → the app retries once, then shows "please resend". Charges require purchased credits, and none exist |

## Estimated usage (from the simulator: about 25 API calls per completed journey; LLM figures are model-based estimates)
| Scenario | Participants | Function invocations | DB rows (approx.) | DB size | LLM requests | LLM input tokens |
|---|---|---|---|---|---|---|
| Development testing | 30 internal | ~1,500 | ~5k | < 5 MB | ~150 | ~0.7M |
| Pilot | 12–20 | ~1,000 | ~3k | < 3 MB | ~120 | ~0.6M |
| Main study | 100 | ~6,000 | ~25k | ~15–25 MB | ~600 (avg 6 G-turns) | ~2.7M |
| Main study | 150 | ~9,000 | ~38k | ~25–40 MB | ~900 | ~4M |

All are below 1% of the Vercel invocation allowance and about 5–8% of the database size limit. Active CPU per request is a few milliseconds of rendering and query building. Waiting on the LLM does not count as active CPU under Fluid compute.

## Application-level controls (do not rely on provider quotas alone)
- `LLM_DAILY_REQUEST_LIMIT` (default 800/day) with a per-participant reservation of 14 requests made at assignment. When full, new participants wait on a holding screen and active participants are protected.
- `LLM_MAX_CONCURRENCY` (6 in-flight calls).
- Per-participant rate limits: chat 8/min, events 60/min. Per-network: 60 study starts/hour. Login: 10 per 15 minutes per network and per account.
- Message cap of 12 per task; 400 characters per message; 600 max output tokens.
- Main-study hard cap (`main_hard_cap` = 110) stops enrolment automatically.

## Remaining paid-service risks (none active)
1. Purchasing AI Gateway credits moves the team to the paid tier. **Do not buy credits** and do not enable auto-reload.
2. Upgrading Vercel to Pro or Supabase to Pro would start billing. Neither is needed.
3. The free model could be withdrawn by its provider. The app would then raise `CONFIG`/`UPSTREAM` errors; **pause enrolment**, choose a replacement free model, re-approve and record a deviation.
4. **Supabase inactivity pause:** if nothing touches the database for 7 days (for example, before launch), the project pauses. Restoring it is free from the Supabase dashboard; check before opening recruitment.
5. The Vercel Hobby plan is described as being for personal, non-commercial use. Unfunded academic research fits that description, but check the current terms yourself.
