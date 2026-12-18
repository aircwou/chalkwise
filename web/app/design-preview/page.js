import { notFound } from "next/navigation";
import Preview from "./Preview";

// Capture and QA fixture; it must not exist in production.
export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Preview />;
}
