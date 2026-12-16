const authView = document.querySelector("#auth-view");
const chatView = document.querySelector("#chat-view");
const authForm = document.querySelector("#auth-form");
const signupTab = document.querySelector("#signup-tab");
const loginTab = document.querySelector("#login-tab");
const signupFields = document.querySelector("#signup-fields");
const loginFields = document.querySelector("#login-fields");
const authError = document.querySelector("#auth-error");
const authSubmit = document.querySelector("#auth-submit");
const authTitle = document.querySelector("#auth-title");
const messageForm = document.querySelector("#message-form");
const messageInput = document.querySelector("#message-input");
const messageError = document.querySelector("#message-error");
const messagesElement = document.querySelector("#messages");

const ACCOUNTS_KEY = "carclubchat_accounts_v1";
const SESSION_KEY = "carclubchat_session_v1";
const MESSAGES_KEY = "carclubchat_messages_v1";
const PASSWORD_ITERATIONS = 120000;

let mode = "signup";
let currentUser = null;
let currentChannel = "general";

function readStorage(key, fallback) {
  const stored = localStorage.getItem(key);
  return stored === null ? fallback : JSON.parse(stored);
}

function writeStorage(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function setMode(nextMode) {
  mode = nextMode;
  const isSignup = mode === "signup";
  signupTab.classList.toggle("active", isSignup);
  loginTab.classList.toggle("active", !isSignup);
  signupTab.setAttribute("aria-selected", String(isSignup));
  loginTab.setAttribute("aria-selected", String(!isSignup));
  signupFields.hidden = !isSignup;
  loginFields.hidden = isSignup;
  signupFields.querySelectorAll("input").forEach((input) => { input.required = isSignup; });
  loginFields.querySelector("input").required = !isSignup;
  authSubmit.textContent = isSignup ? "Create account" : "Sign in";
  authTitle.textContent = isSignup ? "Join the conversation" : "Welcome back";
  authError.textContent = "";
  authForm.elements.password.autocomplete = isSignup ? "new-password" : "current-password";
  authForm.elements.password.placeholder = isSignup ? "At least 8 characters" : "Your password";
}

function passwordHash(password, salt) {
  return crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"])
    .then((key) => crypto.subtle.deriveBits(
      { name: "PBKDF2", salt, iterations: PASSWORD_ITERATIONS, hash: "SHA-256" },
      key,
      256,
    ))
    .then((bits) => Array.from(new Uint8Array(bits), (byte) => byte.toString(16).padStart(2, "0")).join(""));
}

function randomSalt() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function hexBytes(hex) {
  return new Uint8Array(hex.match(/.{2}/g).map((part) => Number.parseInt(part, 16)));
}

async function createAccount({ email, username, password }) {
  const accounts = readStorage(ACCOUNTS_KEY, []);
  const emailKey = email.trim().toLowerCase();
  const usernameKey = username.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailKey)) {
    throw new Error("Enter a valid email address.");
  }
  if (!/^[a-zA-Z0-9_]{3,24}$/.test(username.trim())) {
    throw new Error("Username must be 3-24 characters and contain only letters, numbers, or underscores.");
  }
  if (password.length < 8) throw new Error("Password must be at least 8 characters.");
  if (accounts.some((account) => account.emailKey === emailKey)) {
    throw new Error("An account with this email already exists in this browser.");
  }
  if (accounts.some((account) => account.usernameKey === usernameKey)) {
    throw new Error("That username is already taken in this browser.");
  }

  const salt = randomSalt();
  const account = {
    id: crypto.randomUUID(),
    email: emailKey,
    emailKey,
    username: username.trim(),
    usernameKey,
    passwordSalt: salt,
    passwordHash: await passwordHash(password, hexBytes(salt)),
  };
  accounts.push(account);
  writeStorage(ACCOUNTS_KEY, accounts);
  writeStorage(SESSION_KEY, account.id);
  return account;
}

async function signIn(identity, password) {
  const identityKey = identity.trim().toLowerCase();
  const account = readStorage(ACCOUNTS_KEY, []).find(
    (item) => item.emailKey === identityKey || item.usernameKey === identityKey,
  );
  if (!account || await passwordHash(password, hexBytes(account.passwordSalt)) !== account.passwordHash) {
    throw new Error("Invalid email, username, or password.");
  }
  writeStorage(SESSION_KEY, account.id);
  return account;
}

function showChat(account) {
  currentUser = account;
  authView.hidden = true;
  chatView.hidden = false;
  document.querySelector("#account-username").textContent = account.username;
  document.querySelector("#account-avatar").textContent = account.username.slice(0, 1).toUpperCase();
  renderMessages();
}

function showSignIn() {
  currentUser = null;
  chatView.hidden = true;
  authView.hidden = false;
  setMode("login");
}

function renderMessages() {
  let allMessages;
  try {
    allMessages = readStorage(MESSAGES_KEY, []);
  } catch {
    messagesElement.replaceChildren();
    messageError.textContent = "Saved messages could not be read from this browser.";
    messageError.hidden = false;
    return;
  }
  messageError.hidden = true;
  const channelMessages = allMessages.filter((message) => message.channel === currentChannel);
  messagesElement.replaceChildren();

  if (!channelMessages.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = `No messages in #${currentChannel} yet. Start the conversation!`;
    messagesElement.append(empty);
    return;
  }

  for (const message of channelMessages.slice(-100)) {
    const item = document.createElement("article");
    item.className = "message";

    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = message.username.slice(0, 1).toUpperCase();

    const body = document.createElement("div");
    const meta = document.createElement("div");
    meta.className = "message-meta";
    const name = document.createElement("strong");
    name.textContent = message.username;
    const time = document.createElement("time");
    time.dateTime = message.createdAt;
    time.textContent = new Date(message.createdAt).toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
    meta.append(name, time);

    const text = document.createElement("p");
    text.className = "message-text";
    text.textContent = message.text;
    body.append(meta, text);
    item.append(avatar, body);
    messagesElement.append(item);
  }
  messagesElement.scrollTop = messagesElement.scrollHeight;
}

signupTab.addEventListener("click", () => setMode("signup"));
loginTab.addEventListener("click", () => setMode("login"));

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  authError.textContent = "";
  authSubmit.disabled = true;
  const form = new FormData(authForm);
  try {
    const account = mode === "signup"
      ? await createAccount({
          email: form.get("email"),
          username: form.get("username"),
          password: form.get("password"),
        })
      : await signIn(form.get("identity"), form.get("password"));
    showChat(account);
  } catch (error) {
    authError.textContent = error instanceof Error
      ? error.message
      : "Could not save your account in this browser.";
  } finally {
    authSubmit.disabled = false;
  }
});

document.querySelector("#logout-button").addEventListener("click", () => {
  localStorage.removeItem(SESSION_KEY);
  showSignIn();
});

document.querySelectorAll(".channel").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".channel").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    currentChannel = button.dataset.channel;
    document.querySelector("#channel-title").textContent = `# ${currentChannel}`;
    messageInput.placeholder = `Message #${currentChannel}`;
    messageError.hidden = true;
    renderMessages();
  });
});

messageForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = messageInput.value.trim();
  if (!text || !currentUser) return;
  messageError.hidden = true;
  try {
    const allMessages = readStorage(MESSAGES_KEY, []);
    allMessages.push({
      id: crypto.randomUUID(),
      channel: currentChannel,
      text,
      userId: currentUser.id,
      username: currentUser.username,
      createdAt: new Date().toISOString(),
    });
    writeStorage(MESSAGES_KEY, allMessages.slice(-5000));
    messageInput.value = "";
    renderMessages();
  } catch {
    messageError.textContent = "Could not save the message in this browser. Check available storage space.";
    messageError.hidden = false;
  }
});

window.addEventListener("storage", (event) => {
  if (event.key === MESSAGES_KEY && currentUser) renderMessages();
});

function initialize() {
  try {
    if (!crypto.subtle) throw new Error("Secure browser storage is unavailable. Open this site over HTTPS.");
    const sessionId = localStorage.getItem(SESSION_KEY);
    if (sessionId) {
      const account = readStorage(ACCOUNTS_KEY, []).find((item) => item.id === sessionId);
      if (account) {
        showChat(account);
        return;
      }
      localStorage.removeItem(SESSION_KEY);
    }
    setMode("signup");
    authView.hidden = false;
    chatView.hidden = true;
  } catch (error) {
    authError.textContent = error instanceof Error
      ? error.message
      : "Could not read this browser's saved account.";
  }
}

initialize();
