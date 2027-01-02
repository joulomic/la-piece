const TOKEN_KEY = "la-piece-token";
const ONLINE_URL = "https://jgjnwzlayhrduamfmedt.supabase.co";
const ONLINE_KEY = "sb_publishable_YUqkY6G8rgSWhfpdtotnFg_BqD7KjMe";

let mode = "";

export function savedToken() {
  return localStorage.getItem(TOKEN_KEY) || "";
}

export function saveToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function localReady() {
  try {
    const response = await fetch("/api/me");
    return (response.headers.get("content-type") || "").includes("application/json");
  } catch {
    return false;
  }
}

async function onlineCall(name, payload) {
  let response;
  try {
    response = await fetch(`${ONLINE_URL}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: {
        apikey: ONLINE_KEY,
        Authorization: `Bearer ${ONLINE_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error("La base des pseudos n’est pas allumée.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.error) throw new Error(data.error || "Demande impossible.");
  return data;
}

async function onlineReady() {
  try {
    const data = await onlineCall("la_piece_ping", {});
    return Boolean(data.ok);
  } catch {
    return false;
  }
}

export async function accountsOnline() {
  if (await localReady()) {
    mode = "local";
    return true;
  }
  if (await onlineReady()) {
    mode = "online";
    return true;
  }
  mode = "";
  return false;
}

async function localApi(path, options = {}) {
  const headers = { "Content-Type": "application/json" };
  const token = savedToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(path, { ...options, headers });
  } catch {
    throw new Error("La base des pseudos n’est pas allumée.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Demande impossible.");
  return data;
}

async function ensureMode() {
  if (!mode) await accountsOnline();
  if (!mode) throw new Error("La base des pseudos n’est pas allumée.");
}

export async function register(pseudo, password) {
  await ensureMode();
  if (mode === "online") return onlineCall("la_piece_register", { p_pseudo: pseudo, p_password: password });
  return localApi("/api/register", {
    method: "POST",
    body: JSON.stringify({ pseudo, password }),
  });
}

export async function login(pseudo, password) {
  await ensureMode();
  if (mode === "online") return onlineCall("la_piece_login", { p_pseudo: pseudo, p_password: password });
  return localApi("/api/login", {
    method: "POST",
    body: JSON.stringify({ pseudo, password }),
  });
}

export async function fetchMe() {
  await ensureMode();
  if (mode === "online") return onlineCall("la_piece_me", { p_token: savedToken() });
  return localApi("/api/me");
}

export async function fetchSocial() {
  await ensureMode();
  if (mode === "online") return onlineCall("la_piece_social", { p_token: savedToken() });
  return localApi("/api/social");
}

export async function sendInvite(pseudo) {
  await ensureMode();
  if (mode === "online") return onlineCall("la_piece_invite", { p_token: savedToken(), p_pseudo: pseudo });
  return localApi("/api/invites", {
    method: "POST",
    body: JSON.stringify({ pseudo }),
  });
}

export async function answerInvite(id, action) {
  await ensureMode();
  if (mode === "online") {
    return onlineCall("la_piece_answer", { p_token: savedToken(), p_id: id, p_action: action });
  }
  return localApi(`/api/invites/${id}/${action}`, { method: "POST", body: "{}" });
}

export async function fetchDuo() {
  await ensureMode();
  if (mode === "online") return onlineCall("la_piece_duo_status", { p_token: savedToken() });
  return localApi("/api/duo");
}

export async function inviteDuo(pseudo) {
  await ensureMode();
  if (mode === "online") {
    return onlineCall("la_piece_duo_invite", { p_token: savedToken(), p_pseudo: pseudo });
  }
  return localApi("/api/duo/invite", {
    method: "POST",
    body: JSON.stringify({ pseudo }),
  });
}

export async function answerDuo(id, action) {
  await ensureMode();
  if (mode === "online") {
    return onlineCall("la_piece_duo_answer", { p_token: savedToken(), p_id: id, p_action: action });
  }
  return localApi(`/api/duo/invites/${id}/${action}`, { method: "POST", body: "{}" });
}

export async function syncDuo(player) {
  await ensureMode();
  if (mode === "online") {
    return onlineCall("la_piece_duo_sync", {
      p_token: savedToken(),
      p_x: player.x,
      p_y: player.y,
      p_facing: player.facing,
    });
  }
  return localApi("/api/duo/sync", {
    method: "POST",
    body: JSON.stringify(player),
  });
}

export async function sendDuoChat(text) {
  await ensureMode();
  if (mode === "online") {
    return onlineCall("la_piece_duo_chat", { p_token: savedToken(), p_text: text });
  }
  return localApi("/api/duo/chat", {
    method: "POST",
    body: JSON.stringify({ text }),
  });
}

export async function submitDuoCode(code) {
  await ensureMode();
  if (mode === "online") {
    return onlineCall("la_piece_duo_submit", { p_token: savedToken(), p_code: code });
  }
  return localApi("/api/duo/submit", {
    method: "POST",
    body: JSON.stringify({ code }),
  });
}

export async function leaveDuo() {
  await ensureMode();
  if (mode === "online") return onlineCall("la_piece_duo_leave", { p_token: savedToken() });
  return localApi("/api/duo/leave", { method: "POST", body: "{}" });
}
