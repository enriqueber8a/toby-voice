import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // El prompt del agente se lee en runtime al provisionar.
  outputFileTracingIncludes: { "/**": ["./agents/prompts/**", "./agents/templates/**"] },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
