const http = require("node:http");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_DIR = path.join(ROOT, "data");
const STORE_FILE = path.join(DATA_DIR, "store.json");
const COOKIE_NAME = "carclub_session";

let store = { users: [], sessions: {}, messages: [] };
let writeQueue = Promise.resolve();

async function loadStore() {
  await fsp.mkdir(DATA_DIR, { recursive: true });
  try {
    store = JSON.parse(await fsp.readFile(STORE_FILE, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  store.users ||= [];
  store.sessions ||= {};
  store.messages ||= [];
}

function saveStore() {
  writeQueue = writeQueue.then(async () => {
    await fsp.writeFile(STORE_FILE, JSON.stringify(store, null, 2));
  });
  return writeQueue;
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.pbkdf2Sync(password, salt, 120000, 32, "sha256").toString("hex");
  return { salt, hash };
}

function verifyPassword(password, user) {
  return crypto.timingSafeEqual(
    Buffer.from(user.passwordHash, "hex"),
    Buffer.from(hashPassword(password, user.passwordSalt).hash, "hex"),
  );
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
  });
  res.end(payload);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 64 * 1024) {
        reject(new Error("Request is too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
  });
}

function parseCookies(req) {
  const cookies = {};
  for (const part of (req.headers.cookie || "").split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name) cookies[name] = decodeURIComponent(rest.join("="));
  }
  return cookies;
}

function getUser(req) {
  const token = parseCookies(req)[COOKIE_NAME];
  const userId = token ? store.sessions[token] : null;
  return userId ? store.users.find((user) => user.id === userId) : null;
}

function setSession(res, userId) {
  const token = crypto.randomBytes(32).toString("hex");
  store.sessions[token] = userId;
  res.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}${process.env.COOKIE_SECURE === "true" ? "; Secure" : ""}`,
  );
  return token;
}

function clearSession(req, res) {
  const token = parseCookies(req)[COOKIE_NAME];
  if (token) delete store.sessions[token];
  res.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${process.env.COOKIE_SECURE === "true" ? "; Secure" : ""}`,
  );
}

function safeStaticPath(urlPath) {
  const decoded = decodeURIComponent(urlPath === "/" ? "/index.html" : urlPath);
  const resolved = path.resolve(PUBLIC_DIR, `.${decoded}`);
  return resolved.startsWith(PUBLIC_DIR) ? resolved : null;
}

async function handleApi(req, res, pathname) {
  if (req.method === "POST" && pathname === "/api/signup") {
    let data;
    try {
      data = await readJson(req);
    } catch (error) {
      return sendJson(res, 400, { error: error.message });
    }

    const email = String(data.email || "").trim().toLowerCase();
    const username = String(data.username || "").trim();
    const password = String(data.password || "");

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return sendJson(res, 400, { error: "Enter a valid email address." });
    }
    if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) {
      return sendJson(res, 400, { error: "Username must be 3-24 characters and contain only letters, numbers, or underscores." });
    }
    if (password.length < 8) {
      return sendJson(res, 400, { error: "Password must be at least 8 characters." });
    }
    if (store.users.some((user) => user.email === email)) {
      return sendJson(res, 409, { error: "An account with this email already exists." });
    }
    if (store.users.some((user) => user.username.toLowerCase() === username.toLowerCase())) {
      return sendJson(res, 409, { error: "That username is already taken." });
    }

    const passwordInfo = hashPassword(password);
    const user = {
      id: crypto.randomUUID(),
      email,
      username,
      passwordSalt: passwordInfo.salt,
      passwordHash: passwordInfo.hash,
      createdAt: new Date().toISOString(),
    };
    store.users.push(user);
    setSession(res, user.id);
    await saveStore();
    sendJson(res, 201, { user: { id: user.id, email: user.email, username: user.username } });
    return;
  }

  if (req.method === "POST" && pathname === "/api/login") {
    let data;
    try {
      data = await readJson(req);
    } catch (error) {
      return sendJson(res, 400, { error: error.message });
    }

    const identity = String(data.identity || "").trim().toLowerCase();
    const password = String(data.password || "");
    const user = store.users.find(
      (item) => item.email === identity || item.username.toLowerCase() === identity,
    );

    if (!user || !verifyPassword(password, user)) {
      return sendJson(res, 401, { error: "Invalid email, username, or password." });
    }

    setSession(res, user.id);
    await saveStore();
    sendJson(res, 200, { user: { id: user.id, email: user.email, username: user.username } });
    return;
  }

  if (req.method === "POST" && pathname === "/api/logout") {
    clearSession(req, res);
    await saveStore();
    sendJson(res, 200, { ok: true });
    return;
  }

  if (req.method === "GET" && pathname === "/api/me") {
    const user = getUser(req);
    if (!user) return sendJson(res, 401, { error: "Not signed in." });
    return sendJson(res, 200, {
      user: { id: user.id, email: user.email, username: user.username },
    });
  }

  if (req.method === "GET" && pathname === "/api/messages") {
    const user = getUser(req);
    if (!user) return sendJson(res, 401, { error: "Not signed in." });
    const channel = new URL(req.url, "http://localhost").searchParams.get("channel") || "general";
    const messages = store.messages
      .filter((message) => message.channel === channel)
      .slice(-100);
    return sendJson(res, 200, { messages });
  }

  if (req.method === "POST" && pathname === "/api/messages") {
    const user = getUser(req);
    if (!user) return sendJson(res, 401, { error: "Not signed in." });
    let data;
    try {
      data = await readJson(req);
    } catch (error) {
      return sendJson(res, 400, { error: error.message });
    }

    const text = String(data.text || "").trim();
    if (!text) return sendJson(res, 400, { error: "Message cannot be empty." });
    if (text.length > 2000) return sendJson(res, 400, { error: "Message is too long." });

    const channel = /^[a-z0-9-]{1,30}$/.test(data.channel) ? data.channel : "general";
    const message = {
      id: crypto.randomUUID(),
      channel,
      text,
      user: { id: user.id, username: user.username },
      createdAt: new Date().toISOString(),
    };
    store.messages.push(message);
    if (store.messages.length > 5000) store.messages = store.messages.slice(-5000);
    await saveStore();
    sendJson(res, 201, { message });
    return;
  }

  sendJson(res, 404, { error: "Not found." });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url.pathname);
      return;
    }

    const filePath = safeStaticPath(url.pathname);
    if (!filePath) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }

    let data;
    try {
      data = await fsp.readFile(filePath);
    } catch (error) {
      if (error.code === "ENOENT") {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      throw error;
    }

    const extension = path.extname(filePath);
    const contentTypes = {
      ".html": "text/html; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".svg": "image/svg+xml",
    };
    res.writeHead(200, { "Content-Type": contentTypes[extension] || "application/octet-stream" });
    res.end(data);
  } catch (error) {
    console.error(error);
    if (!res.headersSent) sendJson(res, 500, { error: "Internal server error." });
  }
});

loadStore()
  .then(() => {
    server.listen(PORT, HOST, () => {
      console.log(`CarClubChat is running at http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error("Could not load data store:", error);
    process.exit(1);
  });
