"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import { SAMPLE_COURSE } from "./tools";

// One shared copy of "My Saved Materials" for the whole app, so pages and the
// course picker don't each re-download it.
let cache = null;
let inflight = null;
const listeners = new Set();

function publish(next) {
  cache = next;
  listeners.forEach((fn) => fn(cache));
}

export async function loadMaterials({ force = false } = {}) {
  if (cache && !force) return cache;
  if (!inflight) {
    inflight = api("/api/materials")
      .then((data) => {
        publish(data.materials || []);
        return cache;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

export function upsertMaterial(material) {
  const list = cache ? cache.filter((m) => m.id !== material.id) : [];
  publish([material, ...list]);
}

export function removeMaterial(id) {
  publish((cache || []).filter((m) => m.id !== id));
}

export function useMaterials() {
  const [materials, setMaterials] = useState(cache);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(!cache);

  useEffect(() => {
    listeners.add(setMaterials);
    if (!cache) {
      loadMaterials()
        .catch((err) => setError(err))
        .finally(() => setLoading(false));
    }
    return () => listeners.delete(setMaterials);
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await loadMaterials({ force: true });
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  return { materials: materials || [], loading, error, reload };
}

export function courseNames(materials) {
  const names = new Set([SAMPLE_COURSE]);
  for (const m of materials || []) if (m.course_name) names.add(m.course_name);
  return [...names].sort((a, b) => a.localeCompare(b));
}
