import Link from "next/link";

export default function NotFound() {
  return (
    <div className="entry-sheet">
      <p className="text-muted">404 · Page unavailable</p>
      <h1 className="text-3xl font-bold">We couldn't find that page</h1>
      <p className="mt-3 text-muted">The link may be old or mistyped.</p>
      <Link href="/" className="btn reading-button btn-primary mt-6">
        Return to workspace
      </Link>
    </div>
  );
}
