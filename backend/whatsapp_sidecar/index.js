import {
  makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  downloadMediaMessage,
} from "@whiskeysockets/baileys";
import express from "express";
import pino from "pino";

const logger = pino({ level: process.env.LOG_LEVEL || "info" });
const app = express();
app.use(express.json({ limit: "50mb" }));

const PORT = process.env.PORT || 3001;
const SESSION_DIR = process.env.SESSION_DIR || "./auth_sessions";

/** @type {Map<string, { sock: any, qr: string|null, connected: boolean }>} */
const sessions = new Map();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function startSession(userId) {
  const dir = `${SESSION_DIR}/${userId}`;
  const { state, saveCreds } = await useMultiFileAuthState(dir);

  const sock = makeWASocket({
    auth: state,
    logger: pino({ level: "silent" }),
    printQRInTerminal: false,
  });

  const session = { sock, qr: null, connected: false };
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
        // Session files cleaned on explicit disconnect
      } else {
        // Auto-reconnect after delay
        const delay = code === DisconnectReason.connectionLost ? 5000 : 3000;
        logger.info({ userId, code }, `Reconnecting in ${delay}ms`);
        setTimeout(() => startSession(userId), delay);
      }
    }
  });

  return session;
}

// ---------------------------------------------------------------------------
// Endpoints
// ---------------------------------------------------------------------------

app.post("/connect", async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: "userId required" });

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
    return res.status(500).json({ error: err.message });
  }
});

app.get("/status", (req, res) => {
  const userId = req.query.userId;
  const session = userId ? sessions.get(userId) : null;
  return res.json({
    connected: session?.connected ?? false,
    userId: userId || null,
  });
});

app.get("/qr/:userId", (req, res) => {
  const session = sessions.get(req.params.userId);
  if (!session?.qr) {
    return res.status(404).json({ error: "No QR available" });
  }
  return res.json({ qr: session.qr });
});

app.post("/messages", async (req, res) => {
  try {
    const { userId, since, contacts = [], groups = [] } = req.body;
    if (!userId) return res.status(400).json({ error: "userId required" });

    const session = sessions.get(userId);
    if (!session?.connected) {
      return res.status(400).json({ error: "Not connected" });
    }

    const sinceTs = since ? new Date(since).getTime() / 1000 : 0;
    const sock = session.sock;
    const results = [];

    // Build JID set for filtering
    const allowedJids = new Set();
    for (const c of contacts) {
      // Normalize to JID format: number@s.whatsapp.net
      const jid = c.includes("@") ? c : `${c}@s.whatsapp.net`;
      allowedJids.add(jid);
    }
    for (const g of groups) {
      const jid = g.includes("@") ? g : `${g}@g.us`;
      allowedJids.add(jid);
    }

    // Fetch recent messages from store (Baileys in-memory store)
    // Note: Baileys doesn't persist message history — only real-time messages
    // For historical fetch, we'd need the store module. For now, we rely on
    // the sync flow calling this after initial pairing.
    // In production, messages arrive via sock.ev.on("messages.upsert") and
    // would be buffered. This endpoint processes buffered media messages.

    // For the MVP: return empty if no buffered messages
    // The real-time handler buffers messages and this endpoint drains them
    if (!session._messageBuffer) {
      session._messageBuffer = [];

      // Set up real-time message handler if not already done
      sock.ev.on("messages.upsert", async ({ messages: msgs }) => {
        for (const msg of msgs) {
          const ts = msg.messageTimestamp;
          const from = msg.key.remoteJid;

          // Filter by allowed contacts/groups
          if (allowedJids.size > 0 && !allowedJids.has(from)) continue;

          // Only process document and image messages
          const docMsg = msg.message?.documentMessage;
          const imgMsg = msg.message?.imageMessage;
          if (!docMsg && !imgMsg) continue;

          try {
            const buffer = await downloadMediaMessage(msg, "buffer", {});
            const mediaType = docMsg ? "document" : "image";
            const mimeType = docMsg?.mimetype || imgMsg?.mimetype || "application/octet-stream";
            const fileName = docMsg?.fileName || `image-${ts}.${mimeType.split("/")[1] || "bin"}`;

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
    }

    // Drain buffer — return messages since the given timestamp
    const filtered = session._messageBuffer.filter(
      (m) => new Date(m.timestamp).getTime() / 1000 >= sinceTs
    );
    // Clear returned messages from buffer
    session._messageBuffer = session._messageBuffer.filter(
      (m) => new Date(m.timestamp).getTime() / 1000 < sinceTs
    );

    return res.json({ messages: filtered });
  } catch (err) {
    logger.error(err, "Failed to fetch messages");
    return res.status(500).json({ error: err.message });
  }
});

app.post("/disconnect", async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: "userId required" });

    const session = sessions.get(userId);
    if (session?.sock) {
      await session.sock.logout();
    }
    sessions.delete(userId);

    // Clean up session files
    const fs = await import("fs/promises");
    await fs.rm(`${SESSION_DIR}/${userId}`, { recursive: true, force: true });

    return res.json({ status: "disconnected" });
  } catch (err) {
    logger.error(err, "Failed to disconnect");
    return res.status(500).json({ error: err.message });
  }
});

// Health check
app.get("/health", (_, res) => res.json({ status: "ok" }));

app.listen(PORT, () => {
  logger.info(`WhatsApp sidecar listening on port ${PORT}`);
});
