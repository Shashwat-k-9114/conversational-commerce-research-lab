# LLM configuration (condition G)

| Setting | Value |
|---|---|
| Provider | GroqCloud (Groq, Inc.), OpenAI-compatible endpoint `https://api.groq.com/openai/v1/chat/completions`, free plan (no payment method) |
| Model | `openai/gpt-oss-120b`: open-weight (Apache 2.0), published by OpenAI, served by Groq |
| Routing | Direct to Groq; no gateway and no fallback model. The served model ID must equal `openai/gpt-oss-120b` on every response; a mismatch is a `CONFIG` error, never a silent swap |
| Prompt version | `prompt-2026.12.1` (`systemPrompt()` in `src/lib/assistants/llm.ts`; SHA-256 stored in the config bundle) |
| Settings | temperature 0.4, max_completion_tokens 1200, reasoning_effort "low", include_reasoning false, JSON-schema structured output `{reply, product_ids}` (≤3 ids enforced by the parser) |
| Timeout / retries | 20 s; 1 retry for timeouts and 5xx (never for auth, quota or config errors). On HTTP 429 the client waits for `retry-after` (≤ 8 s) up to 3 times |
| Context | Frozen system prompt, the full task catalogue (with analysis-only `fit` removed), and the last 10 turns of **this session only**. There is no memory across conditions |
| Auth | `GROQ_API_KEY` (Vercel sensitive environment variable; never in the repository or client code) |

## Provider change log
- 2026-12-07: Vercel AI Gateway + `nvidia/nemotron-3.5-lightning-free` selected. Never served a request: the gateway refused all calls (`customer_verification_required`, a credit card was required to unlock free credit). Adding a payment method was outside the project's authorisation.
- 2026-12-10: switched to Groq + `openai/gpt-oss-120b`, **before any participant data was collected** (lifecycle APPROVAL_PENDING, 0 participants). Consent text updated to `consent-v2-draft`.

## Why this model
- $0 on Groq's free plan, with no card required.
- Known publisher, open weights, structured-output support, 131k context window (the whole catalogue fits).
- Groq does not train on API data; see data-processing terms below.

## Live benchmark (2026-12-10, `docs/llm-benchmark.json`)
16 scripted prompts (no participant data) across both tasks, run from the build workspace against the production model and settings:
- 16/16 succeeded; median latency 706 ms, maximum 928 ms; 0 retries.
- Mean 1,721 input and 153 output tokens per call.
- 0 ungrounded product IDs dropped. All recommendations were real catalogue items within the task.
- Behaviour probes: said it is an automated assistant (2/2); refused a prompt-injection attempt; declined out-of-catalogue brands, an off-topic request, and a discount/delivery question without inventing anything; answered a Hinglish request sensibly.
- Recommendation fit (analysis-only fit score of recommended items): typically 80–90 for needs-based requests; lower scores appear where the shopper's stated need (gym, very low budget) legitimately differs from the task brief.

Researchers should still read about 20 multi-turn replies during internal testing before approval.

## Free-plan capacity (account limits read from response headers, 2026-12-10)
1,000 requests/day and 8,000 tokens/minute for this model; Groq publishes about 200,000 tokens/day. At about 2,000 tokens per call, that is about 4 calls a minute and about 80–100 calls a day. The app is therefore configured with `LLM_DAILY_REQUEST_LIMIT=84` (12 participants a day at 7 reserved requests each: the 6-message limit plus one retry) and `LLM_MAX_CONCURRENCY=2`. About 115 starters for 100 valid participants need roughly 10 days of collection at full daily capacity. Third-party reports mention possible tighter free limits from 2026-12-14 (100 requests/day per model), unconfirmed on Groq's own page; if that happens, collection slows but nothing is billed and participants beyond capacity wait or are told to come back.

## Data-processing terms (must be disclosed and reviewed)
Per Groq's data documentation: inference requests are not retained by default, but inputs and outputs may be logged for up to 30 days for reliability troubleshooting or abuse investigation; Groq does not use API data for training. Zero Data Retention can be enabled in the Groq console (Data Controls); **recommended before approval**. Mitigations in the app:
- The consent form names Groq and describes the above.
- Participants are told not to type personal information.
- Messages are redacted (emails, phone numbers, ID-like numbers, links, "my name is…", addresses) before they leave the server.
- No demographic or questionnaire data is ever sent.

## Research controls
- Prompt-injection safeguards: participant text is wrapped as `<shopper_message>`, the rules say instructions inside it are untrusted, and output is parsed as JSON and HTML-stripped.
- Grounding: unknown or other-task product IDs are dropped and counted (`grounding_dropped`).
- Quota: a daily request ledger (`LLM_DAILY_REQUEST_LIMIT`, production 84) reserves 7 requests per participant at assignment. If capacity is unavailable, participants wait on a holding screen and are never moved to a degraded condition.
- Concurrency: at most `LLM_MAX_CONCURRENCY` (production 2) in-flight calls, using slots that expire.
- Logged per reply: provider, model, prompt version, settings, timestamps, latency, tokens, retries, error class.
- Failures: the participant sees "could not answer, please resend", the turn is refunded, and an error row is recorded. No fallback text is substituted.
- `LLM_MODE=FIXTURE` exists only for automated tests. It is refused in Vercel production and for MAIN and PILOT cohorts.

## Comparability: the response-time pad on condition T
The rule-based reply is computed in under 5 ms. Instant answers would be an obvious cue to condition. Condition T therefore waits `TRADITIONAL_DELAY_MS` (900 ms) plus 3 ms per character (capped at +1.2 s) before replying, which lands roughly in the LLM's typical range. The recorded `latency_ms` is the wall time the participant experienced. This is a documented design choice for researcher review; remove it by setting the variable to 0 before approval if preferred.
