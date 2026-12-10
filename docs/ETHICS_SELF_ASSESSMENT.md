# Ethics self-assessment (independent research, no ethics committee)

**Study:** From Chatbots to Live LLMs: a controlled experiment on consumer trust, purchase intention and shopping behaviour in conversational commerce.
**Researchers:** Shashwat Kashyap and Viddushi Choudhary, independent researchers, with no university or company affiliation.
**Date of assessment:** 2026-12-10. **Status recorded in the dashboard as:** `SELF_ASSESSED_NO_COMMITTEE`.

## What this is, and what it is not
This study has **not** been reviewed by an ethics committee (IRB/IEC). The researchers have no institutional affiliation, and therefore no committee to apply to. This document records the researchers' own assessment of risk against recognised principles. It is **not** an ethics approval or an exemption, and must never be described as one: not to participants, not in recruitment messages, and not in any paper.

What participants are told (consent form, "Who is running the study?"), verbatim: *"Because there is no university involved, this study has not been reviewed by an ethics committee. We have assessed it ourselves as minimal risk: it is anonymous, asks nothing sensitive, uses a fictional shop with no real purchases, and you can stop or withdraw at any time."*

## Principles used
- Respect for persons, beneficence and justice, as in the Belmont Report (1979).
- Informed, voluntary consent; the right to withdraw; minimal data. These are general principles of the Declaration of Helsinki and the ICMR National Ethical Guidelines (2017). Note: the ICMR guidelines formally cover biomedical and health research, which this study is not; they are used here as a reference for the risk categories.
- The researchers' reading of the "less than minimal risk" description in the ICMR guidelines: research whose probability of harm is no greater than in daily life or routine online activity.

## Risk assessment
| Area | Assessment | Safeguards in the platform |
|---|---|---|
| Physical / psychological harm | None foreseeable. Participants shop for headphones or speakers in a fictional store for about 5–7 minutes | Neutral content; no sensitive topics; stop at any time |
| Deception | Mild and temporary: participants are not told in advance which assistant is rule-based and which is an AI | Both assistants are labelled "Automated", and neither is presented as a human. Full debrief at the end. Withdrawal is offered after the debrief |
| Personal data | Minimal: age bracket, optional gender, chatbot and AI-use frequency, responses, chat messages | No names, emails, phone numbers or addresses are collected. Raw IP addresses are not stored. Messages are redacted before reaching the AI and before storage. No fingerprinting, keystrokes or screen recording |
| Third-party processing | Chat messages in the AI condition are processed by Groq (USA), which may log them for up to 30 days and does not train on them | Disclosed in consent; participants are asked not to type personal information; redaction; zero data retention to be enabled in the Groq console |
| Vulnerable groups | Adults (18+) only, by self-declared eligibility | An eligibility screen ends participation without collecting further data |
| Money / coercion | No payment and no real purchases | Voluntary; no penalty for stopping |
| Withdrawal | During the study, and afterwards with the withdrawal code until the dataset is frozen | Withdrawal deletes the participant's records |
| Data security | Supabase Postgres (Mumbai), row-level security, a restricted app role, password-protected researcher dashboard, audit log | Datasets and transcripts are never committed to GitHub; exports only by the researchers |

**Conclusion of the researchers:** minimal risk, with no foreseeable harm beyond everyday online browsing. We accept responsibility for running the study as described here and will stop recruitment if any participant raises a concern we cannot resolve.

## Consequences to accept knowingly
1. **Publication.** Many journals (including Elsevier titles such as IJRM) ask for ethics approval or a formal exemption for studies with human participants. A self-assessment may lead to desk rejection, or to a request for retrospective review, which is often impossible. Check the target journal's policy **before** collecting data. A paid independent review board would cost money and is outside this project's ₹0 budget unless you decide otherwise.
2. **Preregistration still matters.** It is the main credibility signal you can add yourselves (free on OSF). The main study cannot open without a preregistration link; the pilot can.
3. **Law.** India's Digital Personal Data Protection Act, 2023 may apply even to anonymous-by-design research. These safeguards reduce what is collected; they are not a legal compliance opinion.

## Sign-off
Each researcher records agreement by approving the experiment configuration in the dashboard (both approvals are required to open the study). The researcher who records the ethics status attests to this document in the dashboard.
