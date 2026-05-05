/**
 * Production cluster server for React Router SSR.
 *
 * react-router-serve runs a single Node.js process, which means one slow
 * SSR render (or one loader doing I/O) blocks all concurrent requests.
 * This file spawns N worker processes (one per CPU, capped at 4) so requests
 * are distributed across independent event loops.
 *
 * Usage: node server.mjs  (set via CMD in Dockerfile / npm run start:cluster)
 */

import cluster from "node:cluster";
import { availableParallelism } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import express from "express";
import { createRequestHandler } from "@react-router/express";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BUILD_PATH = path.join(__dirname, "build/server/index.js");
const CLIENT_PATH = path.join(__dirname, "build/client");
const PORT = parseInt(process.env.PORT || "3000", 10);
const WORKERS = Math.min(availableParallelism(), 4);

// ── Primary process: fork workers and respawn on crash ────────────────────
if (cluster.isPrimary) {
  console.log(`[cluster] primary ${process.pid} — spawning ${WORKERS} workers`);
  for (let i = 0; i < WORKERS; i++) cluster.fork();
  cluster.on("exit", (worker, code, signal) => {
    console.warn(
      `[cluster] worker ${worker.process.pid} exited (code=${code} signal=${signal}) — restarting`,
    );
    cluster.fork();
  });
}

// ── Worker process: run the Express + React Router SSR server ─────────────
else {
  const app = express();
  app.disable("x-powered-by");

  // Serve static assets with long-lived cache headers.
  // Vite fingerprints all asset filenames, so immutable caching is safe.
  app.use(
    "/assets",
    express.static(path.join(CLIENT_PATH, "assets"), {
      immutable: true,
      maxAge: "1y",
    }),
  );

  // All other static files (favicon, sw.js, etc.) — shorter cache
  app.use(express.static(CLIENT_PATH, { maxAge: "1h" }));

  // React Router SSR handler for all remaining routes
  const handler = createRequestHandler({
    build: () => import(BUILD_PATH),
    mode: process.env.NODE_ENV,
  });
  app.all("*", handler);

  app.listen(PORT, () => {
    console.log(`[cluster] worker ${process.pid} listening on :${PORT}`);
  });
}
