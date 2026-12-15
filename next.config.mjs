// Keep in step with SUPABASE_BROWSER_PROXY_PATH in lib/supabase/env.ts.
const SUPABASE_BROWSER_PROXY_PATH = "/supabase-api"

function supabaseProxyTarget() {
  for (const raw of [process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_URL]) {
    const value = raw?.trim().replace(/^["']|["']$/g, "")
    if (!value) {
      continue
    }

    try {
      return new URL(value).toString().replace(/\/$/, "")
    } catch {
      continue
    }
  }

  return null
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@hkmc/data-contracts", "@hkmc/program-config", "@hkmc/authz", "@hkmc/ui"],
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  async rewrites() {
    const target = supabaseProxyTarget()
    if (!target) {
      return []
    }

    return [
      {
        source: `${SUPABASE_BROWSER_PROXY_PATH}/:path*`,
        destination: `${target}/:path*`,
      },
    ]
  },
}

export default nextConfig
