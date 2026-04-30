import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig(({ mode }) => {
  // loadEnv reads .env, .env.{mode}, etc. and merges them.
  // Pass "" as prefix to load ALL variables (not just VITE_ ones).
  const env = loadEnv(mode, process.cwd(), "");

  return {
    plugins: [tailwindcss(), reactRouter(), tsconfigPaths()],
    ssr: {
      // Prisma v7 uses a WASM query compiler. The generated client at
      // prisma/generated/prisma/ is a relative (non-node_modules) path, so
      // Vite's SSR module runner processes it and intercepts its dynamic
      // import("@prisma/client/runtime/...") calls. When the runner closes on
      // HMR, in-flight WASM loads fail with "Vite module runner has been closed".
      // Externalizing the generated directory makes Node.js load it natively,
      // bypassing the module runner entirely.
      external: [/prisma\/generated/],
    },
    server: {
      allowedHosts: ["localhost", "6c11-76-71-170-91.ngrok-free.app"],
      proxy: {
        // Fallback proxy for when VITE_API_URL is not set (e.g. CI, quick local runs).
        // In normal dev, api.ts uses import.meta.env.VITE_API_URL directly.
        "/api": {
          target: env.VITE_API_URL || "http://localhost:8000",
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ""),
        },
      },
    },
  };
});
