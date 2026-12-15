// The four Chalkwise tools: what the professor sees, the form fields, the
// friendly waiting messages, and the "BUS 101" sample course.

import { DRAFT_PRIVACY_NOTICE } from "./privacy.js";

export const SAMPLE_COURSE = "BUS 101: Intro to Strategy";

const SAMPLE_ASSIGNMENT = `BUS 101: Intro to Strategy — Individual Essay (20% of final grade)

Write a 1,500-word essay analysing the competitive position of a well-known coffee chain using Porter's Five Forces. Describe each of the five forces, decide whether each is weak, moderate or strong, and conclude with an overall judgement about how attractive the specialty coffee industry is.

Use at least five sources, including two academic sources. Use APA referencing.

Submit a Word document on the course page by 11:59 pm on the Friday of Week 6.`;

const SAMPLE_RUBRIC_GOAL = `Students write a 1,500-word essay applying Porter's Five Forces to the specialty coffee industry, using a real coffee chain as the example. They must judge the strength of each force with evidence, reach an overall conclusion about industry attractiveness, and support claims with at least five credible, correctly referenced sources.`;

const SAMPLE_DRAFT = `The coffee industry is very competitive. The threat of new entrants is high because anyone can open a café. Supplier power is low because there are many coffee farmers in many countries. Buyer power is high because customers can easily switch to another café or make coffee at home.

The threat of substitutes is strong, for example energy drinks and tea. Rivalry is intense because there are big chains and many independent cafés. Overall the industry is not very attractive, but big chains still make good profits because of their brands and their locations.`;

const SAMPLE_TOPIC = `Today's topic: Porter's Five Forces and industry attractiveness.

Reading: Porter, M. E. (2008) "The Five Competitive Forces That Shape Strategy", Harvard Business Review.

Key ideas for today: the five forces (threat of new entrants, supplier power, buyer power, threat of substitutes, rivalry); why industry structure, not just growth, drives average profitability; common mistakes such as treating the framework as a checklist or confusing an industry with a single firm. Mini-case: the specialty coffee industry — global chains, independent cafés, pod machines at home and ready-to-drink cold brew in supermarkets.`;

export const TOOLS = [
  {
    id: "assignment",
    icon: "shield",
    name: "Make My Assignment AI-Proof",
    shortName: "Assignment Protector & Redesigner",
    description: "Paste an assignment. Get a redesigned version, a student checklist and 3 quick questions to check real understanding.",
    button: "Redesign my assignment",
    loading: [
      "Reading your assignment…",
      "Keeping your learning goals the same…",
      "Redesigning the brief for students…",
      "Writing the student checklist…",
      "Drafting your 3 follow-up questions…",
      "Tidying everything up…",
    ],
    fields: [
      {
        name: "course",
        type: "course",
        label: "Course subject and level",
        placeholder: "For example: Intro to Marketing – Undergraduate",
        required: true,
      },
      {
        name: "assignment_text",
        type: "longtext",
        label: "Your current assignment",
        help: "Paste the assignment instructions, or upload a Word or PDF file.",
        placeholder: "Paste your assignment here…",
        required: true,
        upload: true,
        rows: 10,
      },
      {
        name: "goal",
        type: "choice",
        label: "What would you like to do?",
        required: true,
        defaultValue: "verify",
        options: [
          { value: "verify", label: "Keep AI out & check understanding in class", hint: "Adds in-class checkpoints and a short oral “mini-viva”." },
          { value: "process", label: "Allow AI, but grade the student's thinking", hint: "Students show their process, spot errors and critique an AI answer." },
          { value: "real_world", label: "Make it real-world & hands-on", hint: "Turns an essay into a practical scenario with a short reflection." },
        ],
      },
    ],
    sample: { course: "BUS 101: Intro to Strategy – Undergraduate (first year)", assignment_text: SAMPLE_ASSIGNMENT, goal: "verify" },
  },
  {
    id: "rubric",
    icon: "table",
    name: "Grade Faster with Fairness",
    shortName: "Instant Rubric & Feedback Helper",
    description: "Describe the assignment. Get a clear rubric table and ready-to-paste feedback comments.",
    button: "Create my rubric",
    loading: [
      "Reading your assignment…",
      "Choosing fair criteria…",
      "Drafting your rubric…",
      "Describing each level clearly…",
      "Writing your feedback comments…",
      "Tidying everything up…",
    ],
    fields: [
      { name: "course", type: "course", label: "Course (optional)", placeholder: "For example: BUS 101", required: false },
      {
        name: "assignment_text",
        type: "longtext",
        label: "Assignment description or learning goal",
        help: "A few sentences is enough. You can also upload the assignment.",
        placeholder: "What should students show in this assignment?",
        required: true,
        upload: true,
        rows: 6,
      },
      {
        name: "scale",
        type: "choice",
        label: "Grading scale",
        required: true,
        defaultValue: "100",
        options: [
          { value: "100", label: "100 points" },
          { value: "af", label: "Letter grades (A–F)" },
          { value: "passfail", label: "Pass / Fail" },
        ],
      },
      {
        name: "student_draft",
        type: "longtext",
        label: "Optional: a student draft",
        help: `${DRAFT_PRIVACY_NOTICE} You'll get suggested comments — you always make the final grading decision. Raw draft text is excluded from saved inputs and browser form storage. Generated feedback may quote the draft and is saved with your material.`,
        placeholder: "Paste a student draft here (optional)…",
        required: false,
        upload: true,
        rows: 6,
      },
    ],
    sample: { course: SAMPLE_COURSE, assignment_text: SAMPLE_RUBRIC_GOAL, scale: "100", student_draft: SAMPLE_DRAFT },
  },
  {
    id: "policy",
    icon: "scroll",
    name: "Clear Rules for My Class",
    shortName: "1-Click Syllabus AI Policy",
    description: "Pick a few options. Get a syllabus policy, a student disclosure box and a 60-second Day-1 script.",
    button: "Write my class AI policy",
    loading: [
      "Reading your choices…",
      "Writing your syllabus statement…",
      "Making the student disclosure box…",
      "Drafting your 60-second script…",
      "Tidying everything up…",
    ],
    fields: [
      { name: "course", type: "course", label: "Course name", placeholder: "For example: BUS 101: Intro to Strategy", required: true },
      {
        name: "level",
        type: "choice",
        label: "How may students use AI in your class?",
        required: true,
        defaultValue: "3",
        options: [
          { value: "1", label: "Not allowed", hint: "No AI tools for any graded work." },
          { value: "2", label: "Brainstorming and grammar only", hint: "Ideas at the start and a spelling check at the end." },
          { value: "3", label: "Allowed as a helper — students must say how", hint: "Students disclose every use and check the results." },
          { value: "4", label: "Required in some assignments", hint: "AI is part of the work, and students are graded on how well they question it." },
        ],
      },
      {
        name: "tone",
        type: "choice",
        label: "Tone",
        required: true,
        defaultValue: "supportive",
        options: [
          { value: "supportive", label: "Supportive & educational" },
          { value: "formal", label: "Strict & formal" },
        ],
      },
    ],
    sample: { course: SAMPLE_COURSE, level: "3", tone: "supportive" },
  },
  {
    id: "prep",
    icon: "lightbulb",
    name: "Save 2 Hours of Prep",
    shortName: "Class Prep & Engagement Booster",
    description: "Paste today's topic or reading. Get a 10-minute opener, likely student answers and a tricky-moment rehearsal.",
    button: "Prepare my class",
    loading: [
      "Reading today's topic…",
      "Designing a 10-minute opener…",
      "Guessing what students will walk in saying…",
      "Writing your follow-up questions…",
      "Rehearsing a tricky moment…",
      "Tidying everything up…",
    ],
    fields: [
      { name: "course", type: "course", label: "Course (optional)", placeholder: "For example: BUS 101", required: false },
      {
        name: "topic_text",
        type: "longtext",
        label: "Today's topic, reading or case summary",
        help: "Paste a few lines or a full summary, or upload a file.",
        placeholder: "What are you teaching today?",
        required: true,
        upload: true,
        rows: 8,
      },
      {
        name: "class_length",
        type: "choice",
        label: "Class length",
        required: true,
        defaultValue: "75",
        options: [
          { value: "50", label: "50 minutes" },
          { value: "75", label: "75 minutes" },
          { value: "90", label: "90 minutes or more" },
        ],
      },
    ],
    sample: { course: SAMPLE_COURSE, topic_text: SAMPLE_TOPIC, class_length: "75" },
  },
];

export function getTool(id) {
  return TOOLS.find((tool) => tool.id === id) || null;
}

export function emptyInputs(tool) {
  const values = {};
  for (const field of tool.fields) values[field.name] = field.defaultValue ?? "";
  return values;
}

export function toolLabel(id) {
  return getTool(id)?.shortName || "Material";
}
