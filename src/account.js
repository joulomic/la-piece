const TOKEN_KEY = "la-piece-token";

export function savedToken() {
  return localStorage.getItem(TOKEN_KEY) || "";
}

export function saveToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function api(path, options = {}) {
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

export function register(pseudo, password) {
  return api("/api/register", {
    method: "POST",
    body: JSON.stringify({ pseudo, password }),
  });
}

export function login(pseudo, password) {
  return api("/api/login", {
    method: "POST",
    body: JSON.stringify({ pseudo, password }),
  });
}

export function fetchMe() {
  return api("/api/me");
}

export function fetchSocial() {
  return api("/api/social");
}

export function sendInvite(pseudo) {
  return api("/api/invites", {
    method: "POST",
    body: JSON.stringify({ pseudo }),
  });
}

export function answerInvite(id, action) {
  return api(`/api/invites/${id}/${action}`, { method: "POST", body: "{}" });
}
