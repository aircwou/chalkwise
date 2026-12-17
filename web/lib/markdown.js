// Chalkwise's simple formatting (headings, bullets, numbers, checklists, notes,
// bold, italic) -> safe HTML and plain text. Mirrors api/core/documents.py.
// All text is escaped before any tag is added, so pasted content can never
// inject HTML.

const HEADING = /^(#{1,4})\s+(.*)$/;
const CHECK = /^\s*[-*]\s+\[( |x|X)\]\s+(.*)$/;
const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBER = /^\s*(\d+)[.)]\s+(.*)$/;
const QUOTE = /^\s*>\s?(.*)$/;

export function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function parseBlocks(text) {
  const blocks = [];
  let paragraph = [];
  const flush = () => {
    if (paragraph.length) {
      blocks.push({ type: "paragraph", text: paragraph.join(" ") });
      paragraph = [];
    }
  };
  const addItem = (type, value) => {
    flush();
    const last = blocks[blocks.length - 1];
    if (last && last.type === type) last.items.push(value);
    else blocks.push({ type, items: [value] });
  };

  for (const raw of String(text ?? "")
    .replace(/\r\n/g, "\n")
    .split("\n")) {
    const line = raw.replace(/\s+$/, "");
    if (!line.trim()) {
      flush();
      continue;
    }
    let m;
    if ((m = line.trim().match(HEADING))) {
      flush();
      blocks.push({ type: "heading", level: m[1].length, text: m[2].trim() });
    } else if ((m = line.match(CHECK))) addItem("checks", m[2].trim());
    else if ((m = line.match(BULLET))) addItem("bullets", m[1].trim());
    else if ((m = line.match(NUMBER))) addItem("numbers", m[2].trim());
    else if ((m = line.match(QUOTE))) addItem("quote", m[1].trim());
    else paragraph.push(line.trim());
  }
  flush();
  return blocks;
}

export function inlineHtml(text) {
  return escapeHtml(text)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*\s][^*]*)\*/g, "<em>$1</em>");
}

export function inlinePlain(text) {
  return String(text ?? "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*\s][^*]*)\*/g, "$1");
}

// `lms` = inline styles so formatting survives pasting into Canvas,
// Blackboard, Moodle, Word or Google Docs.
export function contentToHtml(text, { lms = false } = {}) {
  const quoteStyle = lms
    ? ' style="border-left:4px solid #1b2a4a;margin:8px 0;padding:4px 12px;color:#334155;font-style:italic"'
    : "";
  const checkStyle = lms ? ' style="list-style:none;padding-left:4px"' : "";
  return parseBlocks(text)
    .map((block) => {
      switch (block.type) {
        case "heading": {
          const tag = block.level <= 2 ? "h3" : "h4";
          return `<${tag}>${inlineHtml(block.text)}</${tag}>`;
        }
        case "paragraph":
          return `<p>${inlineHtml(block.text)}</p>`;
        case "bullets":
          return `<ul>${block.items.map((i) => `<li>${inlineHtml(i)}</li>`).join("")}</ul>`;
        case "numbers":
          return `<ol>${block.items.map((i) => `<li>${inlineHtml(i)}</li>`).join("")}</ol>`;
        case "checks":
          return `<ul class="cw-checks"${checkStyle}>${block.items
            .map((i) => `<li>☐ ${inlineHtml(i)}</li>`)
            .join("")}</ul>`;
        case "quote":
          return `<blockquote${quoteStyle}>${block.items.map((i) => inlineHtml(i)).join("<br>")}</blockquote>`;
        default:
          return "";
      }
    })
    .join("\n");
}

export function contentToPlain(text) {
  const out = [];
  for (const block of parseBlocks(text)) {
    switch (block.type) {
      case "heading":
        out.push(inlinePlain(block.text).toUpperCase());
        break;
      case "paragraph":
        out.push(inlinePlain(block.text));
        break;
      case "bullets":
        out.push(block.items.map((i) => `• ${inlinePlain(i)}`).join("\n"));
        break;
      case "numbers":
        out.push(
          block.items.map((i, n) => `${n + 1}. ${inlinePlain(i)}`).join("\n"),
        );
        break;
      case "checks":
        out.push(block.items.map((i) => `☐ ${inlinePlain(i)}`).join("\n"));
        break;
      case "quote":
        out.push(block.items.map((i) => `| ${inlinePlain(i)}`).join("\n"));
        break;
      default:
        break;
    }
  }
  return out.join("\n\n");
}

const LEVELS = [
  ["excellent", "Excellent"],
  ["good", "Good"],
  ["needs_work", "Needs Work"],
];

export function rubricHeaders(rubric) {
  return [
    "Criteria",
    ...(rubric.levels || LEVELS.map(([, label]) => label)),
    rubric?.points_label || "Points",
  ];
}

export function rubricToHtml(rubric) {
  const cell =
    "border:1px solid #94a3b8;padding:8px;vertical-align:top;text-align:left";
  const head = `${cell};background:#1b2a4a;color:#ffffff;font-weight:bold`;
  const headers = rubricHeaders(rubric)
    .map((h) => `<th scope="col" style="${head}">${escapeHtml(h)}</th>`)
    .join("");
  const rows = (rubric?.criteria || [])
    .map(
      (row) =>
        `<tr><th scope="row" style="${cell};background:#eef1f6;font-weight:bold">${inlineHtml(row.name)}</th>${LEVELS.map(
          ([key]) => `<td style="${cell}">${inlineHtml(row[key])}</td>`,
        ).join(
          "",
        )}<td style="${cell};white-space:nowrap">${inlineHtml(row.points)}</td></tr>`,
    )
    .join("");
  const total = rubric?.total
    ? `<p><strong>Total:</strong> ${inlineHtml(rubric.total)}</p>`
    : "";
  return `<table style="border-collapse:collapse;width:100%;font-size:14px"><thead><tr>${headers}</tr></thead><tbody>${rows}</tbody></table>${total}`;
}

export function rubricToPlain(rubric) {
  const lines = [];
  for (const row of rubric?.criteria || []) {
    lines.push(
      `${inlinePlain(row.name)} (${rubric.points_label || "Points"}: ${inlinePlain(row.points)})`,
    );
    for (const [i, [key, label]] of LEVELS.entries())
      lines.push(`  ${rubric.levels?.[i] || label}: ${inlinePlain(row[key])}`);
    lines.push("");
  }
  if (rubric?.total) lines.push(`Total: ${rubric.total}`);
  return lines.join("\n").trim();
}

export function sectionToHtml(section, { lms = false, withTitle = true } = {}) {
  const title = withTitle ? `<h2>${escapeHtml(section.title)}</h2>\n` : "";
  const body =
    section.kind === "rubric"
      ? rubricToHtml(section.rubric)
      : contentToHtml(section.content, { lms });
  return title + body;
}

export function sectionToPlain(section, { withTitle = true } = {}) {
  const title = withTitle ? `${section.title.toUpperCase()}\n\n` : "";
  const body =
    section.kind === "rubric"
      ? rubricToPlain(section.rubric)
      : contentToPlain(section.content);
  return title + body;
}

export function materialToHtml(material, opts = {}) {
  const head = `<h1>${escapeHtml(material.title)}</h1>${
    material.course_name
      ? `<p><em>${escapeHtml(material.course_name)}</em></p>`
      : ""
  }`;
  return (
    head +
    (material.sections || []).map((s) => sectionToHtml(s, opts)).join("\n")
  );
}

export function materialToPlain(material) {
  const head = `${material.title}${material.course_name ? `\n${material.course_name}` : ""}`;
  return [
    head,
    ...(material.sections || []).map((s) => sectionToPlain(s)),
  ].join("\n\n\n");
}
