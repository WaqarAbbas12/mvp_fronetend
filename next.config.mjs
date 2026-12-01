/** @type {import('next').NextConfig} */
const fastApiBaseUrl = (process.env.FASTAPI_BASE_URL ?? "http://127.0.0.1:8000").replace(/\/+$/, "")

const nextConfig = {
  async rewrites() {
    return [
      { source: "/docs", destination: `${fastApiBaseUrl}/docs` },
      { source: "/api/v1/:path*", destination: `${fastApiBaseUrl}/api/v1/:path*` },
    ]
  },
  images: {
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=63072000" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ]
  },
}

export default nextConfig
