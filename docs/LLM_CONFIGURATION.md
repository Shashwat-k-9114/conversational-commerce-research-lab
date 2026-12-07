# LLM configuration (condition G)

| Setting | Value |
|---|---|
| Provider | Vercel AI Gateway (OpenAI-compatible endpoint `https://ai-gateway.vercel.sh/v1/chat/completions`) |
| Model | `nvidia/nemotron-3.5-lightning-free`: open-weight, 30B MoE (3B active), $0/token on the AI Gateway free tier |
| Routing | `providerOptions.gateway.only = ["nvidia"]`. The served model ID is checked on every response; a mismatch is a `CONFIG` error, never a silent swap |
| Prompt version | `prompt-2026.12.1` (`systemPrompt()` in `src/lib/assistants/llm.ts`; SHA-256 stored in the config bundle) |
| Settings | temperature 0.4, max_tokens 600, reasoning effort "none", JSON-schema structured output `{reply, product_ids[≤3]}` |
| Timeout / retries | 20 s; 1 retry for timeouts and 5xx (never for auth, quota or config errors) |
| Context | Frozen system prompt, the full task catalogue (with analysis-only `fit` removed), and the last 10 turns of **this session only**. There is no memory across conditions |
| Auth | Vercel OIDC token automatically on Vercel; `AI_GATEWAY_API_KEY` only for local development |

## Why this model (and what remains unverified)
- Zero marginal cost on the gateway's free tier, and no payment method is needed.
- Known publisher and open weights, unlike the free "stealth" models, whose identity is undisclosed.
- Structured-output support, and a very large context window, so the whole catalogue fits.
- Observed public uptime about 99.9% and p50 latency of about 0.7 s (gateway catalogue reading on 2026-12-07).

**Not yet benchmarked live.** The gateway would not issue an API key to this build session (403), and inference works only from a deployed Vercel function. Before approval, run the bounded live check (DEPLOYMENT_GUIDE.md §5) and review about 20 replies for:
- grounding,
- recommendation quality,
- hallucination,
- latency,
- tone.

If it underperforms, switch the model **before** approval. The model is part of the hashed configuration, so a change forces re-approval.

## Data-processing terms (must be disclosed and reviewed)
The gateway's model card states that *"the provider may retain prompts and responses for model improvement"*, and this endpoint has no zero-data-retention or no-training flag. Mitigations:
- The consent form discloses this explicitly.
- Participants are told not to type personal information.
- Messages are redacted (emails, phone numbers, ID-like numbers, links, "my name is…", addresses) before they leave the server.
- No demographic or questionnaire data is ever sent.

Zero-data-retention routing exists but needs Pro, Enterprise or purchased credits, so it is outside the ₹0 budget.

## Research controls
- Prompt-injection safeguards: participant text is wrapped as `<shopper_message>`, the rules say instructions inside it are untrusted, and output is parsed as JSON and HTML-stripped.
- Grounding: unknown or other-task product IDs are dropped and counted (`grounding_dropped`).
- Quota: a daily request ledger (`LLM_DAILY_REQUEST_LIMIT`, default 800) reserves 14 requests per participant at assignment. If capacity is unavailable, participants wait on a holding screen and are never moved to a degraded condition.
- Concurrency: at most `LLM_MAX_CONCURRENCY` (6) in-flight calls, using slots that expire.
- Logged per reply: provider, model, prompt version, settings, timestamps, latency, tokens, retries, error class.
- Failures: the participant sees "could not answer, please resend", the turn is refunded, and an error row is recorded. No fallback text is substituted.
- `LLM_MODE=FIXTURE` exists only for automated tests. It is refused in Vercel production and for MAIN and PILOT cohorts.

## Comparability: the response-time pad on condition T
The rule-based reply is computed in under 5 ms. Instant answers would be an obvious cue to condition. Condition T therefore waits `TRADITIONAL_DELAY_MS` (900 ms) plus 3 ms per character (capped at +1.2 s) before replying, which lands roughly in the LLM's typical range. The recorded `latency_ms` is the wall time the participant experienced. This is a documented design choice for researcher review; remove it by setting the variable to 0 before approval if preferred.
