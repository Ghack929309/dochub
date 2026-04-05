import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";
import { viteStaticCopy } from "vite-plugin-static-copy";

export default defineConfig({
  plugins: [
    tailwindcss(),
    reactRouter(),
    tsconfigPaths(),
    viteStaticCopy({
      targets: [
        {
          src: "node_modules/scanbot-web-sdk/bundle/bin/document-scanner/*",
          dest: "wasm",
        },
      ],
    }),
  ],
  server: {
    allowedHosts: [
      "localhost",
      "6c11-76-71-170-91.ngrok-free.app",
      "192.168.2.79",
    ],
    proxy: {
      "/api": {
        target: "http://localhost:8000",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },
});
