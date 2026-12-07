# Research questions and hypotheses (DRAFT v1, for researcher review)

**Provisional title.** *From Chatbots to Live LLMs: A Controlled Experiment on Consumer Trust, Purchase Intention and Shopping Behaviour in Conversational Commerce.*

## Background
The earlier evidence-mapping phases are not a completed systematic review: database coverage (Scopus/WoS) was never closed, and originality confidence was downgraded. They do give a defensible motivation, though.
- Most "generative AI" consumer studies in the provisional corpus did **not** expose participants to live LLM output. Genuine LLM exposure was found in 4 of 27 GenAI-framed records, a provisional floor.
- **No** study in the provisional core measured trust together with real purchase behaviour.
- Meta-analyses that surfaced late in that phase (Zehnle et al., 2025, *IJRM*; Srinivasa Raja et al., 2026, *JBR*) show that AI-response effects shrink as ecological validity rises, and that they depend on the comparison condition. The contribution here is therefore narrow and empirical: a direct, within-person comparison of a **genuine live LLM** with a **competent conventional assistant** on the same shopping task.

This experiment does **not** observe real purchases. Selections are simulated choices in a fictional store. That is more behavioural than a stated intention, but it is not a transaction.

## Research questions
- **RQ1.** Do consumers report different trust in a live LLM shopping assistant than in a conventional rule-based assistant, when both are used for comparable shopping tasks?
- **RQ2.** Do simulated shopping decisions differ between the two assistants: making any selection, and choosing a product the assistant recommended?
- **RQ3 (exploratory).** Is trust associated with choosing a recommended product, and does that association differ by assistant?

## Hypotheses
| ID | Status | Statement | Test |
|---|---|---|---|
| H1 | **Primary, confirmatory** | Trust (TIAS-12 mean) differs between conditions G and T. Two-sided; no direction is assumed. | Paired t-test on G − T. Wilcoxon signed-rank and a mixed model with period and task as sensitivity checks |
| H2 | Secondary | The proportion of tasks in which a recommended product is chosen differs between conditions | Exact McNemar test |
| H3 | Secondary | Purchase intention toward the selected product differs (participants who selected a product in both tasks) | Paired t-test |
| S1 | Secondary | Making any selection (vs choosing none) differs | Exact McNemar test |
| E1–E5 | Exploratory | S-TIAS and distrust subscales; decision confidence; overall preference; manipulation check; trust × recommendation acceptance (GEE) | See STATISTICAL_ANALYSIS_PLAN.md |

H2, H3 and S1 form one family with Holm correction. Exploratory results are labelled as such and are not corrected.

**Why two-sided?** The literature gives plausible arguments in both directions. Fluent, adaptive replies may raise trust. Hallucination, verbosity or the persuasion-knowledge effects of LLMs may lower it. Pre-committing to a direction would not be defensible.

## What the design can and cannot establish
- It can establish within-person differences between **these two implemented assistants** on **these two fictional tasks**, with participants recruited online.
- It cannot generalise to all chatbots or all LLMs, establish real purchasing, or support causal claims that trust drives choice. RQ3 is correlational within a randomised design.
