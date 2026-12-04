"use client";

import { useEffect, useId, useRef, useState } from "react";
import { contentToHtml, materialToHtml, materialToPlain, sectionToHtml, sectionToPlain } from "@/lib/markdown";
import { copyRich } from "@/lib/clipboard";
import { downloadWord } from "@/lib/api";
import { RubricEditor, RubricView } from "./RubricTable";
import Icon from "./Icons";
import Notice from "./Notice";

/**
 * Shows a material as tabs (one per section) with Copy, Edit, Download Word and
 * Print / Save as PDF. Used for fresh results and for saved materials.
 */
export default function MaterialView({ material, onSectionsChange, actions }) {
  const baseId = useId();
  const tabRefs = useRef([]);
  const [active, setActive] = useState(0);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(null);
  const [toast, setToast] = useState(null);
  const [downloading, setDownloading] = useState(false);

  const sections = material.sections || [];
  const section = sections[Math.min(active, sections.length - 1)];

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  function selectTab(index) {
    if (editing) return;
    setActive(index);
    tabRefs.current[index]?.focus();
  }

  function onTabKey(event, index) {
    const last = sections.length - 1;
    const map = { ArrowRight: index === last ? 0 : index + 1, ArrowLeft: index === 0 ? last : index - 1, Home: 0, End: last };
    if (event.key in map) {
      event.preventDefault();
      selectTab(map[event.key]);
    }
  }

  async function copySection() {
    const ok = await copyRich(sectionToHtml(section, { lms: true }), sectionToPlain(section));
    setToast(ok ? { tone: "success", text: `Copied “${section.title}”. Paste it into Canvas, Blackboard, Moodle or Word.` } : { tone: "error", text: "Your browser blocked copying. Please select the text and copy it by hand." });
  }

  async function copyAll() {
    const ok = await copyRich(materialToHtml(material, { lms: true }), materialToPlain(material));
    setToast(ok ? { tone: "success", text: "Copied everything. Paste it wherever you need it." } : { tone: "error", text: "Your browser blocked copying. Please try Download Word instead." });
  }

  async function download() {
    setDownloading(true);
    try {
      const name = await downloadWord(material);
      setToast({ tone: "success", text: `Downloaded “${name}”. Look in your Downloads folder.` });
    } catch (error) {
      setToast({ tone: "error", text: error.message });
    } finally {
      setDownloading(false);
    }
  }

  function startEdit() {
    setDraft(section.kind === "rubric" ? structuredClone(section.rubric) : section.content);
    setEditing(true);
  }

  function finishEdit(save) {
    if (save && onSectionsChange) {
      const next = sections.map((s, i) =>
        i === active ? (s.kind === "rubric" ? { ...s, rubric: draft } : { ...s, content: draft }) : s
      );
      onSectionsChange(next);
      setToast({ tone: "success", text: "Your changes are in. Remember to save if you want to keep them." });
    }
    setEditing(false);
    setDraft(null);
  }

  if (!section) return null;
  const tabId = (i) => `${baseId}-tab-${i}`;
  const panelId = `${baseId}-panel`;

  return (
    <>
      <div className="no-print">
        {/* Whole-material actions */}
        <div className="mb-5 flex flex-wrap gap-3">
          <button type="button" className="btn btn-primary" onClick={download} disabled={downloading || editing}>
            <Icon name="download" className="h-5 w-5" />
            {downloading ? "Preparing Word file…" : "Download Word"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => window.print()} disabled={editing}>
            <Icon name="print" className="h-5 w-5" />
            Print or save as PDF
          </button>
          <button type="button" className="btn btn-secondary" onClick={copyAll} disabled={editing}>
            <Icon name="copy" className="h-5 w-5" />
            Copy everything
          </button>
          {actions}
        </div>

        {toast ? (
          <Notice tone={toast.tone} className="mb-5">
            {toast.text}
          </Notice>
        ) : null}

        {/* Tabs */}
        <div role="tablist" aria-label="Parts of your material" className="flex flex-wrap gap-2 border-b-2 border-line">
          {sections.map((s, i) => (
            <button
              key={s.id || i}
              ref={(el) => (tabRefs.current[i] = el)}
              role="tab"
              id={tabId(i)}
              type="button"
              aria-selected={i === active}
              aria-controls={panelId}
              tabIndex={i === active ? 0 : -1}
              disabled={editing && i !== active}
              onClick={() => selectTab(i)}
              onKeyDown={(e) => onTabKey(e, i)}
              className={`-mb-0.5 min-h-12 rounded-t-xl border-2 px-4 py-2 text-left font-semibold ${
                i === active ? "border-line border-b-white bg-white text-navy" : "border-transparent text-muted hover:text-navy"
              }`}
            >
              {s.title}
            </button>
          ))}
        </div>

        <div role="tabpanel" id={panelId} aria-labelledby={tabId(active)} tabIndex={0} className="card rounded-t-none border-t-0 p-5 sm:p-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-bold">{section.title}</h2>
            {!editing ? (
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-secondary" onClick={copySection}>
                  <Icon name="copy" className="h-5 w-5" />
                  Copy this part
                </button>
                {onSectionsChange ? (
                  <button type="button" className="btn btn-quiet" onClick={startEdit}>
                    <Icon name="edit" className="h-5 w-5" />
                    Edit
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          {editing ? (
            <div>
              {section.kind === "rubric" ? (
                <RubricEditor rubric={draft} onChange={setDraft} />
              ) : (
                <div>
                  <label htmlFor={`${baseId}-editor`} className="field-label">
                    Edit the text
                  </label>
                  <p className="field-help">
                    Tip: start a line with “- ” for a bullet point, “1. ” for a numbered step, or “## ” for a heading. Put
                    words between ** and ** to make them bold.
                  </p>
                  <textarea
                    id={`${baseId}-editor`}
                    className="input font-mono text-[0.95rem]"
                    rows={18}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                  />
                </div>
              )}
              <div className="mt-5 flex flex-wrap gap-3">
                <button type="button" className="btn btn-primary" onClick={() => finishEdit(true)}>
                  Done editing
                </button>
                <button type="button" className="btn btn-quiet" onClick={() => finishEdit(false)}>
                  Cancel
                </button>
              </div>
            </div>
          ) : section.kind === "rubric" ? (
            <RubricView rubric={section.rubric} />
          ) : (
            <div className="cw-doc max-w-3xl" dangerouslySetInnerHTML={{ __html: contentToHtml(section.content) }} />
          )}
        </div>
      </div>

      {/* What gets printed (all parts, one after another) */}
      <div className="print-only cw-doc" dangerouslySetInnerHTML={{ __html: materialToHtml(material) }} />
    </>
  );
}
