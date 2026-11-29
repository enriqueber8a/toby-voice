import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  {
    // Los secretos nunca llegan al cliente.
    files: ["components/**/*.{ts,tsx}", "lib/supabase/client.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "@/lib/supabase/admin", message: "admin.ts solo se usa en el servidor." },
            { name: "@/lib/env.server", message: "env.server.ts solo se usa en el servidor." },
          ],
        },
      ],
    },
  },
  globalIgnores(["node_modules.nosync/**", ".next/**", "out/**", "build/**", "next-env.d.ts", "playwright-report/**", "test-results/**", "types/database.ts"]),
]);
