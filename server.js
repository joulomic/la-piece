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
  return { players: [], invites: [], friends: [], duoInvites: [], duoSessions: [] };
}

function readStore() {
  if (!fs.existsSync(DATA_FILE)) return emptyStore();
  const store = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  store.duoInvites ||= [];
  store.duoSessions ||= [];
  return store;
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

const DUO_LEVELS = 4;

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function duoCode() {
  return String(randomInt(1000, 9999));
}

function duoLetters() {
  return Array.from({ length: 4 }, () => String.fromCharCode(65 + randomInt(0, 8)));
}

function letterCode(letters) {
  return letters.map((letter) => String(letter.charCodeAt(0) - 64)).join("");
}

function duoSide(board, bookLetters, bookText, code) {
  return { board, bookLetters, bookText, code };
}

function makeDuoLevels() {
  const codeA1 = duoCode();
  const codeB1 = duoCode();
  const lettersA = duoLetters();
  const lettersB = duoLetters();
  const shownA = duoCode();
  const shownB = duoCode();
  const leftA = randomInt(12, 41);
  const rightA = randomInt(11, 38);
  const leftB = randomInt(12, 41);
  const rightB = randomInt(11, 38);
  const swap = "Ton livre a le code de ton ami. Le tien est dans son livre. Dites-vous les codes dans le chat.";
  const lettersBoard = "Les lettres de ton livre sont pour ton ami. A=1, B=2, C=3. Dis-lui le code dans le chat.";
  const reverseBoard = "Le nombre de ton livre est pour ton ami. Il faut le lire à l’envers.";
  const addBoard = "L’addition de ton livre est pour ton ami. Ajoute des zéros si le résultat a moins de 4 chiffres.";

  return [
    {
      a: duoSide(swap, "", codeB1, codeA1),
      b: duoSide(swap, "", codeA1, codeB1),
    },
    {
      a: duoSide(lettersBoard, lettersA.join(" "), "", letterCode(lettersB)),
      b: duoSide(lettersBoard, lettersB.join(" "), "", letterCode(lettersA)),
    },
    {
      a: duoSide(reverseBoard, "", shownA, shownB.split("").reverse().join("")),
      b: duoSide(reverseBoard, "", shownB, shownA.split("").reverse().join("")),
    },
    {
      a: duoSide(addBoard, "", `${leftA} + ${rightA}`, String(leftB + rightB).padStart(4, "0")),
      b: duoSide(addBoard, "", `${leftB} + ${rightB}`, String(leftA + rightA).padStart(4, "0")),
    },
  ];
}

function freshDuoState() {
  return { x: 240, y: 250, facing: "up", doorOpen: false, seenAt: Date.now() };
}

function currentDuo(store, playerId) {
  return (
    [...store.duoSessions]
      .reverse()
      .find(
        (session) =>
          (session.hostId === playerId && !session.hostLeft) ||
          (session.guestId === playerId && !session.guestLeft),
      ) || null
  );
}

function playingDuo(store, playerId) {
  const session = currentDuo(store, playerId);
  return session && session.status === "playing" ? session : null;
}

function duoView(store, session, me) {
  const host = session.hostId === me.id;
  const mine = host ? session.host : session.guest;
  const friend = host ? session.guest : session.host;
  const friendId = host ? session.guestId : session.hostId;
  const side = host ? "a" : "b";
  const puzzle = session.levels[session.level - 1][side];
  const friendPlayer = store.players.find((player) => player.id === friendId);
  return {
    id: session.id,
    status: session.status,
    level: session.level,
    friendPseudo: friendPlayer?.pseudo || "ami",
    friend: {
      x: friend.x,
      y: friend.y,
      facing: friend.facing,
      doorOpen: friend.doorOpen,
      online: Date.now() - friend.seenAt < 12000,
    },
    doorOpen: mine.doorOpen,
    puzzle: {
      board: puzzle.board,
      bookLetters: puzzle.bookLetters,
      bookText: puzzle.bookText,
    },
    messages: session.messages.map((message) => ({
      id: message.id,
      pseudo: message.pseudo,
      text: message.text,
      mine: message.fromId === me.id,
    })),
    waiting: mine.doorOpen && !friend.doorOpen,
    finished: session.status === "done",
  };
}

function duoStatus(store, me) {
  const session = currentDuo(store, me.id);
  if (session) {
    const mine = session.hostId === me.id ? session.host : session.guest;
    mine.seenAt = Date.now();
  }
  return {
    incoming: store.duoInvites
      .filter((invite) => invite.toId === me.id && invite.status === "pending")
      .map((invite) => ({
        id: invite.id,
        pseudo: store.players.find((player) => player.id === invite.fromId)?.pseudo || "?",
      })),
    outgoing: store.duoInvites
      .filter((invite) => invite.fromId === me.id && invite.status === "pending")
      .map((invite) => ({
        id: invite.id,
        pseudo: store.players.find((player) => player.id === invite.toId)?.pseudo || "?",
      })),
    session: session ? duoView(store, session, me) : null,
  };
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

    if (req.method === "GET" && url.pathname === "/api/duo") {
      const payload = duoStatus(store, me);
      writeStore(store);
      send(res, 200, payload);
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/duo/invite") {
      const target = store.players.find((player) => player.pseudoKey === pseudoKey(body.pseudo));
      if (!target) {
        send(res, 404, { error: "Ce pseudo n’existe pas." });
        return;
      }
      if (target.id === me.id) {
        send(res, 400, { error: "Tu ne peux pas jouer avec toi-même." });
        return;
      }
      if (!areFriends(store, me.id, target.id)) {
        send(res, 403, { error: "Vous devez d’abord être amis." });
        return;
      }
      if (playingDuo(store, me.id) || playingDuo(store, target.id)) {
        send(res, 409, { error: "Une partie duo est déjà en cours." });
        return;
      }
      const already = store.duoInvites.find(
        (invite) =>
          invite.status === "pending" &&
          ((invite.fromId === me.id && invite.toId === target.id) ||
            (invite.fromId === target.id && invite.toId === me.id)),
      );
      if (already) {
        send(res, 409, { error: "Une invitation duo est déjà en cours." });
        return;
      }
      store.duoInvites.push({
        id: crypto.randomUUID(),
        fromId: me.id,
        toId: target.id,
        status: "pending",
      });
      writeStore(store);
      send(res, 200, duoStatus(store, me));
      return;
    }

    const duoAnswer = url.pathname.match(/^\/api\/duo\/invites\/([^/]+)\/(accept|decline)$/);
    if (req.method === "POST" && duoAnswer) {
      const invite = store.duoInvites.find((entry) => entry.id === duoAnswer[1]);
      if (!invite || invite.toId !== me.id || invite.status !== "pending") {
        send(res, 404, { error: "Invitation introuvable." });
        return;
      }
      if (duoAnswer[2] === "decline") {
        invite.status = "declined";
        writeStore(store);
        send(res, 200, duoStatus(store, me));
        return;
      }
      if (playingDuo(store, me.id) || playingDuo(store, invite.fromId)) {
        send(res, 409, { error: "Une partie duo est déjà en cours." });
        return;
      }
      invite.status = "accepted";
      store.duoSessions.push({
        id: crypto.randomUUID(),
        hostId: invite.fromId,
        guestId: invite.toId,
        status: "playing",
        level: 1,
        levels: makeDuoLevels(),
        host: freshDuoState(),
        guest: freshDuoState(),
        hostLeft: false,
        guestLeft: false,
        messages: [],
      });
      writeStore(store);
      send(res, 200, duoStatus(store, me));
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/duo/sync") {
      const session = playingDuo(store, me.id);
      if (session) {
        const mine = session.hostId === me.id ? session.host : session.guest;
        mine.x = Math.max(40, Math.min(440, Number(body.x) || mine.x));
        mine.y = Math.max(40, Math.min(380, Number(body.y) || mine.y));
        mine.facing = ["up", "down", "left", "right"].includes(body.facing) ? body.facing : mine.facing;
        mine.seenAt = Date.now();
      }
      const payload = duoStatus(store, me);
      writeStore(store);
      send(res, 200, payload);
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/duo/chat") {
      const session = playingDuo(store, me.id);
      if (!session) {
        send(res, 404, { error: "Pas de partie duo." });
        return;
      }
      const text = String(body.text || "").replace(/\s+/g, " ").trim().slice(0, 80);
      if (!text) {
        send(res, 400, { error: "Écris un message." });
        return;
      }
      session.messages.push({
        id: crypto.randomUUID(),
        fromId: me.id,
        pseudo: me.pseudo,
        text,
        at: Date.now(),
      });
      session.messages = session.messages.slice(-40);
      writeStore(store);
      send(res, 200, duoStatus(store, me));
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/duo/submit") {
      const session = playingDuo(store, me.id);
      if (!session) {
        send(res, 404, { error: "Pas de partie duo." });
        return;
      }
      const side = session.hostId === me.id ? "a" : "b";
      const expected = session.levels[session.level - 1][side].code;
      if (String(body.code || "") !== expected) {
        send(res, 200, { correct: false, statusInfo: duoStatus(store, me) });
        return;
      }
      const mine = session.hostId === me.id ? session.host : session.guest;
      mine.doorOpen = true;
      mine.seenAt = Date.now();
      if (session.host.doorOpen && session.guest.doorOpen) {
        if (session.level >= DUO_LEVELS) {
          session.status = "done";
        } else {
          session.level += 1;
          session.host = freshDuoState();
          session.guest = freshDuoState();
        }
      }
      writeStore(store);
      send(res, 200, { correct: true, statusInfo: duoStatus(store, me) });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/duo/leave") {
      const session = currentDuo(store, me.id);
      if (session) {
        if (session.hostId === me.id) session.hostLeft = true;
        else session.guestLeft = true;
        if (session.status === "playing") session.status = "left";
      }
      for (const invite of store.duoInvites) {
        if (invite.status === "pending" && (invite.fromId === me.id || invite.toId === me.id)) {
          invite.status = "declined";
        }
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
