import {
  makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  downloadMediaMessage,
} from "@whiskeysockets/baileys";
import express from "express";
import path from "path";
import pino from "pino";

const logger = pino({ level: process.env.LOG_LEVEL || "info" });
const app = express();
app.use(express.json({ limit: "50mb" }));

const PORT = process.env.PORT || 3001;
const SESSION_DIR = path.resolve(process.env.SESSION_DIR || "./auth_sessions");
const SIDECAR_API_KEY = process.env.SIDECAR_API_KEY || "";

/** Maximum number of messages to keep in the per-session buffer. */
const MAX_BUFFER_SIZE = 1000;
/** Milliseconds after which a buffered message is eligible for eviction (24 h). */
const MAX_BUFFER_AGE_MS = 24 * 60 * 60 * 1000;

/** @type {Map<string, { sock: any, qr: string|null, connected: boolean, _messageBuffer: Array }>} */
const sessions = new Map();

// ---------------------------------------------------------------------------
// Middleware — API key authentication
// ---------------------------------------------------------------------------

/**
 * Require a valid X-API-Key header on every request.
 * If SIDECAR_API_KEY is not configured the check is skipped (dev mode).
 */
function requireApiKey(req, res, next) {
  if (!SIDECAR_API_KEY) return next();
  const provided = req.headers["x-api-key"];
  if (!provided || provided !== SIDECAR_API_KEY) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  return next();
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** UUID v4 pattern */
const UUID_V4_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Validate that userId is a UUID and that the resolved session directory stays
 * within SESSION_DIR (path traversal guard).
 * @returns {string} absolute path to the session directory
 */
function resolveSessionDir(userId) {
  if (!userId || !UUID_V4_PATTERN.test(userId)) {
    throw Object.assign(new Error("userId must be a valid UUID"), {
      status: 400,
    });
  }
  const resolved = path.resolve(SESSION_DIR, userId);
  // Use path.relative to guard against traversal on case-insensitive filesystems
  const relative = path.relative(SESSION_DIR, resolved);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw Object.assign(new Error("Path traversal attempt detected"), {
      status: 400,
    });
  }
  return resolved;
}

async function startSession(userId) {
  const dir = resolveSessionDir(userId);
  const { state, saveCreds } = await useMultiFileAuthState(dir);

  const sock = makeWASocket({
    auth: state,
    logger: pino({ level: "silent" }),
    printQRInTerminal: false,
  });

  const session = { sock, qr: null, connected: false, _messageBuffer: [] };
  sessions.set(userId, session);

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      session.qr = qr;
      logger.info({ userId }, "QR code available");
    }

    if (connection === "open") {
      session.connected = true;
      session.qr = null;
      logger.info({ userId }, "WhatsApp connected");
    }

    if (connection === "close") {
      session.connected = false;
      const code = lastDisconnect?.error?.output?.statusCode;

      if (code === DisconnectReason.loggedOut) {
        logger.info({ userId }, "Logged out — clearing session");
        sessions.delete(userId);
      } else {
        const delay = code === DisconnectReason.connectionLost ? 5000 : 3000;
        logger.info({ userId, code }, `Reconnecting in ${delay}ms`);
        setTimeout(() => startSession(userId), delay);
      }
    }
  });

  // Buffer ALL incoming media messages for this session.
  // Contact/group and since-timestamp filtering is applied at drain time.
  sock.ev.on("messages.upsert", async ({ messages: msgs }) => {
    for (const msg of msgs) {
      const docMsg = msg.message?.documentMessage;
      const imgMsg = msg.message?.imageMessage;
      if (!docMsg && !imgMsg) continue;

      const ts = msg.messageTimestamp;
      const from = msg.key.remoteJid;

      try {
        const buffer = await downloadMediaMessage(msg, "buffer", {});
        const mediaType = docMsg ? "document" : "image";
        const mimeType =
          docMsg?.mimetype || imgMsg?.mimetype || "application/octet-stream";
        const fileName =
          docMsg?.fileName ||
          `image-${ts}.${mimeType.split("/")[1] || "bin"}`;

        // Evict oldest entries if the buffer is at capacity
        if (session._messageBuffer.length >= MAX_BUFFER_SIZE) {
          session._messageBuffer.shift();
        }

        session._messageBuffer.push({
          id: msg.key.id,
          from,
          timestamp: new Date(ts * 1000).toISOString(),
          mediaType,
          mimeType,
          fileName,
          data: buffer.toString("base64"),
        });
      } catch (dlErr) {
        logger.error(dlErr, "Failed to download media");
      }
    }
  });

  return session;
}

// ---------------------------------------------------------------------------
// Endpoints
// ---------------------------------------------------------------------------

app.post("/connect", requireApiKey, async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: "userId required" });

    // Validate userId early (resolveSessionDir throws on invalid input)
    resolveSessionDir(userId);

    let session = sessions.get(userId);
    if (session?.connected) {
      return res.json({ status: "connected" });
    }

    session = await startSession(userId);

    // Wait briefly for QR or connection
    await new Promise((r) => setTimeout(r, 2000));

    if (session.connected) {
      return res.json({ status: "connected" });
    }
    if (session.qr) {
      return res.json({ status: "qr_pending", qr: session.qr });
    }
    return res.json({ status: "connecting" });
  } catch (err) {
    logger.error(err, "Failed to connect");
    return res.status(err.status || 500).json({ error: err.message });
  }
});

app.get("/status", requireApiKey, (req, res) => {
  const userId = req.query.userId;
  const session = userId ? sessions.get(userId) : null;
  return res.json({
    connected: session?.connected ?? false,
    userId: userId || null,
  });
});

app.get("/qr/:userId", requireApiKey, (req, res) => {
  const session = sessions.get(req.params.userId);
  if (!session?.qr) {
    return res.status(404).json({ error: "No QR available" });
  }
  return res.json({ qr: session.qr });
});

app.post("/messages", requireApiKey, async (req, res) => {
  try {
    const { userId, since, contacts = [], groups = [] } = req.body;
    if (!userId) return res.status(400).json({ error: "userId required" });

    const session = sessions.get(userId);
    if (!session?.connected) {
      return res.status(400).json({ error: "Not connected" });
    }

    const sinceTs = since ? new Date(since).getTime() / 1000 : 0;

    // Build JID filter set from this request's parameters
    const allowedJids = new Set();
    for (const c of contacts) {
      allowedJids.add(c.includes("@") ? c : `${c}@s.whatsapp.net`);
    }
    for (const g of groups) {
      allowedJids.add(g.includes("@") ? g : `${g}@g.us`);
    }

    const now = Date.now();

    // Apply contact/group + since-timestamp + TTL filtering at read time
    const filtered = session._messageBuffer.filter((m) => {
      const mts = new Date(m.timestamp).getTime();
      if (mts / 1000 < sinceTs) return false;
      if (allowedJids.size > 0 && !allowedJids.has(m.from)) return false;
      return true;
    });

    // Evict delivered messages and entries beyond the TTL window
    session._messageBuffer = session._messageBuffer.filter((m) => {
      const mts = new Date(m.timestamp).getTime();
      if (now - mts > MAX_BUFFER_AGE_MS) return false; // expired
      // Keep messages that were NOT returned in this response
      return !filtered.some((f) => f.id === m.id);
    });

    return res.json({ messages: filtered });
  } catch (err) {
    logger.error(err, "Failed to fetch messages");
    return res.status(500).json({ error: err.message });
  }
});

app.post("/disconnect", requireApiKey, async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: "userId required" });

    const sessionDir = resolveSessionDir(userId);

    const session = sessions.get(userId);
    if (session?.sock) {
      await session.sock.logout();
    }
    sessions.delete(userId);

    // Clean up session files using the validated, boundary-checked path
    const fs = await import("fs/promises");
    await fs.rm(sessionDir, { recursive: true, force: true });

    return res.json({ status: "disconnected" });
  } catch (err) {
    logger.error(err, "Failed to disconnect");
    return res.status(err.status || 500).json({ error: err.message });
  }
});

// Health check — no auth required
app.get("/health", (_, res) => res.json({ status: "ok" }));

app.listen(PORT, () => {
  logger.info(`WhatsApp sidecar listening on port ${PORT}`);
});
