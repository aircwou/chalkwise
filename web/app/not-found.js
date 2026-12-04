import Link from "next/link";

export default function NotFound() {
  return (
    <div className="card mx-auto max-w-xl p-8 text-center">
      <h1 className="text-3xl font-bold">We couldn't find that page</h1>
      <p className="mt-3 text-muted">The link may be old or mistyped.</p>
      <Link href="/" className="btn btn-primary mt-6">
        Go to the home page
      </Link>
    </div>
  );
}
