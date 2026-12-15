"use client";

import Link from "next/link";
import { Suspense, useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import CourseField from "@/components/CourseField";
import FileUpload from "@/components/FileUpload";
import Icon from "@/components/Icons";
import LoadingPanel from "@/components/LoadingPanel";
import MaterialView from "@/components/MaterialView";
import Notice from "@/components/Notice";
import PrivacyBanner from "@/components/PrivacyBanner";
import SaveDialog from "@/components/SaveDialog";
import Stepper from "@/components/Stepper";
import { api } from "@/lib/api";
import { hasStudentDraft, inputsForStorage } from "@/lib/privacy";
import { KEYS, readStore, removeStore, writeStore } from "@/lib/storage";
import { emptyInputs, getTool, SAMPLE_COURSE } from "@/lib/tools";
import { upsertMaterial } from "@/lib/useMaterials";

function ChoiceField({ field, value, onChange }) {
  return (
    <fieldset>
      <legend className="field-label">{field.label}</legend>
      <div className={`mt-2 grid gap-3 ${field.options.length > 3 ? "md:grid-cols-2" : field.options.length === 3 ? "md:grid-cols-3" : "sm:grid-cols-2"}`}>
        {field.options.map((option) => {
          const checked = value === option.value;
          return (
            <label
              key={option.value}
              className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-4 ${
                checked ? "border-navy bg-navy-soft" : "border-line bg-white hover:border-navy/60"
              }`}
            >
              <input
                type="radio"
                name={field.name}
                value={option.value}
                checked={checked}
                onChange={() => onChange(option.value)}
                className="mt-1 h-5 w-5 shrink-0 accent-navy"
              />
              <span>
                <span className="block font-semibold text-navy">{option.label}</span>
                {option.hint ? <span className="mt-1 block text-[0.95rem] text-muted">{option.hint}</span> : null}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function LongTextField({ field, value, onChange, draftAcknowledged, onAcknowledge }) {
  const id = `field-${field.name}`;
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {field.label}
        {field.required ? <span className="sr-only"> (required)</span> : null}
      </label>
      {field.help ? (
        <p id={`${id}-help`} className="field-help">
          {field.help}
        </p>
      ) : null}
      <textarea
        id={id}
        className="input"
        rows={field.rows || 8}
        value={value}
        placeholder={field.placeholder}
        onChange={(e) => onChange(e.target.value)}
        aria-required={field.required ? "true" : undefined}
        aria-describedby={field.help ? `${id}-help` : undefined}
        maxLength={20000}
      />
      {field.upload ? <FileUpload onText={(text) => onChange(text)} /> : null}
      {field.name === "student_draft" && hasStudentDraft({ student_draft: value }) ? (
        <label className="mt-3 flex items-start gap-3">
          <input
            id="draft-privacy-acknowledgment"
            type="checkbox"
            checked={draftAcknowledged}
            onChange={(e) => onAcknowledge(e.target.checked)}
            aria-describedby={`${id}-help`}
            className="mt-1 h-5 w-5 shrink-0 accent-navy"
          />
          <span>I understand the provider disclosure above and want to send this draft for suggested feedback.</span>
        </label>
      ) : null}
    </div>
  );
}

function ToolWizard() {
  const params = useParams();
  const searchParams = useSearchParams();
  const tool = getTool(params?.toolId);
  const headingRef = useRef(null);
  const generatingRef = useRef(false);

  const [inputs, setInputs] = useState(() => (tool ? emptyInputs(tool) : {}));
  const [loadedTool, setLoadedTool] = useState(null);
  const [stage, setStage] = useState("form"); // form | loading | result
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState("");
  const [material, setMaterial] = useState(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [savedId, setSavedId] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [savingChanges, setSavingChanges] = useState(false);
  const [saveMessage, setSaveMessage] = useState(null);
  const [draftAcknowledged, setDraftAcknowledged] = useState(false);

  // Starting values: the sample course, or what the professor typed last time.
  useEffect(() => {
    if (!tool) return;
    setDraftAcknowledged(false);
    setLoadedTool(tool.id);
    if (searchParams.get("sample") === "1") {
      setInputs({ ...emptyInputs(tool), ...tool.sample });
      setNotice(`We've filled in the sample course “${SAMPLE_COURSE}”. Review the form and any student draft disclosure, then press the big button at the bottom.`);
      return;
    }
    const draft = readStore(KEYS.draft(tool.id), null);
    const lastCourse = readStore(KEYS.lastCourse, "");
    const start = { ...emptyInputs(tool), ...inputsForStorage(draft || {}) };
    if (!start.course && lastCourse) start.course = lastCourse;
    setInputs(start);
  }, [tool, searchParams]);

  useEffect(() => {
    // Restore before saving: initial/Strict Mode effects must not overwrite stored fields.
    if (tool && loadedTool === tool.id && stage === "form") writeStore(KEYS.draft(tool.id), inputsForStorage(inputs));
  }, [tool, loadedTool, inputs, stage]);

  useEffect(() => {
    if (stage !== "loading") headingRef.current?.focus();
  }, [stage]);

  if (!tool) {
    return (
      <div className="card p-8">
        <h1 className="text-3xl font-bold">We couldn't find that page</h1>
        <Link href="/" className="btn btn-primary mt-6">
          Go to the home page
        </Link>
      </div>
    );
  }

  const setField = (name, value) => {
    if (name === "student_draft") setDraftAcknowledged(false);
    setInputs((prev) => ({ ...prev, [name]: value }));
  };

  function missingField() {
    return tool.fields.find((f) => f.required && !String(inputs[f.name] || "").trim());
  }

  async function generate(event) {
    event?.preventDefault();
    if (generatingRef.current) return;
    const missing = missingField();
    if (missing) {
      setError({ message: `Please fill in “${missing.label}” first.` });
      document.getElementById(`field-${missing.name}`)?.focus();
      return;
    }
    if (hasStudentDraft(inputs) && !draftAcknowledged) {
      setError({ message: "Please read and acknowledge the student draft provider disclosure before continuing." });
      setStage("form");
      document.getElementById("draft-privacy-acknowledgment")?.focus();
      return;
    }
    generatingRef.current = true;
    setError(null);
    setNotice("");
    setStage("loading");
    window.scrollTo({ top: 0 });
    try {
      const data = await api("/api/generate", {
        method: "POST",
        json: { tool: tool.id, inputs, draft_privacy_acknowledged: draftAcknowledged },
        withOwnKeys: true,
        timeoutMs: 90000,
      });
      setMaterial({ tool: tool.id, title: data.title, course_name: data.course_name, sections: data.sections, inputs: inputsForStorage(inputs) });
      setSavedId(null);
      setDirty(false);
      setSaveMessage(null);
      if (inputs.course) writeStore(KEYS.lastCourse, inputs.course);
      setStage("result");
    } catch (err) {
      setError({ message: err.message, retry: err.code !== "daily_limit" && err.status !== 400 });
      setStage("form");
    } finally {
      generatingRef.current = false;
    }
  }

  async function saveNew({ title, course_name }) {
    const data = await api("/api/materials", {
      method: "POST",
      json: { title, course_name, tool: tool.id, inputs: material.inputs, sections: material.sections },
    });
    upsertMaterial(data.material);
    setMaterial((m) => ({ ...m, title, course_name }));
    setSavedId(data.material.id);
    setDirty(false);
    setSaveOpen(false);
    setSaveMessage({ tone: "success", text: "Saved to My Saved Materials." });
  }

  async function saveChanges() {
    setSavingChanges(true);
    try {
      const data = await api(`/api/materials/${savedId}`, { method: "PATCH", json: { sections: material.sections } });
      upsertMaterial(data.material);
      setDirty(false);
      setSaveMessage({ tone: "success", text: "Your changes are saved." });
    } catch (err) {
      setSaveMessage({ tone: "error", text: err.message });
    } finally {
      setSavingChanges(false);
    }
  }

  function startOver() {
    setDraftAcknowledged(false);
    removeStore(KEYS.draft(tool.id));
    setInputs({ ...emptyInputs(tool), course: inputs.course || "" });
    setMaterial(null);
    setStage("form");
  }

  if (stage === "loading") {
    return (
      <div>
        <div className="mb-6">
          <Stepper current={3} />
        </div>
        <h1 className="sr-only">Creating your material</h1>
        <LoadingPanel messages={tool.loading} />
      </div>
    );
  }

  if (stage === "result" && material) {
    const saveButton = savedId ? (
      dirty ? (
        <button type="button" className="btn btn-primary" onClick={saveChanges} disabled={savingChanges}>
          <Icon name="save" className="h-5 w-5" />
          {savingChanges ? "Saving…" : "Save my changes"}
        </button>
      ) : (
        <Link href={`/saved?open=${savedId}`} className="btn btn-quiet">
          <Icon name="check" className="h-5 w-5" />
          Saved — view in My Saved Materials
        </Link>
      )
    ) : (
      <button type="button" className="btn btn-secondary" onClick={() => setSaveOpen(true)}>
        <Icon name="save" className="h-5 w-5" />
        Save to My Materials
      </button>
    );

    return (
      <div>
        <div className="no-print mb-6">
          <Stepper current={3} />
        </div>
        <div className="no-print mb-6">
          <p className="text-sm font-semibold uppercase tracking-wide text-gold">{tool.shortName}</p>
          <h1 ref={headingRef} tabIndex={-1} className="text-3xl font-bold sm:text-4xl">
            {material.title}
          </h1>
          <p className="mt-2 text-muted">
            {material.course_name} · Please read it through before sharing — you know your students best.
          </p>
        </div>
        {saveMessage ? (
          <Notice tone={saveMessage.tone} className="no-print mb-5">
            {saveMessage.text}
          </Notice>
        ) : null}
        <MaterialView
          material={material}
          onSectionsChange={(sections) => {
            setMaterial((m) => ({ ...m, sections }));
            setDirty(true);
          }}
          actions={saveButton}
        />
        <div className="no-print mt-8 flex flex-wrap gap-3">
          <button type="button" className="btn btn-quiet" onClick={() => setStage("form")}>
            <Icon name="back" className="h-5 w-5" />
            Change my answers
          </button>
          <button type="button" className="btn btn-quiet" onClick={generate}>
            Make a fresh version
          </button>
          <button type="button" className="btn btn-quiet" onClick={startOver}>
            Start a new one
          </button>
          <Link href="/" className="btn btn-quiet">
            <Icon name="home" className="h-5 w-5" />
            Home
          </Link>
        </div>
        <SaveDialog
          open={saveOpen}
          initialTitle={material.title}
          initialCourse={material.course_name === "My course" ? "" : material.course_name}
          onCancel={() => setSaveOpen(false)}
          onSave={saveNew}
        />
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <Stepper current={2} />
      </div>
      <Link href="/" className="inline-flex min-h-12 items-center gap-1 font-semibold text-navy underline-offset-4 hover:underline">
        <Icon name="back" className="h-5 w-5" /> All tasks
      </Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-gold">{tool.shortName}</p>
          <h1 ref={headingRef} tabIndex={-1} className="text-3xl font-bold sm:text-4xl">
            {tool.name}
          </h1>
          <p className="mt-2 max-w-2xl text-lg text-muted">{tool.description}</p>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            setDraftAcknowledged(false);
            setInputs({ ...emptyInputs(tool), ...tool.sample });
            setNotice(`Filled in with the sample course “${SAMPLE_COURSE}”.`);
            setError(null);
          }}
        >
          <Icon name="sparkle" className="h-5 w-5" />
          Fill in the BUS 101 example
        </button>
      </div>

      <form onSubmit={generate} className="card mt-6 space-y-7 p-5 sm:p-8" noValidate>
        <PrivacyBanner />
        {notice ? <Notice tone="info">{notice}</Notice> : null}

        {tool.fields.map((field) => {
          if (field.type === "course")
            return (
              <CourseField
                key={field.name}
                id={`field-${field.name}`}
                label={field.label}
                value={inputs[field.name] || ""}
                onChange={(v) => setField(field.name, v)}
                placeholder={field.placeholder}
                required={field.required}
              />
            );
          if (field.type === "longtext")
            return <LongTextField key={field.name} field={field} value={inputs[field.name] || ""} onChange={(v) => setField(field.name, v)} draftAcknowledged={draftAcknowledged} onAcknowledge={setDraftAcknowledged} />;
          if (field.type === "choice")
            return <ChoiceField key={field.name} field={field} value={inputs[field.name]} onChange={(v) => setField(field.name, v)} />;
          return null;
        })}

        {error ? (
          <Notice
            tone="error"
            action={
              error.retry ? (
                <button type="submit" className="btn btn-primary">
                  Try again
                </button>
              ) : null
            }
          >
            {error.message}
          </Notice>
        ) : null}

        <div className="flex flex-col gap-3 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
          <button type="submit" className="btn btn-primary btn-big w-full sm:w-auto">
            {tool.button}
          </button>
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => {
              setDraftAcknowledged(false);
              removeStore(KEYS.draft(tool.id));
              setInputs(emptyInputs(tool));
              setNotice("");
              setError(null);
            }}
          >
            Clear the form
          </button>
        </div>
      </form>
    </div>
  );
}

export default function ToolPage() {
  return (
    <Suspense fallback={<p className="py-20 text-center text-muted">Opening…</p>}>
      <ToolWizard />
    </Suspense>
  );
}
