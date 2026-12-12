
## Simplified mode (from 12 Dec 2026)
At the researchers' request, the approval steps are switched off:
- The study link is **always open** to the public (pause it from the database `experiments.enrolment_paused` if ever needed). There is no participant cap. Only the free AI quota limits how many people can do the AI task per day; anyone over the limit is asked to come back later.
- The **Research Lab** (`/lab`) has four pages: **Responses** (every completed participant with their key answers), **All participants**, **Download data** (one-row-per-participant CSV, or a ZIP with everything), and **Account** (password; a 24-hour test link whose answers are never counted).
- Results are visible and downloadable at any time. Analysis is done by the researchers after export (`analysis/statistical_analysis.py` is included in the ZIP).
- Participants are told plainly that this is independent research, not reviewed by an ethics committee (`docs/ETHICS_SELF_ASSESSMENT.md`).
