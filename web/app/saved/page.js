"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import CourseField from "@/components/CourseField";
import Icon from "@/components/Icons";
import MaterialView from "@/components/MaterialView";
import Notice from "@/components/Notice";
import { api } from "@/lib/api";
import { toolLabel } from "@/lib/tools";
import { removeMaterial, upsertMaterial, useMaterials } from "@/lib/useMaterials";

function formatDate(value) {
  try {
    return new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
  } catch {
    return "";
  }
}

function Detail({ material, onBack }) {
  const headingRef = useRef(null);
  const [draft, setDraft] = useState(material);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  async function save() {
    if (!draft.title.trim() || !draft.course_name.trim()) {
      setMessage({ tone: "error", text: "Please fill in both the name and the course." });
      return;
    }
    setBusy(true);
    try {
      const data = await api(`/api/materials/${material.id}`, {
        method: "PATCH",
        json: { title: draft.title.trim(), course_name: draft.course_name.trim(), sections: draft.sections },
      });
      upsertMaterial(data.material);
      setDraft(data.material);
      setDirty(false);
      setMessage({ tone: "success", text: "Your changes are saved." });
    } catch (err) {
      setMessage({ tone: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await api(`/api/materials/${material.id}`, { method: "DELETE" });
      removeMaterial(material.id);
      onBack("Deleted.");
    } catch (err) {
      setMessage({ tone: "error", text: err.message });
      setBusy(false);
    }
  }

  const change = (patch) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
  };

  return (
    <div>
      <button type="button" onClick={() => onBack()} className="no-print inline-flex min-h-12 items-center gap-1 font-semibold text-navy hover:underline">
        <Icon name="back" className="h-5 w-5" /> Back to My Saved Materials
      </button>
      <div className="no-print mt-2 mb-6">
        <p className="text-sm font-semibold uppercase tracking-wide text-gold">{toolLabel(material.tool)}</p>
        <h1 ref={headingRef} tabIndex={-1} className="text-3xl font-bold sm:text-4xl">
          {draft.title}
        </h1>
        <p className="mt-1 text-muted">
          {draft.course_name} · Last changed {formatDate(material.updated_at)}
        </p>
      </div>

      <details className="no-print card mb-6 p-5">
        <summary className="cursor-pointer font-semibold text-navy">Rename or move to another course</summary>
        <div className="mt-4 grid gap-5 md:grid-cols-2">
          <div>
            <label htmlFor="detail-title" className="field-label">
              Name
            </label>
            <input id="detail-title" className="input" maxLength={200} value={draft.title} onChange={(e) => change({ title: e.target.value })} />
          </div>
          <CourseField id="detail-course" label="Course" value={draft.course_name} onChange={(v) => change({ course_name: v })} required />
        </div>
      </details>

      {message ? (
        <Notice tone={message.tone} className="no-print mb-5">
          {message.text}
        </Notice>
      ) : null}

      <MaterialView
        material={draft}
        onSectionsChange={(sections) => change({ sections })}
        actions={
          <button type="button" className="btn btn-primary" onClick={save} disabled={!dirty || busy}>
            <Icon name="save" className="h-5 w-5" />
            {busy ? "Saving…" : dirty ? "Save my changes" : "All changes saved"}
          </button>
        }
      />

      <div className="no-print mt-10 rounded-xl border-2 border-line p-5">
        {confirmDelete ? (
          <div role="alert">
            <p className="font-semibold">Delete “{draft.title}” for good? This can't be undone.</p>
            <div className="mt-3 flex flex-wrap gap-3">
              <button type="button" className="btn btn-danger" onClick={remove} disabled={busy}>
                Yes, delete it
              </button>
              <button type="button" className="btn btn-quiet" onClick={() => setConfirmDelete(false)}>
                No, keep it
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="btn btn-quiet" onClick={() => setConfirmDelete(true)}>
            <Icon name="trash" className="h-5 w-5" />
            Delete this material
          </button>
        )}
      </div>
    </div>
  );
}

function SavedMaterials() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const openId = searchParams.get("open");
  const { materials, loading, error, reload } = useMaterials();
  const [query, setQuery] = useState("");
  const [flash, setFlash] = useState("");

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = materials.filter(
      (m) => !q || m.title.toLowerCase().includes(q) || m.course_name.toLowerCase().includes(q)
    );
    const byCourse = new Map();
    for (const m of filtered) {
      if (!byCourse.has(m.course_name)) byCourse.set(m.course_name, []);
      byCourse.get(m.course_name).push(m);
    }
    return [...byCourse.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [materials, query]);

  const opened = openId ? materials.find((m) => m.id === openId) : null;

  if (opened) {
    return (
      <Detail
        key={opened.id}
        material={opened}
        onBack={(msg) => {
          setFlash(msg || "");
          router.push("/saved");
        }}
      />
    );
  }

  return (
    <div>
      <h1 className="text-3xl font-bold sm:text-4xl">My Saved Materials</h1>
      <p className="mt-2 text-lg text-muted">Everything you've saved, organised by course.</p>

      {flash ? (
        <Notice tone="success" className="mt-5">
          {flash}
        </Notice>
      ) : null}

      {materials.length > 3 ? (
        <div className="mt-6 max-w-md">
          <label htmlFor="search" className="field-label">
            Find a material
          </label>
          <input id="search" type="search" className="input" placeholder="Type a course or a name" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      ) : null}

      {loading && !materials.length ? (
        <p className="mt-10 text-muted" role="status">
          Loading your materials…
        </p>
      ) : null}

      {error ? (
        <Notice
          tone="error"
          className="mt-6"
          action={
            <button type="button" className="btn btn-primary" onClick={reload}>
              Try again
            </button>
          }
        >
          {error.message}
        </Notice>
      ) : null}

      {openId && !opened && !loading && !error ? (
        <Notice tone="info" className="mt-6">
          We couldn't find that material. It may have been deleted.
        </Notice>
      ) : null}

      {!loading && !error && materials.length === 0 ? (
        <div className="card mt-8 p-8 text-center">
          <Icon name="folder" className="mx-auto h-12 w-12 text-navy" />
          <h2 className="mt-3 text-2xl font-bold">Nothing saved yet</h2>
          <p className="mt-2 text-muted">When you create something you like, press “Save to My Materials” and it will appear here.</p>
          <Link href="/" className="btn btn-primary mt-6">
            Create something now
          </Link>
        </div>
      ) : null}

      <div className="mt-8 space-y-10">
        {groups.map(([course, items]) => (
          <section key={course} aria-labelledby={`course-${course}`}>
            <h2 id={`course-${course}`} className="flex items-center gap-2 text-2xl font-bold">
              <Icon name="folder" className="h-6 w-6 text-gold" />
              {course}
              <span className="text-base font-normal text-muted">
                ({items.length} {items.length === 1 ? "item" : "items"})
              </span>
            </h2>
            <ul className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {items.map((m) => (
                <li key={m.id}>
                  <Link href={`/saved?open=${m.id}`} className="card flex h-full flex-col p-5 hover:border-navy">
                    <span className="text-sm font-semibold text-gold">{toolLabel(m.tool)}</span>
                    <span className="mt-1 font-serif text-lg font-bold text-navy">{m.title}</span>
                    <span className="mt-auto pt-3 text-sm text-muted">Last changed {formatDate(m.updated_at)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

export default function SavedPage() {
  return (
    <Suspense fallback={<p className="py-20 text-center text-muted">Opening…</p>}>
      <SavedMaterials />
    </Suspense>
  );
}
