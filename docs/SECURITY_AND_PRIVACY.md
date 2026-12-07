# Security and privacy assessment

## Threat model: risks and mitigations
| Threat | Mitigation | Verified by |
|---|---|---|
| Authentication bypass / broken access control | Every `/lab` page calls `requireResearcherPage()` server-side; every `/api/lab/*` handler is wrapped in `labRoute()`. No client-side-only checks. Invite-only accounts; no registration route exists | e2e: redirect plus 401 on export, lifecycle, purge and preview |
| Session fixation and theft | Random 256-bit opaque tokens; only HMAC(pepper) hashes stored; `__Host-` cookies, HttpOnly, Secure, SameSite=Strict (lab) or Lax (participant); 12 h absolute and 60 min idle expiry; revocation and password-change revocation | unit/integration; e2e sign-out |
| Brute force | scrypt (N=2^15) hashing; per-network and per-account rate limits; lockout after 8 failures for 15 minutes; constant-time comparison and dummy hashing for unknown accounts | e2e wrong password |
| CSRF | All state-changing routes require a same-origin `Origin` header and a JSON content type; SameSite cookies | e2e cross-origin POST → 403 |
| SQL injection | Drizzle query builder and parameterised `sql` templates only; the one `sql.raw` uses a fixed allow-listed column name | code review |
| XSS / HTML injection | React escaping; no `dangerouslySetInnerHTML`; LLM output HTML-stripped; strict nonce-based CSP (`script-src 'nonce-…' 'strict-dynamic'`, `frame-ancestors 'none'`, `object-src 'none'`) | e2e: `<script>` rendered as text |
| Participant ID manipulation, IDOR | Participants are identified only by an HTTP-only cookie token. No participant ID is ever accepted from the client; session, condition and task context are attached server-side | design; event route |
| Event forgery and data poisoning | Strict Zod schemas per event type; unknown types and fields rejected; payload ≤ 2 KB; batches ≤ 50; idempotency keys; server-authoritative critical events; client clock stored separately | unit; simulator |
| Prompt injection | Untrusted-input framing, rule section, JSON-only output, product-ID grounding, served-model check | unit |
| AI quota exhaustion | Daily ledger with reservations, concurrency slots, per-participant rate limits, message cap | integration (waitlist) |
| Export abuse | Researcher-only; blinded until freeze; cohorts separated; formula-injection neutralised; every export audited with SHA-256 manifest | integration + simulation |
| Secret leakage | Validated server-only env; no secrets in client bundles; `.env*` git-ignored; CI secret scan; OPS_TOKEN compared through SHA-256 + timingSafeEqual and removable | CI |
| Supabase auto-REST exposure | `supabase/hardening.sql`: revoke anon/authenticated, RLS on all tables, least-privilege `cclab_app` role. **PENDING YOUR APPROVAL (see GO_LIVE_CHECKLIST)** | not yet applied |
| Raw data tampering | DB triggers make raw tables append-only; deletes only inside withdrawal or purge transactions | integration |

## Privacy by design
- **Not collected:** names, emails, phone numbers, addresses, dates of birth, IP addresses (rate limiting uses a keyed hash that is never stored with research data), GPS, user-agent strings, keystrokes, mouse movement, clipboard or screen recordings. No third-party analytics, pixels or fonts.
- **Collected:** coarse device, OS and browser family; viewport bucket; language; whole-hour UTC offset; self-reported country and optional Indian region; age bracket.
- Small geographic cells (< 5) are suppressed in the dashboard.
- **Chat text** is not stored by default, only metrics. It is retained (redacted) only with a separate opt-in. All participant text is redacted before it reaches the LLM, the database or an export.
- **Withdrawal:** in-study, or later with a private code. All of the participant's rows are deleted by cascade; an anonymous audit row (SHA-256 of the ID) remains.

## Legal considerations (not a compliance claim)
- India's Digital Personal Data Protection Act, 2023 and the DPDP Rules apply to digital personal data processed in India. The design minimises personal data, but pseudonymous research data with free text can still be personal data. Obtain advice from your institution's ethics or data-protection office.
- International participants (for example in the EU or UK) may bring GDPR into scope. LLM processing in the USA is a cross-border transfer, disclosed in the consent form.
- Software safeguards do not by themselves establish legal compliance.

## Dependency findings
Runtime dependencies: `npm audit --omit=dev` found 1 high advisory (Zod GHSA-mrhx-c7xc-m3w5, memory exhaustion on oversized collections). Fixed by upgrading to zod ≥ 4.6.7; after that, 0 runtime vulnerabilities. All request bodies are also size-capped before parsing. Dev-only: esbuild ≤ 0.24.2 via drizzle-kit (affects only the local dev server). Re-run `npm audit` before launch.
