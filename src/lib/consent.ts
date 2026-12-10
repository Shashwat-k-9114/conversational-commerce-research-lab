/**
 * Participant information sheet and consent statements, version consent-v1-draft.
 * Must be reviewed and approved by both researchers (configuration approval) before any recruitment.
 * Any wording change requires a new CONSENT_VERSION (lib/server/participant.ts).
 */
import { STUDY_INFO } from "./study-info";

export const CONSENT_VERSION = "consent-v4";

export const INFO_SECTIONS: { title: string; body: string[] }[] = [
  { title: "What is this study about?", body: [
    "We are studying how people use automated shopping assistants when choosing products online. We are not testing you; there are no right or wrong choices.",
    "To keep the study fair, we will not tell you in advance how each assistant works. We explain this fully at the end.",
  ] },
  { title: "What will I do?", body: [
    "Answer three quick background questions (your age range and how often you use chatbots and AI tools).",
    "Complete two short shopping tasks in a fictional store. In each one you can browse, compare and chat with an automated assistant, and then choose a product or choose none. You can send the assistant up to 6 messages per task.",
    "After each task, answer 3–5 short questions, then 2 final questions at the end. The whole study takes about 5–7 minutes.",
  ] },
  { title: "The shopping assistants", body: [
    "Both assistants are computer programs, not people. At least one of them uses artificial intelligence (a large language model) to write its replies.",
    "What you type to the assistant that uses AI is sent to an external AI service to generate a reply: GroqCloud (Groq, Inc., USA), which runs the open-source model gpt-oss-120b. Groq states that it does not use these messages to train AI models; it may keep them for up to 30 days to fix technical problems or investigate misuse, and then deletes them. Even so, please do not type your name, contact details, address or any other personal or sensitive information. We also automatically remove things that look like email addresses, phone numbers and similar details before any message is sent or stored.",
    "Assistants can make mistakes. Nothing they say is real product advice.",
  ] },
  { title: "What information is recorded?", body: [
    "Your answers to the questions; your shopping actions in the study (for example which products you open, compare and choose); and statistics about your chats (such as number and length of messages and response times).",
    "Technical details in broad categories only: device type, operating system and browser family, screen-size range, browser language and time-zone offset.",
    "We do NOT record your name, email, phone number, exact location, IP address in the research data, keystrokes, mouse movements or screen recordings.",
    "Chat text is not kept by default. You can optionally allow us to keep a privacy-filtered copy of your chat messages for analysis; you can take part fully without allowing this.",
  ] },
  { title: "How is it stored and for how long?", body: [
    "Data are stored in a password-protected database (Supabase, hosted in Mumbai, India) and the website is hosted by Vercel. Only the two researchers can access the research dashboard.",
    "Your data are linked only to a random code, not to your identity. Data will be kept for up to 5 years after the research is published. A de-identified dataset (without any chat text) may be shared in a public research repository to allow others to check the results.",
  ] },
  { title: "Taking part is voluntary", body: [
    "You can stop at any time by closing the page, or use “Withdraw” to delete your answers immediately.",
    "After you finish, you can still withdraw using the private code we give you, until the dataset is frozen for analysis. After that point we cannot remove your data from analyses already carried out.",
    "There is no payment and no direct benefit to you. The risks are minimal: some people may find questionnaires slightly tiring.",
  ] },
  { title: "Who is running the study?", body: [
    `${STUDY_INFO.researchers.map((r) => r.name).join(" and ")}. ${STUDY_INFO.institution}.`,
    "Because there is no university involved, this study has not been reviewed by an ethics committee. We have assessed it ourselves as minimal risk: it is anonymous, asks nothing sensitive, uses a fictional shop with no real purchases, and you can stop or withdraw at any time.",
    `Contact: ${STUDY_INFO.contactEmail}.`,
  ] },
];

export const CONSENT_STATEMENTS: { key: string; text: string }[] = [
  { key: "readInformation", text: "I have read the information above and had the chance to contact the researchers with questions." },
  { key: "adult", text: "I am 18 years of age or older." },
  { key: "voluntary", text: "I understand that taking part is voluntary and that I can withdraw at any time without giving a reason." },
  { key: "aiProcessing", text: "I understand that messages I type to the AI assistant are processed by an external AI service in the USA, which may keep them." },
  { key: "noPersonalInfoInChat", text: "I will not type personal or sensitive information into the chat." },
  { key: "dataUse", text: "I agree that my de-identified responses can be used for research and publication, as described above." },
];

export const OPTIONAL_RETENTION_TEXT =
  "Optional: I allow the researchers to keep a privacy-filtered copy of my chat messages for analysis. (You can take part fully without ticking this.)";

export const DEBRIEF = [
  "Thank you. Here is what the study was about.",
  "One of your two assistants used fixed rules and pre-written answers (a conventional chatbot). The other used a large language model that wrote each reply as you chatted. Which one you met first, and with which product category, was decided at random.",
  "We are comparing how much people trust each kind of assistant and how it relates to the choices they make. We did not tell you this at the start so that knowing which assistant was which would not change how you used them.",
  "The products, brands and prices were all fictional, and nothing was purchased. Assistants can make mistakes, so please do not rely on anything they said for real shopping.",
  "If you would prefer that your answers are not used now that you know the purpose, you can withdraw below or later with your code.",
];
