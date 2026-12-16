const authView = document.querySelector("#auth-view");
const chatView = document.querySelector("#chat-view");
const authForm = document.querySelector("#auth-form");
const signupTab = document.querySelector("#signup-tab");
const loginTab = document.querySelector("#login-tab");
const signupFields = document.querySelector("#signup-fields");
const loginFields = document.querySelector("#login-fields");
const authError = document.querySelector("#auth-error");
const authSubmit = document.querySelector("#auth-submit");
const messageForm = document.querySelector("#message-form");
const messageInput = document.querySelector("#message-input");
const messages = document.querySelector("#messages");

let mode = "signup";
let currentUser = null;
let currentChannel = "general";
let pollTimer = null;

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
  authError.textContent = "";
  authForm.elements.password.autocomplete = isSignup ? "new-password" : "current-password";
  authForm.elements.password.placeholder = isSignup ? "At least 8 characters" : "Your password";
}

signupTab.addEventListener("click", () => setMode("signup"));
loginTab.addEventListener("click", () => setMode("login"));

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  authError.textContent = "";
  authSubmit.disabled = true;

  const form = new FormData(authForm);
  try {
    if (mode === "signup") {
      const data = await api("/api/signup", {
        method: "POST",
        body: JSON.stringify({
          email: form.get("email"),
          username: form.get("username"),
          password: form.get("password"),
        }),
      });
      await showChat(data.user);
    } else {
      const data = await api("/api/login", {
        method: "POST",
        body: JSON.stringify({
          identity: form.get("identity"),
          password: form.get("password"),
        }),
      });
      await showChat(data.user);
    }
  } catch (error) {
    authError.textContent = error.message;
  } finally {
    authSubmit.disabled = false;
  }
});

async function showChat(user) {
  currentUser = user;
  authView.hidden = true;
  chatView.hidden = false;
  document.querySelector("#account-username").textContent = user.username;
  document.querySelector("#account-avatar").textContent = user.username.slice(0, 1).toUpper();
  await loadMessages();
  clearInterval(pollTimer);
  pollTimer = setInterval(loadMessages, 3000);
}

document.querySelector("#logout-button").addEventListener("click", async () => {
  await api("/api/logout", { method: "POST", body: "{}" });
  clearInterval(pollTimer);
  currentUser = null;
  chatView.hidden = true;
  authView.hidden = false;
  setMode("login");
});

document.querySelectorAll(".channel").forEach((button) => {
  button.addEventListener("click", async () => {
    document.querySelectorAll(".channel").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    currentChannel = button.dataset.channel;
    document.querySelector("#channel-title").textContent = `# ${currentChannel}`;
    messageInput.placeholder = `Message #${currentChannel}`;
    await loadMessages();
  });
});

async function loadMessages() {
  try {
    const data = await api(`/api/messages?channel=${encodeURIComponent(currentChannel)}`);
    messages.replaceChildren();
    if (!data.messages.length) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = `No messages in #${currentChannel} yet. Start the conversation!`;
      messages.append(empty);
      return;
    }

    for (const message of data.messages) {
      const item = document.createElement("article");
      item.className = "message";

      const avatar = document.createElement("div");
      avatar.className = "message-avatar";
      avatar.textContent = message.user.username.slice(0, 1).toUpperCase();

      const body = document.createElement("div");
      const meta = document.createElement("div");
      meta.className = "message-meta";
      const name = document.createElement("strong");
      name.textContent = message.user.username;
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
      messages.append(item);
    }
    messages.scrollTop = messages.scrollHeight;
  } catch (error) {
    if (error.message === "Not signed in.") {
      clearInterval(pollTimer);
      chatView.hidden = true;
      authView.hidden = false;
    }
  }
}

messageForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = messageInput.value.trim();
  if (!text) return;
  messageInput.value = "";
  try {
    await api("/api/messages", {
      method: "POST",
      body: JSON.stringify({ channel: currentChannel, text }),
    });
    await loadMessages();
  } catch (error) {
    messageInput.value = text;
  }
});

async function initialize() {
  try {
    const data = await api("/api/me");
    await showChat(data.user);
  } catch {
    authView.hidden = false;
    chatView.hidden = true;
  }
}

initialize();
