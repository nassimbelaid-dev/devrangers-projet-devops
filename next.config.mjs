/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["lucide-react"],
  typescript: { tsconfigPath: "tsconfig.frontend.json" },
  output: "standalone",

  async redirects() {
    return [
      {
        source: "/fr",
        destination: "/fr/dashboards/analytics",
        permanent: false,
      },
      {
        source: "/en",
        destination: "/en/dashboards/analytics",
        permanent: false,
      },
      {
        source: "/ar",
        destination: "/ar/dashboards/analytics",
        permanent: false,
      },
    ]
  },
  // Temporary disable full typescript checks
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
}

export default nextConfig
