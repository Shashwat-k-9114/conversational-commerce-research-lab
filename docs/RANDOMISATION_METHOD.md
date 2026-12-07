# Randomisation method

- **Units.** Participants, allocated to sequences A–D (SEQUENCE_PLAN in `src/lib/randomisation.ts`):

| Seq | Period 1 | Period 2 |
|---|---|---|
| A | T + headphones | G + speakers |
| B | G + headphones | T + speakers |
| C | T + speakers | G + headphones |
| D | G + speakers | T + headphones |

- **Method.** Permuted blocks of 4. Each block contains A, B, C and D once, in an order given by a Fisher–Yates shuffle whose random numbers are `HMAC-SHA256(ALLOCATION_SEED, "<cohort>:<block>:<i>")`.
- **Cohorts** (MAIN, PILOT, INTERNAL_TEST, SYNTHETIC) have independent allocation lists.
- **Seed.** A secret of at least 32 characters, stored only as the Vercel environment secret. The database and the approved configuration store its SHA-256 fingerprint, so the list can be regenerated and audited once the seed is disclosed at dataset freeze.
- **Concealment.** The next slot cannot be predicted without the seed. Researchers never see upcoming allocations.
- **Atomicity.** Assignment runs in one database transaction under a cohort-specific advisory lock. It takes the lowest unconsumed slot (`assigned_at IS NULL`), marks it, and writes `sequence_assignments`, whose primary key is the participant ID. Re-entering never reassigns.
- **Withdrawals.** Slots are not reused after withdrawal, so the record of consumed slots is preserved. Completed-count balance can drift slightly; this is reported.
- **Verification.**
  - Unit tests: every block is a permutation, balance stays within 1 at every n, results are deterministic for a seed.
  - Integration test: 40 parallel assignments give 40 unique slots and exactly 10/10/10/10.
  - Simulation: 120 HTTP journeys stayed balanced within 1.
- **Assignment point.** After consent and the baseline questionnaire, and only once daily LLM capacity has been reserved.
