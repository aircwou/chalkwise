/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  ...(process.env.NODE_ENV === "development" && {
    // Let the browser's 90-second generation timeout govern local API requests.
    experimental: { proxyTimeout: 100_000 },
  }),
  // On Vercel, /api/* is sent to the Python service by vercel.json before it
  // reaches Next.js. During local development (npm run dev) we forward /api/*
  // to the FastAPI server started with: uvicorn index:app --port 8000
  async rewrites() {
    if (process.env.NODE_ENV !== "development") return [];
    const target = process.env.API_DEV_URL || "http://127.0.0.1:8000";
    return [{ source: "/api/:path*", destination: `${target}/api/:path*` }];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
