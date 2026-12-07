# Experiment configuration

The configuration bundle (`src/lib/server/config.ts`, `configBundle()`) is hashed into a version ID (`cfg-<sha256 prefix>`). It contains:

- catalogue version and SHA-256 (20 fictional products, two parallel tasks with a notional budget of ₹6,000 each);
- task briefs; the sequence plan;
- assistant T (`rules-v1`, response-delay setting) and assistant G (model, prompt version, settings, prompt SHA-256 per task);
- interaction limits (12 messages per task, 400 characters per message, at most 3 recommendations per reply, 10-turn context);
- instrument versions and item IDs; scoring rules;
- consent version (`consent-v1-draft`);
- allocation method and seed fingerprint.

**Lifecycle.** Until collection opens, any code change produces a new DRAFT version that both researchers must approve again. Once `LIVE_COLLECTION` starts, the version is locked: participants keep the version they started with, and changes must go through a recorded protocol deviation.

## Parallel tasks (comparability)
Both catalogues use the same price ladder (₹1,499–6,999), the same distribution of researcher-defined task fit (90/86/80/70/62/48/40/38/30/20), mirrored product roles, and one over-budget product each. Products appear in a fixed display order, using the same index pattern in both tasks. Both assistants receive identical catalogue information, and both render recommendations as identical product cards.

## Unavoidable differences between conditions (documented for the paper)
1. Language: G writes free-form, adaptive text; T uses templates.
2. Coverage: T fails on unanticipated phrasing ("I didn't understand"); G does not.
3. Latency profile: T is padded to a similar range, but variance differs.
4. Error modes: G can make grounding errors (counted); T cannot.

These differences are the treatment, not confounds to remove.
