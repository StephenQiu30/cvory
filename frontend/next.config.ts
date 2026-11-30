import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Keep metadata in the document head for link previews and HTML-only readers.
  htmlLimitedBots: /.*/,
  async headers() {
    return ["/resumes", "/resume/:path*", "/share/:path*", "/print/:path*"].map((source) => ({
      source,
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, nosnippet" }],
    }));
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
      },
    },
  },
};

export default nextConfig;
