/** Single source for researcher/contact details shown to participants. Edit before launch. */
export const STUDY_INFO = {
  researchers: [
    { name: "Shashwat Kashyap", role: "Independent researcher" },
    { name: "Viddushi Choudhary", role: "Independent researcher" },
  ],
  contactEmail: "kashyapshashwat77@gmail.com",
  institution: "This is independent research. It is not run by or through a university or company",
  ethicsLine: "This study has not yet received an ethics decision. It will open to participants only after an ethics decision is recorded.",
  selfAssessedLine: "Independent study: it has not been reviewed by an ethics committee. The researchers assessed it as minimal risk (anonymous, no sensitive questions, withdraw any time).",
  durationMinutes: "5–7",
} as const;
