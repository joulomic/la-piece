import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(ROOT, "data");
const DATA_FILE = path.join(DATA_DIR, "store.json");
const PORT = 5199;

function emptyStore() {
  return { players: [], invites: [], friends: [] };
}

function readStore() {
  if (!fs.existsSync(DATA_FILE)) return emptyStore();
  return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
}

function writeStore(store) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2));
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 32).toString("hex");
  return { salt, hash };
}

function safeEqual(a, b) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function cleanPseudo(value) {
  return String(value || "").trim();
}

function pseudoKey(value) {
  return cleanPseudo(value).toLowerCase();
}

function validPseudo(value) {
  return /^[A-Za-z0-9_]{3,16}$/.test(value);
}

function validPassword(value) {
  return typeof value === "string" && value.length >= 4 && value.length <= 40;
}

function publicPlayer(player) {
  return { id: player.id, pseudo: player.pseudo };
}

function findByToken(store, token) {
  if (!token) return null;
  return store.players.find((player) => player.token === token) || null;
}

function friendPair(a, b) {
  return [a, b].sort().join(":");
}

function areFriends(store, a, b) {
  const key = friendPair(a, b);
  return store.friends.some((pair) => pair === key);
}

function send(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new Error("bad json"));
      }
    });
    req.on("error", reject);
  });
}

function tokenFrom(req) {
  const header = req.headers.authorization || "";
  return header.startsWith("Bearer ") ? header.slice(7) : "";
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://localhost");
  if (!url.pathname.startsWith("/api/")) {
    send(res, 404, { error: "Introuvable." });
    return;
  }

  try {
    const store = readStore();
    const body = req.method === "GET" ? {} : await readBody(req);
    const me = findByToken(store, tokenFrom(req));

    if (req.method === "POST" && url.pathname === "/api/register") {
      const pseudo = cleanPseudo(body.pseudo);
      const password = String(body.password || "");
      if (!validPseudo(pseudo)) {
        send(res, 400, { error: "Le pseudo doit avoir 3 à 16 lettres, chiffres ou _." });
        return;
      }
      if (!validPassword(password)) {
        send(res, 400, { error: "Le mot secret doit avoir au moins 4 caractères." });
        return;
      }
      if (store.players.some((player) => player.pseudoKey === pseudoKey(pseudo))) {
        send(res, 409, { error: "Ce pseudo est déjà pris." });
        return;
      }
      const secret = hashPassword(password);
      const player = {
        id: crypto.randomUUID(),
        pseudo,
        pseudoKey: pseudoKey(pseudo),
        salt: secret.salt,
        hash: secret.hash,
        token: crypto.randomBytes(24).toString("hex"),
      };
      store.players.push(player);
      writeStore(store);
      send(res, 200, { token: player.token, player: publicPlayer(player) });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/login") {
      const pseudo = cleanPseudo(body.pseudo);
      const password = String(body.password || "");
      const player = store.players.find((entry) => entry.pseudoKey === pseudoKey(pseudo));
      if (!player || !safeEqual(hashPassword(password, player.salt).hash, player.hash)) {
        send(res, 401, { error: "Pseudo ou mot secret incorrect." });
        return;
      }
      player.token = crypto.randomBytes(24).toString("hex");
      writeStore(store);
      send(res, 200, { token: player.token, player: publicPlayer(player) });
      return;
    }

    if (!me) {
      send(res, 401, { error: "Connecte-toi avec ton pseudo." });
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/me") {
      send(res, 200, { player: publicPlayer(me) });
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/social") {
      const incoming = store.invites
        .filter((invite) => invite.toId === me.id && invite.status === "pending")
        .map((invite) => ({
          id: invite.id,
          pseudo: store.players.find((player) => player.id === invite.fromId)?.pseudo || "?",
        }));
      const outgoing = store.invites
        .filter((invite) => invite.fromId === me.id && invite.status === "pending")
        .map((invite) => ({
          id: invite.id,
          pseudo: store.players.find((player) => player.id === invite.toId)?.pseudo || "?",
        }));
      const friends = store.friends
        .filter((pair) => pair.split(":").includes(me.id))
        .map((pair) => {
          const otherId = pair.split(":").find((id) => id !== me.id);
          return publicPlayer(store.players.find((player) => player.id === otherId) || { id: otherId, pseudo: "?" });
        });
      send(res, 200, { incoming, outgoing, friends });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/invites") {
      const target = store.players.find((player) => player.pseudoKey === pseudoKey(body.pseudo));
      if (!target) {
        send(res, 404, { error: "Ce pseudo n’existe pas." });
        return;
      }
      if (target.id === me.id) {
        send(res, 400, { error: "Tu ne peux pas t’inviter toi-même." });
        return;
      }
      if (areFriends(store, me.id, target.id)) {
        send(res, 409, { error: "Vous êtes déjà amis." });
        return;
      }
      const already = store.invites.find(
        (invite) =>
          invite.status === "pending" &&
          ((invite.fromId === me.id && invite.toId === target.id) ||
            (invite.fromId === target.id && invite.toId === me.id)),
      );
      if (already) {
        send(res, 409, { error: "Une invitation est déjà en cours." });
        return;
      }
      store.invites.push({
        id: crypto.randomUUID(),
        fromId: me.id,
        toId: target.id,
        status: "pending",
      });
      writeStore(store);
      send(res, 200, { ok: true });
      return;
    }

    const inviteMatch = url.pathname.match(/^\/api\/invites\/([^/]+)\/(accept|decline)$/);
    if (req.method === "POST" && inviteMatch) {
      const invite = store.invites.find((entry) => entry.id === inviteMatch[1]);
      if (!invite || invite.toId !== me.id || invite.status !== "pending") {
        send(res, 404, { error: "Invitation introuvable." });
        return;
      }
      if (inviteMatch[2] === "accept") {
        invite.status = "accepted";
        const key = friendPair(invite.fromId, invite.toId);
        if (!store.friends.includes(key)) store.friends.push(key);
      } else {
        invite.status = "declined";
      }
      writeStore(store);
      send(res, 200, { ok: true });
      return;
    }

    send(res, 404, { error: "Introuvable." });
  } catch {
    send(res, 400, { error: "Demande impossible." });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Pseudos prêts sur http://127.0.0.1:${PORT}`);
});
