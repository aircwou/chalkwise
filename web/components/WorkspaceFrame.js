"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import AuthProvider from "./AuthProvider";
import AppShell from "./AppShell";

export default function WorkspaceFrame({ children }) {
  const segment = useSelectedLayoutSegment();
  if (segment === "design-preview") return children;
  return <AuthProvider><AppShell>{children}</AppShell></AuthProvider>;
}
