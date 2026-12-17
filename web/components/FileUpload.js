"use client";

import { useId, useRef, useState } from "react";
import { api } from "@/lib/api";
import Icon from "./Icons";

const MAX_MB = 4;

export default function FileUpload({
  onText,
  label = "Upload a Word or PDF file",
}) {
  const inputRef = useRef(null);
  const statusId = useId();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ tone: "", text: "" });

  async function handleFile(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > MAX_MB * 1024 * 1024) {
      setMessage({
        tone: "error",
        text: `That file is larger than ${MAX_MB} MB. Please copy and paste the text instead.`,
      });
      return;
    }
    setBusy(true);
    setMessage({ tone: "", text: `Reading “${file.name}”…` });
    try {
      const form = new FormData();
      form.append("file", file);
      const data = await api("/api/extract-text", {
        method: "POST",
        formData: form,
        timeoutMs: 45000,
      });
      onText(data.text);
      setMessage({
        tone: "ok",
        text:
          (data.warnings || []).join(" ") +
          " " +
          (data.truncated
            ? `Added the text from “${file.name}”. It was long, so we kept the first part.`
            : `Added the text from “${file.name}”. You can edit it below.`),
      });
    } catch (error) {
      setMessage({ tone: "error", text: error.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2">
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={handleFile}
      />
      <button
        type="button"
        className="btn btn-quiet"
        onClick={() => inputRef.current?.click()}
        disabled={busy}
        aria-describedby={statusId}
      >
        <Icon name="upload" className="h-5 w-5" />
        {busy ? "Reading your file…" : label}
      </button>
      <p
        id={statusId}
        role="status"
        className={`mt-2 text-sm ${message.tone === "error" ? "font-semibold text-bad" : message.tone === "ok" ? "text-ok" : "text-muted"}`}
      >
        {message.text}
      </p>
    </div>
  );
}
