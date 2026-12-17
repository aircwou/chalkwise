"use client";

import { getAccessToken } from "./supabase";

export class FriendlyError extends Error {
  constructor(message, { status = 0, code = "error" } = {}) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const FALLBACK_MESSAGES = {
  401: "Your sign-in has expired. Please sign in again and try once more.",
  413: "That is too large to send. Please use a shorter text or a smaller file.",
  429: "Things are busy right now. Please wait a minute and try again.",
  500: "Something went wrong on our side. Please try again in a moment.",
  502: "We couldn't finish this one. Please press the button again.",
  503: "Chalkwise is having a short break. Please try again in a minute.",
  504: "That took too long. Please press the button again.",
};

/**
 * Call the Chalkwise API.
 * @param {string} path e.g. "/api/generate"
 * @param {object} options { method, json, formData, withOwnKeys, timeoutMs, raw }
 */
export async function api(
  path,
  {
    method = "GET",
    json,
    formData,
    personal,
    timeoutMs = 30000,
    raw = false,
  } = {},
) {
  const headers = {};
  const token = await getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (personal?.key)
    headers[personal.provider === "gemini" ? "X-Gemini-Key" : "X-Groq-Key"] =
      personal.key;
  let body;
  if (json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(json);
  } else if (formData) {
    body = formData;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  try {
    response = await fetch(path, {
      method,
      headers,
      body,
      signal: controller.signal,
      cache: "no-store",
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new FriendlyError(FALLBACK_MESSAGES[504], {
        status: 504,
        code: "timeout",
      });
    }
    throw new FriendlyError(
      "We couldn't reach Chalkwise. Please check your internet connection and try again.",
      { code: "offline" },
    );
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    let message = "";
    let code = "error";
    try {
      const data = await response.json();
      message = data?.error || "";
      code = data?.code || code;
    } catch {
      /* not JSON */
    }
    throw new FriendlyError(
      message || FALLBACK_MESSAGES[response.status] || FALLBACK_MESSAGES[500],
      {
        status: response.status,
        code,
      },
    );
  }
  if (raw) return response;
  return response.json();
}

export async function downloadWord(material) {
  const response = await api("/api/export-docx", {
    method: "POST",
    json: {
      audience: material.audience,
      title: material.title,
      course_name: material.course_name || "",
      sections: material.sections,
    },
    raw: true,
  });
  const blob = await response.blob();
  const disposition = response.headers.get("Content-Disposition") || "";
  const match = disposition.match(/filename="([^"]+)"/);
  const filename = match ? match[1] : "Chalkwise material.docx";
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return filename;
}
