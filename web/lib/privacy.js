export const DRAFT_PRIVACY_NOTICE =
  "Submitted student draft text, including text from uploads, is sent to the configured AI provider and may be retained by that provider. Automatic fallback may send it to another configured provider (Google Gemini or Groq). Remove identifying or confidential information before continuing. Generated feedback may quote the draft.";

export function hasStudentDraft(inputs) {
  return (
    typeof inputs.student_draft === "string" &&
    Boolean(inputs.student_draft.replaceAll("\0", "").trim())
  );
}

// Keep generated sections and other form fields; raw drafts stay in form memory.
export function inputsForStorage(inputs) {
  const { student_draft, draft_privacy_acknowledged, ...saved } = inputs;
  return saved;
}
