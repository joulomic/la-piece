import {
  accountsOnline,
  answerDuo,
  answerInvite,
  fetchDuo,
  fetchMe,
  fetchSocial,
  inviteDuo,
  leaveDuo,
  login,
  register,
  saveToken,
  savedToken,
  sendDuoChat,
  sendInvite,
  submitDuoCode,
  syncDuo,
} from "./account.js";
import {
  disposeRoom3D,
  drawRoom3D,
  mountRoom3D,
  pickRoom3D,
  resizeRoom3D,
} from "./room3d.js";

const ALPHABET_HELP = [
  "A=1  B=2  C=3",
  "D=4  E=5  F=6",
  "G=7  H=8  I=9",
].join("\n");

const LAST_LEVEL = 12;
const DUO_LEVELS = 4;
const ROOM = { w: 480, h: 420 };
const PLAYER_RADIUS = 14;
const INTERACT_RANGE = 52;

const state = {
  screen: "account",
  accountsOnline: true,
  pseudo: "",
  accountMode: "create",
  accountMessage: "",
  social: { incoming: [], outgoing: [], friends: [] },
  invitePseudo: "",
  duo: null,
  duoLobby: { incoming: [], outgoing: [], session: null },
  chatDraft: "",
  duoBusy: false,
  lastDuoSync: 0,
  duoWatch: 0,
  botGame: null,
  level: 1,
  hearts: 3,
  overlay: null,
  typed: "",
  feedback: "",
  soundOn: true,
  secretBookRead: false,
  notes: "",
  puzzle: null,
  player: { x: 240, y: 250, facing: "up", vx: 0, vy: 0 },
  keys: new Set(),
  stick: { x: 0, y: 0 },
  heldMove: { dx: 0, dy: 0 },
  wishWorld: { dx: 0, dy: 0 },
  target: null,
  nearby: null,
  doorOpen: false,
  doorSwing: 0,
  cutscene: null,
  fade: 0,
  lastTick: 0,
  loopId: 0,
  view: "follow",
  yaw: 0,
  pitch: -0.18,
  facingAngle: 0,
  walkPhase: 0,
  walkAmount: 0,
};

const app = document.querySelector("#app");

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function makeLevel1Puzzle() {
  const code = String(randomInt(1000, 9999));
  return {
    board: "Qu’y a-t-il de marqué dans le livre ?",
    bookLetters: "",
    bookText: code,
    code,
  };
}

function makeLevel2Puzzle() {
  const letters = Array.from({ length: 4 }, () =>
    String.fromCharCode(65 + randomInt(0, 8)),
  );
  const code = letters.map((letter) => String(letter.charCodeAt(0) - 64)).join("");
  return {
    board: "Déchiffre, si tu peux.",
    bookLetters: letters.join(" "),
    bookText: "",
    secretIntro: "Chaque lettre cache sa place dans l’alphabet.",
    secretHelp: true,
    code,
  };
}

function makeLevel3Puzzle() {
  const shown = String(randomInt(1000, 9999));
  const code = shown.split("").reverse().join("");
  return {
    board: "Lis à l’envers.",
    bookLetters: "",
    bookText: shown,
    code,
  };
}

function makeLevel4Puzzle() {
  const left = randomInt(12, 48);
  const right = randomInt(11, 47);
  const sum = left + right;
  const code = String(sum).padStart(4, "0");
  return {
    board: "Additionne. Si le résultat a moins de 4 chiffres, ajoute des zéros devant.",
    bookLetters: "",
    bookText: `${left} + ${right}`,
    code,
  };
}

function makeLevel5Puzzle() {
  const numbers = Array.from({ length: 4 }, () => randomInt(1, 9));
  const [keys, books, doors, windows] = numbers;
  return {
    board: "Les nombres, dans l’ordre.",
    bookLetters: "",
    bookText: `Dans cette pièce, il y a ${keys} clés, ${books} livres, ${doors} portes et ${windows} fenêtres.`,
    bookMode: "text",
    code: numbers.join(""),
  };
}

function makeLevel6Puzzle() {
  let digits = [];
  do {
    digits = Array.from({ length: 4 }, () => String(randomInt(0, 9)));
  } while (digits.join("") === [...digits].sort().join("") || new Set(digits).size < 4);

  return {
    board: "Du plus petit au plus grand.",
    bookLetters: "",
    bookText: digits.join(" "),
    code: [...digits].sort().join(""),
  };
}

function randomLetters() {
  return Array.from({ length: 4 }, () =>
    String.fromCharCode(65 + randomInt(0, 8)),
  );
}

function lettersToCode(letters) {
  return letters.map((letter) => String(letter.charCodeAt(0) - 64)).join("");
}

function makeLevel7Puzzle() {
  const letters = randomLetters();
  return {
    board: "Déchiffre, si tu peux.",
    bookLetters: letters.join(" "),
    bookText: "",
    secretIntro: "A=1. Ensuite, chaque lettre avance de 1.",
    secretHelp: false,
    code: lettersToCode(letters),
  };
}

function makeLevel8Puzzle() {
  const digits = Array.from({ length: 4 }, () => randomInt(0, 4) * 2);
  return {
    board: "Chaque chiffre devient sa moitié.",
    bookLetters: "",
    bookText: digits.join(""),
    code: digits.map((digit) => String(digit / 2)).join(""),
  };
}

function makeLevel9Puzzle() {
  const shown = Array.from({ length: 4 }, () => randomInt(1, 9)).join("");
  const code = shown
    .split("")
    .map((digit) => String(Number(digit) - 1))
    .join("");
  return {
    board: "Le code est dans le livre.",
    bookLetters: "",
    bookText: shown,
    bookNote: "Sauf que tout est faux. Enlève 1 à chaque chiffre.",
    code,
  };
}

function makeLevel10Puzzle() {
  const rest = Array.from({ length: 3 }, () => String(randomInt(0, 9)));
  return {
    board: "Le premier chiffre est le nombre de livres dans la pièce.",
    bookLetters: "",
    bookText: `? ${rest.join(" ")}`,
    bookNote: "Le ? est le nombre de livres.",
    secretIntro: "Je suis un livre de cette pièce.",
    secretHelp: false,
    code: `2${rest.join("")}`,
  };
}

function makeLevel11Puzzle() {
  const start = randomInt(0, 3);
  const digits = [start, start + 2, start + 4, start + 6].map(String);
  const hole = randomInt(0, 3);
  const shown = digits.map((digit, index) => (index === hole ? "_" : digit));
  return {
    board: "Chaque nombre ajoute 2.",
    bookLetters: "",
    bookText: shown.join(" "),
    code: digits.join(""),
  };
}

function makeLevel12Puzzle() {
  const letters = randomLetters();
  const decoded = lettersToCode(letters);
  return {
    board: "Déchiffre, puis lis à l’envers.",
    bookLetters: letters.join(" "),
    bookText: "",
    secretIntro: "Chaque lettre cache sa place dans l’alphabet.",
    secretHelp: true,
    code: decoded.split("").reverse().join(""),
  };
}

function makePuzzle(level) {
  if (level === 1) return makeLevel1Puzzle();
  if (level === 2) return makeLevel2Puzzle();
  if (level === 3) return makeLevel3Puzzle();
  if (level === 4) return makeLevel4Puzzle();
  if (level === 5) return makeLevel5Puzzle();
  if (level === 6) return makeLevel6Puzzle();
  if (level === 7) return makeLevel7Puzzle();
  if (level === 8) return makeLevel8Puzzle();
  if (level === 9) return makeLevel9Puzzle();
  if (level === 10) return makeLevel10Puzzle();
  if (level === 11) return makeLevel11Puzzle();
  return makeLevel12Puzzle();
}

function objectsForLevel() {
  const items = [
    { id: "board", label: "Tableau", x: 130, y: 46, w: 220, h: 64 },
    { id: "book", label: "Livre", x: 72, y: 230, w: 36, h: 52 },
    { id: "lock", label: "Cadenas", x: 372, y: 300, w: 50, h: 58 },
    { id: "door", label: "Porte", x: 208, y: 368, w: 64, h: 52 },
  ];

  if (!state.duo && [2, 7, 10, 12].includes(state.level)) {
    if (state.secretBookRead) {
      items.push({ id: "secret-book", label: "Vieux livre", x: 200, y: 300, w: 36, h: 52 });
    } else {
      items.push({ id: "secret-book", label: "Livre un peu caché", x: 358, y: 52, w: 26, h: 46 });
    }
  }

  return items;
}

function startLevel(level, arrive = false) {
  stopLoop();
  state.screen = "play";
  state.level = level;
  state.hearts = 3;
  state.overlay = null;
  state.typed = "";
  state.feedback = "";
  state.secretBookRead = false;
  state.notes = "";
  state.puzzle = state.duo?.puzzle || makePuzzle(level);
  state.player = arrive
    ? { x: 240, y: 348, facing: "up", vx: 0, vy: 0 }
    : { x: 240, y: 250, facing: "up", vx: 0, vy: 0 };
  state.keys.clear();
  state.stick = { x: 0, y: 0 };
  state.heldMove = { dx: 0, dy: 0 };
  state.wishWorld = { dx: 0, dy: 0 };
  state.target = null;
  state.nearby = null;
  state.doorOpen = arrive;
  state.doorSwing = arrive ? 1 : 0;
  state.cutscene = arrive ? { kind: "arrive", phase: "in", t: 0 } : null;
  state.fade = arrive ? 1 : 0;
  state.lastTick = 0;
  state.yaw = 0;
  state.facingAngle = 0;
  state.walkPhase = 0;
  state.walkAmount = 0;
  state.pitch = state.view === "eyes" ? 0 : -0.18;
  render();
}

function playDoorSound() {
  if (!state.soundOn) return;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  const ctx = new AudioContextClass();
  const now = ctx.currentTime;

  const creak = ctx.createOscillator();
  const creakGain = ctx.createGain();
  creak.type = "sawtooth";
  creak.frequency.setValueAtTime(180, now);
  creak.frequency.exponentialRampToValueAtTime(90, now + 0.35);
  creakGain.gain.setValueAtTime(0.0001, now);
  creakGain.gain.exponentialRampToValueAtTime(0.08, now + 0.04);
  creakGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
  creak.connect(creakGain).connect(ctx.destination);
  creak.start(now);
  creak.stop(now + 0.42);

  const thud = ctx.createOscillator();
  const thudGain = ctx.createGain();
  thud.type = "triangle";
  thud.frequency.setValueAtTime(110, now + 0.28);
  thudGain.gain.setValueAtTime(0.0001, now + 0.28);
  thudGain.gain.exponentialRampToValueAtTime(0.12, now + 0.32);
  thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
  thud.connect(thudGain).connect(ctx.destination);
  thud.start(now + 0.28);
  thud.stop(now + 0.72);
}

function updateLockDisplay() {
  const display = document.querySelector(".code-display");
  const feedback = document.querySelector(".feedback");
  if (display) display.textContent = state.typed.padEnd(4, "·");
  if (feedback) feedback.textContent = state.feedback;
}

function heartsLabel() {
  return "♥".repeat(state.hearts) + "♡".repeat(3 - state.hearts);
}

function openOverlay(name) {
  state.overlay = name;
  state.feedback = "";
  state.target = null;
  if (name !== "lock") state.typed = "";
  syncOverlay();
}

function closeOverlay() {
  const notes = document.querySelector(".notes");
  if (notes) state.notes = notes.value;
  state.overlay = null;
  state.typed = "";
  state.feedback = "";
  syncOverlay();
}

async function submitCode() {
  if (state.typed.length < 4) {
    state.feedback = "Le code a 4 chiffres.";
    syncOverlay();
    return;
  }

  if (state.duo?.bot) {
    const expected = state.botGame.levels[state.level - 1].a.code;
    if (state.typed !== expected) {
      missCode();
      return;
    }
    state.overlay = null;
    state.doorOpen = true;
    state.doorSwing = 1;
    state.duo.doorOpen = true;
    playDoorSound();
    syncOverlay();
    updateHud();
    maybeFinishBotLevel();
    updatePrompt();
    return;
  }

  if (state.duo) {
    try {
      const result = await submitDuoCode(state.typed);
      if (!result.correct) {
        missCode();
        return;
      }
      applyDuoPayload(result.statusInfo);
      state.overlay = null;
      state.doorOpen = true;
      state.doorSwing = 1;
      playDoorSound();
      syncOverlay();
      updateHud();
      if (state.duo?.finished) {
        showDuoEnd();
        return;
      }
      if (state.duo && state.duo.level !== state.level) {
        state.duo.puzzle = result.statusInfo.session.puzzle;
        startLevel(state.duo.level, true);
        return;
      }
      updatePrompt();
    } catch (error) {
      state.feedback = error.message;
      syncOverlay();
    }
    return;
  }

  if (state.typed === state.puzzle.code) {
    beginExitCutscene();
    updateHud();
    return;
  }

  missCode();
}

function missCode() {

  state.hearts -= 1;
  state.typed = "";
  updateHud();
  if (state.hearts <= 0) {
    state.feedback = state.duo
      ? "Plus de cœurs. Tu peux réessayer."
      : "Plus de cœurs. On recommence cette pièce.";
    syncOverlay();
    window.setTimeout(() => {
      if (state.duo) {
        state.hearts = 3;
        state.typed = "";
        state.feedback = "";
        updateHud();
        syncOverlay();
        return;
      }
      startLevel(state.level);
    }, 1100);
    return;
  }

  state.feedback = "Ce n’est pas le bon code.";
  syncOverlay();
}

function goNext() {
  if (state.duo) {
    if (state.duo.finished || state.level >= DUO_LEVELS) {
      showDuoEnd();
      return;
    }
    startLevel(state.duo.level, true);
    return;
  }
  if (state.level < LAST_LEVEL) {
    startLevel(state.level + 1, true);
    return;
  }
  stopLoop();
  state.screen = "end";
  state.overlay = null;
  state.cutscene = null;
  state.fade = 0;
  render();
}

function beginExitCutscene() {
  state.overlay = null;
  state.doorOpen = true;
  state.doorSwing = 0;
  state.fade = 0;
  state.cutscene = {
    kind: "exit",
    phase: "open",
    t: 0,
  };
  state.keys.clear();
  state.stick = { x: 0, y: 0 };
  state.target = null;
  state.nearby = null;
  playDoorSound();
  syncOverlay();
  syncCutsceneUi();
  updatePrompt();
}

function faceToward(x, y) {
  const dx = x - state.player.x;
  const dy = y - state.player.y;
  if (Math.hypot(dx, dy) < 1) return;
  const face = Math.atan2(dx, -dy);
  state.facingAngle = face;
  state.yaw = face;
  state.player.facing = faceFromMove(dx, dy);
}

function moveCutscenePlayer(tx, ty, speed, dt) {
  const dx = tx - state.player.x;
  const dy = ty - state.player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 2) {
    state.player.x = tx;
    state.player.y = ty;
    state.walkAmount = Math.max(0, state.walkAmount - dt * 3);
    return true;
  }
  const step = Math.min(dist, speed * dt);
  state.player.x += (dx / dist) * step;
  state.player.y += (dy / dist) * step;
  state.walkAmount = 1;
  state.walkPhase += dt * 10;
  faceToward(tx, ty);
  return false;
}

function finishExitCutscene() {
  state.cutscene = null;
  state.fade = 0;
  goNext();
}

function finishArriveCutscene() {
  state.cutscene = null;
  state.fade = 0;
  state.doorOpen = false;
  state.doorSwing = 0;
  state.walkAmount = 0;
  state.yaw = 0;
  state.facingAngle = 0;
  syncCutsceneUi();
  updatePrompt();
}

function skipCutscene() {
  if (!state.cutscene) return;
  if (state.cutscene.kind === "exit") finishExitCutscene();
  else finishArriveCutscene();
}

function updateCutscene(dt) {
  const cut = state.cutscene;
  if (!cut) return;
  cut.t += dt;

  if (cut.kind === "exit") {
    if (cut.phase === "open") {
      state.doorSwing = Math.min(1, cut.t / 0.9);
      faceToward(240, 368);
      state.walkAmount = 0;
      if (cut.t >= 1.15) {
        cut.phase = "walk";
        cut.t = 0;
      }
    } else if (cut.phase === "walk") {
      if (moveCutscenePlayer(240, 358, 78, dt)) {
        cut.phase = "through";
        cut.t = 0;
      }
    } else if (cut.phase === "through") {
      moveCutscenePlayer(240, 366, 42, dt);
      state.fade = Math.min(1, Math.max(0, (cut.t - 0.25) / 0.7));
      if (cut.t >= 1.05) finishExitCutscene();
    }
  } else if (cut.phase === "in") {
    state.fade = Math.max(0, 1 - cut.t / 0.45);
    faceToward(240, 286);
    moveCutscenePlayer(240, 286, 72, dt);
    if (cut.t >= 1.35) {
      cut.phase = "close";
      cut.t = 0;
    }
  } else if (cut.phase === "close") {
    state.fade = 0;
    state.doorSwing = Math.max(0, 1 - cut.t / 0.5);
    state.walkAmount = Math.max(0, state.walkAmount - dt * 3);
    if (cut.t >= 0.55) finishArriveCutscene();
  }

  syncCutsceneUi();
}

function cutsceneCaption() {
  if (!state.cutscene) return "";
  if (state.cutscene.kind === "arrive") return `Niveau ${state.level}`;
  if (state.cutscene.phase === "open") return "Bravo. La porte s’ouvre.";
  if (state.level >= LAST_LEVEL) return "Tu sors de la dernière pièce.";
  return "Tu passes à la porte suivante.";
}

function syncCutsceneUi() {
  const fade = document.querySelector(".cutscene-fade");
  const box = document.querySelector(".cutscene");
  const caption = document.querySelector(".cutscene-caption");
  const shell = document.querySelector(".shell");
  if (fade) fade.style.opacity = String(state.fade || 0);
  if (shell) shell.classList.toggle("cutscene-on", Boolean(state.cutscene));
  if (!box || !caption) return;
  box.hidden = !state.cutscene;
  caption.textContent = cutsceneCaption();
}

function tryInteract(id) {
  const item = objectsForLevel().find((object) => object.id === id);
  if (!item) return;
  if (!isNear(item)) {
    state.feedback = "Approche-toi de cet objet.";
    updatePrompt();
    return;
  }
  if (id === "secret-book") state.secretBookRead = true;
  openOverlay(id === "secret-book" ? "secret-book" : id);
}

function isNear(item) {
  const cx = item.x + item.w / 2;
  const cy = item.y + item.h / 2;
  const dx = state.player.x - cx;
  const dy = state.player.y - cy;
  return Math.hypot(dx, dy) <= INTERACT_RANGE + Math.max(item.w, item.h) / 2;
}

function blocked(x, y) {
  const margin = 36;
  if (x < margin + PLAYER_RADIUS || x > ROOM.w - margin - PLAYER_RADIUS) return true;
  if (y < margin + PLAYER_RADIUS || y > ROOM.h - margin - PLAYER_RADIUS) return true;

  return objectsForLevel().some((item) => {
    if (item.id === "door") return false;
    const pad = 6;
    return (
      x + PLAYER_RADIUS > item.x - pad &&
      x - PLAYER_RADIUS < item.x + item.w + pad &&
      y + PLAYER_RADIUS > item.y - pad &&
      y - PLAYER_RADIUS < item.y + item.h + pad
    );
  });
}

function angleDiff(from, to) {
  let diff = to - from;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function turnToward(current, target, amount) {
  const diff = angleDiff(current, target);
  if (Math.abs(diff) <= amount) return target;
  return current + Math.sign(diff) * amount;
}

function faceFromMove(dx, dy) {
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? "right" : "left";
  return dy > 0 ? "down" : "up";
}

function updateMotion() {
  const move = currentMove();
  const maxSpeed = 2.35;
  let wishX = 0;
  let wishY = 0;
  if (move.dx || move.dy) {
    const length = Math.hypot(move.dx, move.dy) || 1;
    wishX = (move.dx / length) * maxSpeed;
    wishY = (move.dy / length) * maxSpeed;
  }

  const blend = move.dx || move.dy ? 0.22 : 0.16;
  state.player.vx += (wishX - state.player.vx) * blend;
  state.player.vy += (wishY - state.player.vy) * blend;
  if (Math.hypot(state.player.vx, state.player.vy) < 0.05) {
    state.player.vx = 0;
    state.player.vy = 0;
  }

  const nextX = state.player.x + state.player.vx;
  const nextY = state.player.y + state.player.vy;
  if (!blocked(nextX, state.player.y)) state.player.x = nextX;
  else state.player.vx = 0;
  if (!blocked(state.player.x, nextY)) state.player.y = nextY;
  else state.player.vy = 0;

  const speed = Math.hypot(state.player.vx, state.player.vy);
  state.walkAmount += ((speed > 0.08 ? speed / maxSpeed : 0) - state.walkAmount) * 0.18;
  if (speed > 0.12) {
    state.walkPhase += 0.16 + speed * 0.07;
    state.player.facing = faceFromMove(state.player.vx, state.player.vy);
    const face = Math.atan2(state.player.vx, -state.player.vy);
    state.facingAngle = turnToward(state.facingAngle, face, 0.16);
  }

  if (state.view !== "flat" && speed > 0.12) {
    state.yaw = turnToward(state.yaw, state.facingAngle, 0.12);
  }
}

function currentMove() {
  let dx = 0;
  let dy = 0;
  if (state.keys.has("ArrowLeft") || state.keys.has("a") || state.keys.has("q")) dx -= 1;
  if (state.keys.has("ArrowRight") || state.keys.has("d")) dx += 1;
  if (state.keys.has("ArrowUp") || state.keys.has("w") || state.keys.has("z")) dy -= 1;
  if (state.keys.has("ArrowDown") || state.keys.has("s")) dy += 1;
  dx += state.stick.x;
  dy += state.stick.y;

  if (dx || dy) {
    state.target = null;
    if (dx !== state.heldMove.dx || dy !== state.heldMove.dy) {
      state.heldMove = { dx, dy };
      if (state.view === "flat") {
        state.wishWorld = { dx, dy };
      } else {
        const forward = -dy;
        const lookX = Math.sin(state.yaw);
        const lookZ = -Math.cos(state.yaw);
        const rightX = Math.cos(state.yaw);
        const rightZ = Math.sin(state.yaw);
        state.wishWorld = {
          dx: lookX * forward + rightX * dx,
          dy: lookZ * forward + rightZ * dx,
        };
      }
    }
    return state.wishWorld;
  }

  state.heldMove = { dx: 0, dy: 0 };

  if (state.target) {
    const tx = state.target.x - state.player.x;
    const ty = state.target.y - state.player.y;
    if (Math.hypot(tx, ty) < 6) {
      state.target = null;
      return { dx: 0, dy: 0 };
    }
    return { dx: tx, dy: ty };
  }

  return { dx: 0, dy: 0 };
}

function updateNearby() {
  const nearbyItems = objectsForLevel().filter((item) => isNear(item));
  nearbyItems.sort((a, b) => {
    const dist = (item) =>
      Math.hypot(
        state.player.x - (item.x + item.w / 2),
        state.player.y - (item.y + item.h / 2),
      );
    return dist(a) - dist(b);
  });
  state.nearby = nearbyItems[0] || null;
  updatePrompt();
}

function updatePrompt() {
  const prompt = document.querySelector(".prompt");
  if (!prompt) return;
  if (state.overlay || state.cutscene) {
    prompt.style.visibility = "hidden";
    return;
  }
  prompt.style.visibility = "visible";
  if (state.duo && state.doorOpen) {
    prompt.textContent = state.duo.friend?.doorOpen
      ? "Les deux portes sont ouvertes."
      : "Ta porte est ouverte. Attends ton ami.";
  } else if (state.nearby) {
    prompt.textContent = `Appuie sur Regarder pour : ${state.nearby.label}`;
  } else if (state.feedback === "Approche-toi de cet objet.") {
    prompt.textContent = "Approche-toi de l’objet pour l’utiliser.";
  } else if (state.duo?.bot) {
    prompt.textContent = "Le bot va te dire ton code. Toi, envoie-lui le code de ton livre.";
  } else if (state.duo) {
    prompt.textContent = "Ton livre aide ton ami. Demande-lui ton code dans le chat.";
  } else {
    prompt.textContent = "Marche dans la pièce. Approche-toi d’un objet pour le regarder.";
  }
}

function updateHud() {
  const hearts = document.querySelector(".hearts");
  const level = document.querySelector(".level-label");
  if (hearts) {
    hearts.textContent = heartsLabel();
    hearts.setAttribute("aria-label", `${state.hearts} cœurs`);
  }
  if (level) level.textContent = `Niveau ${state.level}`;
}

function viewTransform(canvas) {
  const scale = Math.min(canvas.width / ROOM.w, canvas.height / ROOM.h);
  const ox = (canvas.width - ROOM.w * scale) / 2;
  const oy = (canvas.height - ROOM.h * scale) / 2;
  return { scale, ox, oy };
}

function drawRoom(canvas) {
  const ctx = canvas.getContext("2d");
  const view = viewTransform(canvas);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(view.ox, view.oy);
  ctx.scale(view.scale, view.scale);

  ctx.fillStyle = "#6d4326";
  ctx.fillRect(0, 0, ROOM.w, ROOM.h);
  ctx.fillStyle = "#e6d3b4";
  ctx.fillRect(28, 28, ROOM.w - 56, ROOM.h - 56);

  ctx.fillStyle = "rgba(168, 122, 78, 0.12)";
  for (let x = 40; x < ROOM.w - 40; x += 18) {
    ctx.fillRect(x, 32, 7, ROOM.h - 64);
  }

  ctx.fillStyle = "#8a5630";
  ctx.fillRect(36, 36, ROOM.w - 72, ROOM.h - 72);
  ctx.strokeStyle = "rgba(50, 28, 12, 0.28)";
  ctx.lineWidth = 2;
  for (let y = 48; y < ROOM.h - 48; y += 22) {
    ctx.beginPath();
    ctx.moveTo(40, y);
    ctx.lineTo(ROOM.w - 40, y);
    ctx.stroke();
  }

  ctx.fillStyle = "#8d3f38";
  ctx.fillRect(ROOM.w / 2 - 78, ROOM.h / 2 - 48, 156, 96);
  ctx.strokeStyle = "#e8c98a";
  ctx.lineWidth = 5;
  ctx.strokeRect(ROOM.w / 2 - 70, ROOM.h / 2 - 40, 140, 80);
  ctx.fillStyle = "#c45a4a";
  ctx.beginPath();
  ctx.moveTo(ROOM.w / 2, ROOM.h / 2 - 28);
  ctx.lineTo(ROOM.w / 2 + 42, ROOM.h / 2);
  ctx.lineTo(ROOM.w / 2, ROOM.h / 2 + 28);
  ctx.lineTo(ROOM.w / 2 - 42, ROOM.h / 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#6d4326";
  ctx.fillRect(32, 148, 28, 78);
  ctx.fillStyle = "#9ec4d8";
  ctx.fillRect(38, 156, 16, 62);
  ctx.strokeStyle = "#6d4326";
  ctx.lineWidth = 3;
  ctx.strokeRect(38, 156, 16, 62);
  ctx.beginPath();
  ctx.moveTo(46, 156);
  ctx.lineTo(46, 218);
  ctx.moveTo(38, 187);
  ctx.lineTo(54, 187);
  ctx.stroke();
  ctx.fillStyle = "#8d3f38";
  ctx.fillRect(30, 146, 8, 18);
  ctx.fillRect(54, 146, 8, 18);

  ctx.fillStyle = "#6d4326";
  ctx.fillRect(ROOM.w - 62, 214, 24, 78);
  const shelfBooks = ["#8d3b32", "#3d628c", "#c9a227", "#2f6b3a"];
  shelfBooks.forEach((color, index) => {
    ctx.fillStyle = color;
    ctx.fillRect(ROOM.w - 58, 222 + index * 16, 16, 14);
  });

  ctx.fillStyle = "#8d5a3a";
  ctx.beginPath();
  ctx.arc(62, 348, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#3f7a45";
  ctx.beginPath();
  ctx.arc(62, 336, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#6d4326";
  ctx.fillRect(88, 78, 8, 28);
  ctx.fillStyle = "#f0d7a2";
  ctx.beginPath();
  ctx.moveTo(78, 78);
  ctx.lineTo(106, 78);
  ctx.lineTo(98, 62);
  ctx.lineTo(86, 62);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#5c3820";
  ctx.fillRect(0, 0, ROOM.w, 28);
  ctx.fillRect(0, ROOM.h - 28, ROOM.w, 28);
  ctx.fillRect(0, 0, 28, ROOM.h);
  ctx.fillRect(ROOM.w - 28, 0, 28, ROOM.h);

  for (const item of objectsForLevel()) {
    const near = state.nearby && state.nearby.id === item.id;
    if (item.id === "door") {
      ctx.fillStyle = "#3a2418";
      ctx.fillRect(item.x, item.y, item.w, item.h);
      if (state.doorOpen || state.doorSwing > 0.05) {
        const swing = state.doorSwing || (state.doorOpen ? 1 : 0);
        ctx.fillStyle = "#1d1611";
        ctx.fillRect(item.x + 8, item.y + 6, item.w - 16, item.h - 6);
        ctx.fillStyle = "#8a6238";
        ctx.fillRect(item.x + 4, item.y + 6, Math.max(4, 10 + swing * 8), item.h - 6);
      } else {
        ctx.fillStyle = "#8a5a32";
        ctx.fillRect(item.x + 6, item.y + 6, item.w - 12, item.h - 6);
        ctx.fillStyle = "#e0c15a";
        ctx.beginPath();
        ctx.arc(item.x + item.w - 18, item.y + 28, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (item.id === "board") {
      ctx.fillStyle = "#7a4e2d";
      ctx.fillRect(item.x - 8, item.y - 8, item.w + 16, item.h + 16);
      ctx.fillStyle = "#efe2c4";
      ctx.fillRect(item.x, item.y, item.w, item.h);
      ctx.fillStyle = "#2b2118";
      ctx.font = "16px Palatino, Georgia, serif";
      ctx.textAlign = "center";
      wrapText(ctx, state.puzzle.board, item.x + item.w / 2, item.y + 30, item.w - 16, 20);
    } else if (item.id === "lock") {
      ctx.fillStyle = "#7a4e2d";
      ctx.fillRect(item.x - 8, item.y + 28, item.w + 16, item.h - 22);
      ctx.fillStyle = "#9a6438";
      ctx.fillRect(item.x - 12, item.y + 24, item.w + 24, 8);
      ctx.fillStyle = "#c9a227";
      ctx.fillRect(item.x, item.y + 8, item.w, item.h - 28);
      ctx.strokeStyle = "#e0c15a";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(item.x + item.w / 2, item.y + 12, 14, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = "#5c4314";
      ctx.beginPath();
      ctx.arc(item.x + item.w / 2, item.y + 28, 5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = item.id === "book" ? "#8d3b32" : "#3d628c";
      ctx.fillRect(item.x, item.y, item.w, item.h);
      ctx.fillStyle = "#f4ead7";
      ctx.fillRect(item.x + 4, item.y + 4, item.w - 8, item.h - 8);
      ctx.fillStyle = item.id === "book" ? "#8d3b32" : "#3d628c";
      ctx.font = "11px Palatino, Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillText(item.id === "book" ? "LIVRE" : "CODE", item.x + item.w / 2, item.y + 30);
    }

    if (near) {
      ctx.strokeStyle = "#f4ead7";
      ctx.lineWidth = 3;
      ctx.strokeRect(item.x - 6, item.y - 6, item.w + 12, item.h + 12);
    }
  }

  drawPlayer(ctx);
  ctx.restore();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "";
  let lineY = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth) {
      ctx.fillText(line, x, lineY);
      line = word;
      lineY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, lineY);
}

function drawPlayer(ctx) {
  const { x, y, facing } = state.player;
  const bob = Math.abs(Math.sin(state.walkPhase)) * 2.2 * state.walkAmount;
  const step = Math.sin(state.walkPhase) * 3 * state.walkAmount;
  ctx.fillStyle = "rgba(40, 24, 12, 0.25)";
  ctx.beginPath();
  ctx.ellipse(x, y + 14, 14, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#3a2418";
  ctx.fillRect(x - 10, y + 10 - bob + step, 8, 5);
  ctx.fillRect(x + 2, y + 10 - bob - step, 8, 5);
  ctx.fillStyle = "#2f4d68";
  ctx.fillRect(x - 9, y + 2 - bob, 7, 10);
  ctx.fillRect(x + 2, y + 2 - bob, 7, 10);
  ctx.fillStyle = "#3d6b8c";
  ctx.fillRect(x - 10, y - 8 - bob, 20, 14);
  ctx.fillRect(x - 14, y - 6 - bob - step * 0.4, 5, 12);
  ctx.fillRect(x + 9, y - 6 - bob + step * 0.4, 5, 12);
  ctx.fillStyle = "#f0d2b0";
  ctx.beginPath();
  ctx.arc(x, y - 16 - bob, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#4a2d1c";
  ctx.beginPath();
  ctx.arc(x, y - 20 - bob, 10, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = "#2b2118";
  const eye = facing === "left" ? -3 : facing === "right" ? 3 : 0;
  ctx.fillRect(x - 4 + eye, y - 16 - bob, 2, 2);
  ctx.fillRect(x + 2 + eye, y - 16 - bob, 2, 2);
}

function resizeCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(280, Math.floor(rect.width));
  const height = Math.max(320, Math.floor(rect.height));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
}

function activeCanvas() {
  return document.querySelector(state.view === "flat" ? "#room" : "#room3d");
}

function syncViewUi() {
  const flat = document.querySelector("#room");
  const room3d = document.querySelector("#room3d");
  if (flat) flat.hidden = state.view !== "flat";
  if (room3d) room3d.hidden = state.view === "flat";
  const viewBtn = document.querySelector("[data-action='view']");
  const modeBtn = document.querySelector("[data-action='mode']");
  if (viewBtn) {
    viewBtn.hidden = state.view === "flat";
    viewBtn.textContent = state.view === "eyes" ? "Dos" : "Yeux";
    viewBtn.setAttribute(
      "aria-label",
      state.view === "eyes" ? "Voir derrière le personnage" : "Voir par les yeux du personnage",
    );
  }
  if (modeBtn) {
    modeBtn.textContent = state.view === "flat" ? "3D" : "2D";
    modeBtn.setAttribute(
      "aria-label",
      state.view === "flat" ? "Passer en 3D" : "Passer en 2D",
    );
  }
}

function setView(view) {
  state.view = view;
  state.pitch = view === "eyes" ? 0 : -0.18;
  state.heldMove = { dx: 0, dy: 0 };
  state.wishWorld = { dx: 0, dy: 0 };
  state.target = null;
  lookDrag.pointers.clear();
  lookDrag.moved = false;
  lookDrag.lastMid = null;
  syncViewUi();
}

function tick() {
  if (state.screen !== "play") return;
  const canvas = activeCanvas();
  if (!canvas) {
    state.loopId = window.requestAnimationFrame(tick);
    return;
  }
  if (state.view === "flat") resizeCanvas(canvas);
  else resizeRoom3D(canvas);
  const now = performance.now();
  const dt = Math.min(0.05, (now - (state.lastTick || now)) / 1000);
  state.lastTick = now;
  if (state.cutscene) {
    updateCutscene(dt);
  } else if (!state.overlay) {
    updateMotion();
    updateNearby();
  }
  if (state.view === "flat") drawRoom(canvas);
  else drawRoom3D(state, objectsForLevel());
  drawPeek();
  if (state.duo?.bot) updateBot(dt);
  else if (state.duo && performance.now() - state.lastDuoSync > 450) {
    state.lastDuoSync = performance.now();
    refreshDuo(true);
  }
  state.loopId = window.requestAnimationFrame(tick);
}

function drawPeek() {
  const canvas = document.querySelector("#peek");
  if (!canvas || !state.duo) return;
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(96, Math.floor(rect.width));
  const height = Math.max(78, Math.floor(rect.height));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext("2d");
  const friend = state.duo.friend || { x: 240, y: 250, doorOpen: false, online: false };
  ctx.fillStyle = "#6d4326";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#e6d3b4";
  ctx.fillRect(8, 8, width - 16, height - 16);
  ctx.fillStyle = "#8a5630";
  ctx.fillRect(14, 14, width - 28, height - 28);
  ctx.fillStyle = "#8d3f38";
  ctx.fillRect(width / 2 - 22, height / 2 - 12, 44, 24);
  ctx.fillStyle = "#3a2418";
  ctx.fillRect(width / 2 - 12, height - 22, 24, 12);
  if (friend.doorOpen) {
    ctx.fillStyle = "#1d1611";
    ctx.fillRect(width / 2 - 8, height - 20, 16, 10);
  }
  const px = 16 + ((friend.x - 40) / 400) * (width - 40);
  const py = 16 + ((friend.y - 40) / 340) * (height - 40);
  ctx.fillStyle = friend.online ? "#2f5f8a" : "#7a736c";
  ctx.beginPath();
  ctx.arc(px, py, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f4ead7";
  ctx.font = "10px Palatino, Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText(friend.online ? state.duo.friendPseudo : "Pas là", 10, 18);
}

function startLoop() {
  stopLoop();
  state.loopId = window.requestAnimationFrame(tick);
}

function stopLoop() {
  if (state.loopId) window.cancelAnimationFrame(state.loopId);
  state.loopId = 0;
}

function canvasPoint(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const view = viewTransform(canvas);
  const px = ((event.clientX - rect.left) / rect.width) * canvas.width;
  const py = ((event.clientY - rect.top) / rect.height) * canvas.height;
  return {
    x: (px - view.ox) / view.scale,
    y: (py - view.oy) / view.scale,
  };
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderAccount() {
  stopLoop();
  disposeRoom3D();
  const creating = state.accountMode === "create";
  app.innerHTML = `
    <section class="screen">
      <h1>La Pièce</h1>
      <p>${creating ? "Choisis un pseudo. Personne d’autre ne pourra le prendre." : "Reviens avec ton pseudo et ton mot secret."}</p>
      <form class="account-form" data-account>
        <label>Pseudo
          <input name="pseudo" maxlength="16" autocomplete="username" required />
        </label>
        <label>Mot secret
          <input name="password" type="password" maxlength="40" autocomplete="${creating ? "new-password" : "current-password"}" required />
        </label>
        <button class="primary" type="submit">${creating ? "Créer mon pseudo" : "Entrer"}</button>
      </form>
      <p class="feedback">${escapeHtml(state.accountMessage)}</p>
      <button class="ghost light" data-action="toggle-account">
        ${creating ? "J’ai déjà un pseudo" : "Créer un nouveau pseudo"}
      </button>
    </section>
  `;
}

function duoInviteHtml() {
  return state.duoLobby.incoming
    .map(
      (invite) => `
        <div class="duo-invite">
          <p>${escapeHtml(invite.pseudo)} veut jouer en duo.</p>
          <button class="small" data-action="accept-duo" data-id="${escapeHtml(invite.id)}">Accepter</button>
          <button class="small" data-action="decline-duo" data-id="${escapeHtml(invite.id)}">Refuser</button>
        </div>
      `,
    )
    .join("");
}

function duoCode() {
  return String(1000 + Math.floor(Math.random() * 9000));
}

function duoLetters() {
  return Array.from({ length: 4 }, () => String.fromCharCode(65 + Math.floor(Math.random() * 9)));
}

function letterCode(letters) {
  return letters.map((letter) => String(letter.charCodeAt(0) - 64)).join("");
}

function makeBotLevels() {
  const codeA1 = duoCode();
  const codeB1 = duoCode();
  const lettersA = duoLetters();
  const lettersB = duoLetters();
  const shownA = duoCode();
  const shownB = duoCode();
  const leftA = 12 + Math.floor(Math.random() * 30);
  const rightA = 11 + Math.floor(Math.random() * 28);
  const leftB = 12 + Math.floor(Math.random() * 30);
  const rightB = 11 + Math.floor(Math.random() * 28);
  const side = (board, bookLetters, bookText, code) => ({ board, bookLetters, bookText, code });
  return [
    {
      a: side("Ton livre a le code du bot. Le tien est dans son livre. Le bot va te le dire.", "", codeB1, codeA1),
      b: side("", "", codeA1, codeB1),
    },
    {
      a: side("Les lettres de ton livre sont pour le bot. A=1. Envoie-lui le code dans le chat.", lettersA.join(" "), "", letterCode(lettersB)),
      b: side("", lettersB.join(" "), "", letterCode(lettersA)),
    },
    {
      a: side("Le nombre de ton livre est pour le bot. Lis-le à l’envers, puis envoie le code.", "", shownA, shownB.split("").reverse().join("")),
      b: side("", "", shownB, shownA.split("").reverse().join("")),
    },
    {
      a: side("L’addition de ton livre est pour le bot. Envoie le résultat avec 4 chiffres.", "", `${leftA} + ${rightA}`, String(leftB + rightB).padStart(4, "0")),
      b: side("", "", `${leftB} + ${rightB}`, String(leftA + rightA).padStart(4, "0")),
    },
  ];
}

function botSolvedCode() {
  const side = state.botGame.levels[state.botGame.level - 1].b;
  if (state.botGame.level === 2) return letterCode(side.bookLetters.split(" "));
  if (state.botGame.level === 3) return side.bookText.split("").reverse().join("");
  if (state.botGame.level === 4) {
    const [left, right] = side.bookText.split(" + ").map(Number);
    return String(left + right).padStart(4, "0");
  }
  return side.bookText;
}

function botSay(text) {
  if (!state.duo?.bot) return;
  state.duo.messages.push({
    id: `bot-${state.duo.messages.length + 1}-${Date.now()}`,
    pseudo: "Bot",
    text,
    mine: false,
  });
  syncDuoChat();
}

function startBotDuo() {
  const levels = makeBotLevels();
  state.botGame = {
    levels,
    level: 1,
    told: false,
    tellAt: performance.now() + 1400,
    targetX: 90,
    targetY: 250,
  };
  state.duo = {
    id: "bot",
    bot: true,
    status: "playing",
    level: 1,
    friendPseudo: "Bot",
    friend: { x: 240, y: 250, facing: "left", doorOpen: false, online: true },
    doorOpen: false,
    puzzle: {
      board: levels[0].a.board,
      bookLetters: levels[0].a.bookLetters,
      bookText: levels[0].a.bookText,
    },
    messages: [],
    waiting: false,
    finished: false,
  };
  state.chatDraft = "";
  startLevel(1);
  botSay("Salut ! Je lis mon livre.");
}

function updateBot(dt) {
  if (!state.botGame || !state.duo?.bot || state.screen !== "play") return;
  const friend = state.duo.friend;
  const dx = state.botGame.targetX - friend.x;
  const dy = state.botGame.targetY - friend.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 2) {
    const step = Math.min(dist, 70 * dt);
    friend.x += (dx / dist) * step;
    friend.y += (dy / dist) * step;
  } else if (!state.botGame.told) {
    state.botGame.targetX = 250;
    state.botGame.targetY = 280;
  }
  if (!state.botGame.told && performance.now() >= state.botGame.tellAt) {
    state.botGame.told = true;
    botSay(`Ton code est ${botSolvedCode()}.`);
  }
}

function handleBotChat(text) {
  state.duo.messages.push({
    id: `me-${state.duo.messages.length + 1}-${Date.now()}`,
    pseudo: state.pseudo || "Toi",
    text,
    mine: true,
  });
  const found = text.match(/\d{4}/);
  const expected = state.botGame.levels[state.botGame.level - 1].b.code;
  if (!found) botSay("Envoie-moi mon code avec 4 chiffres.");
  else if (found[0] !== expected) botSay("Ce n’est pas mon code. Relis ton livre.");
  else {
    state.botGame.botDoor = true;
    state.duo.friend.doorOpen = true;
    state.botGame.targetX = 240;
    state.botGame.targetY = 350;
    botSay("Merci, j’ouvre ma porte.");
    maybeFinishBotLevel();
  }
  syncDuoChat();
}

function maybeFinishBotLevel() {
  if (!state.duo?.bot || !state.doorOpen || !state.botGame.botDoor) return;
  if (state.botGame.level >= DUO_LEVELS) {
    state.duo.finished = true;
    showDuoEnd();
    return;
  }
  state.botGame.level += 1;
  state.botGame.told = false;
  state.botGame.botDoor = false;
  state.botGame.tellAt = performance.now() + 1400;
  state.botGame.targetX = 90;
  state.botGame.targetY = 250;
  const side = state.botGame.levels[state.botGame.level - 1].a;
  state.duo.level = state.botGame.level;
  state.duo.doorOpen = false;
  state.duo.friend = { x: 240, y: 250, facing: "left", doorOpen: false, online: true };
  state.duo.puzzle = {
    board: side.board,
    bookLetters: side.bookLetters,
    bookText: side.bookText,
  };
  startLevel(state.botGame.level, true);
  botSay("Nouvelle pièce. Je relis mon livre.");
}

function renderTitle() {
  stopLoop();
  disposeRoom3D();
  app.innerHTML = `
    <section class="screen">
      <h1>La Pièce</h1>
      <p>${state.pseudo ? `Bonjour ${escapeHtml(state.pseudo)}. ` : ""}Tu entres dans une salle. Marche, lis, cherche, réfléchis. Un cadenas attend le bon code.</p>
      <p class="hint">Ordinateur : flèches ou ZQSD pour marcher. La vue tourne dans le sens de la marche. Bouge la souris pour regarder autour, sans cliquer. Téléphone : pad, ou touche un endroit pour y aller. Glisse un doigt pour regarder. Approche-toi d’un objet, puis Regarder. Le bouton 2D remet l’ancienne vue.</p>
      ${duoInviteHtml()}
      <p class="feedback">${escapeHtml(state.accountMessage)}</p>
      <button class="primary" data-action="start">Jouer seul</button>
      <button class="primary" data-action="duo-bot">Jouer en duo avec un bot</button>
      ${
        state.accountsOnline
          ? `<button class="primary" data-action="duo">Jouer en duo</button>
      <button class="ghost light" data-action="friends">Amis</button>
      <button class="ghost light" data-action="logout">Changer de pseudo</button>`
          : ""
      }
    </section>
  `;
}

function renderDuo() {
  stopLoop();
  disposeRoom3D();
  const friends = state.social.friends
    .map(
      (friend) => `
        <li>
          <span>${escapeHtml(friend.pseudo)}</span>
          <button class="small" data-action="invite-duo" data-pseudo="${escapeHtml(friend.pseudo)}">Inviter</button>
        </li>
      `,
    )
    .join("");
  const outgoing = state.duoLobby.outgoing
    .map((invite) => `<li><span>${escapeHtml(invite.pseudo)}</span><em>en attente</em></li>`)
    .join("");
  app.innerHTML = `
    <section class="screen">
      <h1>Duo</h1>
      <p>Chacun est dans sa salle. Tu vois un peu la salle de ton ami. Dans le chat, vous vous dites les codes.</p>
      <button class="primary" data-action="duo-bot">Jouer avec un bot</button>
      ${duoInviteHtml()}
      <p class="feedback">${escapeHtml(state.accountMessage)}</p>
      <h2>Inviter un ami</h2>
      <ul class="social-list">${friends || "<li>Ajoute d’abord un ami.</li>"}</ul>
      <h2>Invitations envoyées</h2>
      <ul class="social-list">${outgoing || "<li>Aucune invitation envoyée.</li>"}</ul>
      <button class="ghost light" data-action="title">Retour</button>
    </section>
  `;
}

function showDuoEnd() {
  stopLoop();
  disposeRoom3D();
  state.screen = "duo-end";
  state.overlay = null;
  state.cutscene = null;
  app.innerHTML = `
    <section class="screen">
      <h1>Bravo</h1>
      <p>Vous avez ouvert les quatre pièces ensemble.</p>
      <button class="primary" data-action="leave-duo">Retour</button>
    </section>
  `;
}

function chatHtml() {
  const messages = (state.duo?.messages || [])
    .map(
      (message) =>
        `<p class="${message.mine ? "mine" : ""}"><strong>${escapeHtml(message.pseudo)}</strong> ${escapeHtml(message.text)}</p>`,
    )
    .join("");
  return messages || "<p class=\"empty-chat\">Écris à ton ami pour donner le code.</p>";
}

function syncDuoChat() {
  const box = document.querySelector(".duo-messages");
  if (!box) return;
  const key = (state.duo?.messages || []).map((message) => message.id).join(",");
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  box.innerHTML = chatHtml();
  box.scrollTop = box.scrollHeight;
}

function applyDuoPayload(payload) {
  if (!payload) return;
  state.duoLobby = {
    incoming: payload.incoming || [],
    outgoing: payload.outgoing || [],
    session: payload.session || null,
  };
  if (payload.session) state.duo = payload.session;
}

async function refreshDuo(fromPlay = false) {
  if (state.duo?.bot) return;
  if (!state.accountsOnline || !savedToken() || state.duoBusy) return;
  if (state.screen === "account") return;
  state.duoBusy = true;
  try {
    const payload =
      fromPlay && state.duo && state.screen === "play"
        ? await syncDuo({
            x: state.player.x,
            y: state.player.y,
            facing: state.player.facing,
          })
        : await fetchDuo();
    const previousInvite = state.duoLobby.incoming.map((invite) => invite.id).join(",");
    const previousSession = state.duo?.id || "";
    const previousLevel = state.duo?.level || 0;
    const previousMessages = (state.duo?.messages || []).map((message) => message.id).join(",");
    applyDuoPayload(payload);
    const session = payload.session;

    if (session?.status === "left" && state.screen !== "title" && state.screen !== "duo") {
      state.accountMessage = "Ton ami a quitté la partie.";
      await leaveDuo().catch(() => {});
      state.duo = null;
      state.screen = "title";
      renderTitle();
      return;
    }

    if (session?.finished && state.screen === "play") {
      showDuoEnd();
      return;
    }

    if (session?.status === "playing" && state.screen !== "play" && state.screen !== "duo-end") {
      state.duo = session;
      state.screen = "play";
      startLevel(session.level);
      return;
    }

    if (session?.status === "playing" && state.screen === "play" && session.level !== state.level) {
      state.doorOpen = false;
      startLevel(session.level, true);
      return;
    }

    if (state.screen === "play" && state.duo) {
      if (session?.doorOpen) {
        state.doorOpen = true;
        state.doorSwing = 1;
      }
      syncDuoChat();
      updatePrompt();
      return;
    }

    const nextInvite = state.duoLobby.incoming.map((invite) => invite.id).join(",");
    const nextOutgoing = state.duoLobby.outgoing.map((invite) => invite.id).join(",");
    if (
      (state.screen === "title" || state.screen === "duo" || state.screen === "friends") &&
      (previousInvite !== nextInvite || previousSession !== (session?.id || "") || previousLevel !== (session?.level || 0))
    ) {
      if (state.screen === "title") renderTitle();
      else if (state.screen === "duo") renderDuo();
    } else if (state.screen === "duo" && previousMessages !== nextOutgoing) {
      renderDuo();
    }
  } catch {
    // The next poll will try again.
  } finally {
    state.duoBusy = false;
  }
}

function startDuoWatch() {
  if (state.duoWatch) return;
  state.duoWatch = window.setInterval(() => {
    if (state.screen !== "play") refreshDuo(false);
  }, 1200);
}

async function quitDuo() {
  if (!state.duo?.bot) {
    try {
      await leaveDuo();
    } catch {
      // Leaving the local screen still matters if the request fails.
    }
  }
  state.duo = null;
  state.botGame = null;
  state.chatDraft = "";
  state.screen = "title";
  state.accountMessage = "";
  renderTitle();
}

function renderFriends() {
  stopLoop();
  disposeRoom3D();
  const incoming = state.social.incoming
    .map(
      (invite) => `
        <li>
          <span>${escapeHtml(invite.pseudo)}</span>
          <button class="small" data-action="accept-invite" data-id="${escapeHtml(invite.id)}">Accepter</button>
          <button class="small" data-action="decline-invite" data-id="${escapeHtml(invite.id)}">Refuser</button>
        </li>
      `,
    )
    .join("");
  const outgoing = state.social.outgoing
    .map((invite) => `<li><span>${escapeHtml(invite.pseudo)}</span><em>en attente</em></li>`)
    .join("");
  const friends = state.social.friends
    .map((friend) => `<li><span>${escapeHtml(friend.pseudo)}</span></li>`)
    .join("");
  app.innerHTML = `
    <section class="screen">
      <h1>Amis</h1>
      <p>Invite un joueur avec son pseudo.</p>
      <form class="account-form" data-invite>
        <label>Pseudo de ton ami
          <input name="pseudo" maxlength="16" value="${escapeHtml(state.invitePseudo)}" required />
        </label>
        <button class="primary" type="submit">Inviter</button>
      </form>
      <p class="feedback">${escapeHtml(state.accountMessage)}</p>
      <h2>Invitations reçues</h2>
      <ul class="social-list">${incoming || "<li>Aucune invitation.</li>"}</ul>
      <h2>Invitations envoyées</h2>
      <ul class="social-list">${outgoing || "<li>Aucune invitation envoyée.</li>"}</ul>
      <h2>Mes amis</h2>
      <ul class="social-list">${friends || "<li>Pas encore d’ami.</li>"}</ul>
      <button class="ghost light" data-action="title">Retour</button>
    </section>
  `;
}

function renderEnd() {
  stopLoop();
  disposeRoom3D();
  app.innerHTML = `
    <section class="screen">
      <h1>Bravo</h1>
      <p>Tu as ouvert les douze pièces. Bravo, tu as fini La Pièce.</p>
      <button class="primary" data-action="start">Rejouer</button>
    </section>
  `;
}

function overlayHtml() {
  if (!state.overlay) return "";

  if (state.overlay === "board") {
    return `
      <div class="overlay" data-action="close-overlay">
        <div class="panel" data-stop>
          <h2>Tableau</h2>
          <p>${state.puzzle.board}</p>
          <button class="primary" data-action="close-overlay">Fermer</button>
        </div>
      </div>
    `;
  }

  if (state.overlay === "book") {
    const content = state.puzzle.bookLetters
      ? `<p class="letters">${state.puzzle.bookLetters}</p>`
      : state.puzzle.bookMode === "text"
        ? `<p>${state.puzzle.bookText}</p>`
        : `<p class="letters">${state.puzzle.bookText}</p>`;
    const note = state.puzzle.bookNote
      ? `<p class="book-note">${state.puzzle.bookNote}</p>`
      : "";
    return `
      <div class="overlay" data-action="close-overlay">
        <div class="panel" data-stop>
          <h2>Livre</h2>
          ${content}
          ${note}
          <button class="primary" data-action="close-overlay">Fermer</button>
        </div>
      </div>
    `;
  }

  if (state.overlay === "notes") {
    return `
      <div class="overlay" data-action="close-overlay">
        <div class="panel" data-stop>
          <h2>Feuille</h2>
          <p>Note ici les chiffres et tes essais.</p>
          <textarea class="notes" maxlength="240" placeholder="Ex. 5821 → 1285">${state.notes}</textarea>
          <button class="primary" data-action="close-overlay">Fermer</button>
        </div>
      </div>
    `;
  }

  if (state.overlay === "secret-book") {
    return `
      <div class="overlay" data-action="close-overlay">
        <div class="panel" data-stop>
          <h2>Vieux livre</h2>
          <p>${state.puzzle.secretIntro || "Chaque lettre cache sa place dans l’alphabet."}</p>
          ${
            state.puzzle.secretHelp === false
              ? ""
              : `<p class="alphabet">${ALPHABET_HELP.replaceAll("\n", "<br>")}</p>`
          }
          <button class="primary" data-action="close-overlay">Fermer</button>
        </div>
      </div>
    `;
  }

  if (state.overlay === "lock") {
    return `
      <div class="overlay" data-action="close-overlay">
        <div class="panel" data-stop>
          <h2>Cadenas</h2>
          <p>Entre le code à 4 chiffres.</p>
          <div class="code-display">${state.typed.padEnd(4, "·")}</div>
          <div class="pad">
            ${[1, 2, 3, 4, 5, 6, 7, 8, 9]
              .map((n) => `<button data-digit="${n}">${n}</button>`)
              .join("")}
            <button data-action="clear">Effacer</button>
            <button data-digit="0">0</button>
            <button data-action="submit">OK</button>
          </div>
          <p class="feedback">${state.feedback}</p>
          <button class="ghost" data-action="close-overlay">Fermer</button>
        </div>
      </div>
    `;
  }

  if (state.overlay === "door") {
    return `
      <div class="overlay" data-action="close-overlay">
        <div class="panel" data-stop>
          <h2>Porte</h2>
          <p>${
            state.doorOpen
              ? "La porte est ouverte."
              : "La porte est fermée. Il faut trouver le code du cadenas."
          }</p>
          <button class="primary" data-action="close-overlay">Fermer</button>
        </div>
      </div>
    `;
  }

  if (state.overlay === "bravo") {
    return `
      <div class="overlay">
        <div class="panel">
          <h2>Bravo</h2>
          <p>La porte s’ouvre.</p>
          <p>${
            state.level === 1
              ? "Tu as réussi le tutoriel. La pièce suivante t’attend."
              : "Tu as déchiffré le code."
          }</p>
          <button class="primary" data-action="next">
            ${state.level < LAST_LEVEL ? `Niveau ${state.level + 1}` : "Terminer"}
          </button>
        </div>
      </div>
    `;
  }

  return "";
}

function syncOverlay() {
  const layer = document.querySelector(".overlay-layer");
  if (layer) layer.innerHTML = overlayHtml();
  updatePrompt();
}

function renderPlay() {
  app.innerHTML = `
    <div class="shell">
      <header class="topbar">
        <h1>La Pièce</h1>
        <div class="meta">
          <span class="level-label">${state.duo ? "Duo " : ""}Niveau ${state.level}</span>
          <span class="hearts" aria-label="${state.hearts} cœurs">${heartsLabel()}</span>
          <button class="icon-btn" data-action="view">Vue</button>
          <button class="icon-btn" data-action="mode">2D</button>
          ${state.duo ? `<button class="icon-btn" data-action="leave-duo">Quitter</button>` : ""}
          <button class="icon-btn" data-action="sound" aria-label="${
            state.soundOn ? "Couper le son" : "Remettre le son"
          }">${state.soundOn ? "♪" : "∅"}</button>
        </div>
      </header>
      <section class="stage">
        <canvas id="room" hidden></canvas>
        <canvas id="room3d"></canvas>
        <div class="overlay-layer">${overlayHtml()}</div>
        <div class="cutscene-fade"></div>
        <div class="cutscene" hidden>
          <p class="cutscene-caption"></p>
          <button class="ghost light" data-action="skip-cutscene">Passer</button>
        </div>
        ${
          state.duo
            ? `<div class="peek-frame">
          <p>Salle de ${escapeHtml(state.duo.friendPseudo)}</p>
          <canvas id="peek"></canvas>
        </div>`
            : ""
        }
      </section>
      <p class="prompt"></p>
      ${
        state.duo
          ? `<div class="duo-chat">
        <div class="duo-messages">${chatHtml()}</div>
        <form class="duo-form" data-chat>
          <input name="text" maxlength="80" value="${escapeHtml(state.chatDraft)}" placeholder="${state.duo?.bot ? "Écris le code du bot" : "Écris le code à ton ami"}" />
          <button class="small" type="submit">Envoyer</button>
        </form>
      </div>`
          : ""
      }
      <div class="controls">
        <div class="dpad" aria-label="Déplacement">
          <button class="dir up" data-dir="up" aria-label="Haut">▲</button>
          <button class="dir left" data-dir="left" aria-label="Gauche">◀</button>
          <button class="dir right" data-dir="right" aria-label="Droite">▶</button>
          <button class="dir down" data-dir="down" aria-label="Bas">▼</button>
        </div>
        <div class="action-col">
          <button class="primary look" data-action="look">Regarder</button>
          <button class="ghost notes-btn" data-action="notes">Feuille</button>
        </div>
      </div>
    </div>
  `;
  updatePrompt();
  disposeRoom3D();
  const room3d = document.querySelector("#room3d");
  if (room3d) mountRoom3D(room3d);
  syncViewUi();
  syncCutsceneUi();
  syncDuoChat();
  startLoop();
}

function render() {
  if (state.screen === "account") renderAccount();
  else if (state.screen === "title") renderTitle();
  else if (state.screen === "friends") renderFriends();
  else if (state.screen === "duo") renderDuo();
  else if (state.screen === "end") renderEnd();
  else if (state.screen === "duo-end") showDuoEnd();
  else renderPlay();
}

async function loadSocial() {
  state.social = await fetchSocial();
}

async function boot() {
  state.accountsOnline = await accountsOnline();
  if (!state.accountsOnline) {
    saveToken("");
    state.pseudo = "";
    state.screen = "title";
    render();
    return;
  }
  if (!savedToken()) {
    state.screen = "account";
    render();
    return;
  }
  try {
    const data = await fetchMe();
    state.pseudo = data.player.pseudo;
    state.screen = "title";
    startDuoWatch();
    refreshDuo(false);
  } catch {
    saveToken("");
    state.screen = "account";
  }
  render();
}

function setStickFromDir(dir, pressed) {
  if (!pressed) {
    state.stick = { x: 0, y: 0 };
    return;
  }
  if (dir === "left") state.stick = { x: -1, y: 0 };
  if (dir === "right") state.stick = { x: 1, y: 0 };
  if (dir === "up") state.stick = { x: 0, y: -1 };
  if (dir === "down") state.stick = { x: 0, y: 1 };
}

app.addEventListener("click", (event) => {
  const stop = event.target.closest("[data-stop]");
  const actionEl = event.target.closest("[data-action]");
  const digitEl = event.target.closest("[data-digit]");
  const canvas = event.target.closest("#room");

  if (digitEl && state.overlay === "lock") {
    if (state.typed.length < 4) {
      state.typed += digitEl.dataset.digit;
      state.feedback = "";
      updateLockDisplay();
    }
    return;
  }

  if (canvas && !state.overlay && !state.cutscene) {
    const point = canvasPoint(canvas, event);
    const hit = objectsForLevel().find(
      (item) =>
        point.x >= item.x &&
        point.x <= item.x + item.w &&
        point.y >= item.y &&
        point.y <= item.y + item.h,
    );
    if (hit) {
      if (isNear(hit)) tryInteract(hit.id);
      else {
        state.target = {
          x: hit.x + hit.w / 2,
          y: Math.min(ROOM.h - 50, hit.y + hit.h + 18),
        };
        state.feedback = "";
      }
    } else {
      state.target = point;
      state.feedback = "";
    }
    return;
  }

  if (!actionEl) return;
  if (stop && actionEl.classList.contains("overlay")) {
    return;
  }

  const action = actionEl.dataset.action;
  if (state.cutscene && action !== "skip-cutscene" && action !== "sound") return;
  if (action === "start") {
    state.duo = null;
    state.botGame = null;
    startLevel(1);
  }
  if (action === "duo-bot") startBotDuo();
  if (action === "toggle-account") {
    state.accountMode = state.accountMode === "create" ? "login" : "create";
    state.accountMessage = "";
    renderAccount();
  }
  if (action === "friends") {
    state.accountMessage = "";
    loadSocial()
      .then(() => {
        state.screen = "friends";
        renderFriends();
      })
      .catch((error) => {
        state.accountMessage = error.message;
        renderTitle();
      });
  }
  if (action === "title") {
    state.screen = "title";
    state.accountMessage = "";
    renderTitle();
  }
  if (action === "duo") {
    state.accountMessage = "";
    Promise.all([loadSocial(), refreshDuo(false)])
      .then(() => {
        state.screen = "duo";
        renderDuo();
      })
      .catch((error) => {
        state.accountMessage = error.message;
        renderTitle();
      });
  }
  if (action === "invite-duo") {
    inviteDuo(actionEl.dataset.pseudo)
      .then((payload) => {
        applyDuoPayload(payload);
        state.accountMessage = "Invitation duo envoyée.";
        renderDuo();
      })
      .catch((error) => {
        state.accountMessage = error.message;
        renderDuo();
      });
  }
  if (action === "accept-duo" || action === "decline-duo") {
    answerDuo(actionEl.dataset.id, action === "accept-duo" ? "accept" : "decline")
      .then((payload) => {
        applyDuoPayload(payload);
        if (payload.session?.status === "playing") {
          state.duo = payload.session;
          state.screen = "play";
          startLevel(payload.session.level);
          return;
        }
        state.accountMessage = "Invitation refusée.";
        if (state.screen === "duo") renderDuo();
        else renderTitle();
      })
      .catch((error) => {
        state.accountMessage = error.message;
        if (state.screen === "duo") renderDuo();
        else renderTitle();
      });
  }
  if (action === "leave-duo") quitDuo();
  if (action === "logout") {
    saveToken("");
    state.pseudo = "";
    state.duo = null;
    state.screen = "account";
    state.accountMessage = "";
    renderAccount();
  }
  if (action === "accept-invite" || action === "decline-invite") {
    answerInvite(actionEl.dataset.id, action === "accept-invite" ? "accept" : "decline")
      .then(() => loadSocial())
      .then(() => {
        state.accountMessage = action === "accept-invite" ? "Invitation acceptée." : "Invitation refusée.";
        renderFriends();
      })
      .catch((error) => {
        state.accountMessage = error.message;
        renderFriends();
      });
  }
  if (action === "notes") openOverlay("notes");
  if (action === "view" && state.view !== "flat") {
    setView(state.view === "follow" ? "eyes" : "follow");
  }
  if (action === "mode") {
    setView(state.view === "flat" ? "follow" : "flat");
  }
  if (action === "look") {
    if (state.nearby) tryInteract(state.nearby.id);
    else {
      state.feedback = "Approche-toi de cet objet.";
      updatePrompt();
    }
  }
  if (action === "sound") {
    state.soundOn = !state.soundOn;
    actionEl.textContent = state.soundOn ? "♪" : "∅";
    actionEl.setAttribute("aria-label", state.soundOn ? "Couper le son" : "Remettre le son");
  }
  if (action === "close-overlay") closeOverlay();
  if (action === "clear") {
    state.typed = "";
    state.feedback = "";
    syncOverlay();
  }
  if (action === "submit") submitCode();
  if (action === "next") goNext();
  if (action === "skip-cutscene") skipCutscene();
});

const lookDrag = {
  pointers: new Map(),
  moved: false,
  lastMid: null,
};

const hoverLook = {
  x: null,
  y: null,
};

function walkFrom3D(event) {
  const canvas = document.querySelector("#room3d");
  if (!canvas || state.overlay || state.cutscene || state.view === "flat") return;
  const hit = pickRoom3D(canvas, event.clientX, event.clientY);
  if (!hit) return;
  if (hit.kind === "object") {
    const item = objectsForLevel().find((object) => object.id === hit.id);
    if (!item) return;
    if (isNear(item)) tryInteract(item.id);
    else {
      state.target = {
        x: item.x + item.w / 2,
        y: Math.min(ROOM.h - 50, item.y + item.h + 18),
      };
      state.feedback = "";
    }
    return;
  }
  state.target = {
    x: Math.max(50, Math.min(ROOM.w - 50, hit.x)),
    y: Math.max(50, Math.min(ROOM.h - 50, hit.y)),
  };
  state.feedback = "";
}

function lookMidpoint() {
  const points = [...lookDrag.pointers.values()];
  if (!points.length) return null;
  const x = points.reduce((sum, point) => sum + point.x, 0) / points.length;
  const y = points.reduce((sum, point) => sum + point.y, 0) / points.length;
  return { x, y };
}

function turnView(dx, dy) {
  state.yaw += dx * 0.01;
  state.pitch = Math.max(-0.7, Math.min(0.45, state.pitch - dy * 0.006));
}

app.addEventListener("pointerdown", (event) => {
  const dirBtn = event.target.closest("[data-dir]");
  if (dirBtn) {
    event.preventDefault();
    setStickFromDir(dirBtn.dataset.dir, true);
    return;
  }

  const canvas = event.target.closest("#room3d");
  if (!canvas || state.overlay || state.cutscene || state.view === "flat") return;
  event.preventDefault();
  lookDrag.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (lookDrag.pointers.size === 1) lookDrag.moved = false;
  if (lookDrag.pointers.size >= 2) lookDrag.moved = true;
  lookDrag.lastMid = lookMidpoint();
  try {
    canvas.setPointerCapture?.(event.pointerId);
  } catch {
    // Some browsers refuse capture; looking still works from move events.
  }
});

window.addEventListener("pointermove", (event) => {
  const canvas = document.querySelector("#room3d");
  const overRoom =
    canvas &&
    !canvas.hidden &&
    state.screen === "play" &&
    !state.overlay &&
    !state.cutscene &&
    state.view !== "flat" &&
    event.clientX >= canvas.getBoundingClientRect().left &&
    event.clientX <= canvas.getBoundingClientRect().right &&
    event.clientY >= canvas.getBoundingClientRect().top &&
    event.clientY <= canvas.getBoundingClientRect().bottom;

  if (event.pointerType === "mouse" && event.buttons === 0) {
    if (!overRoom) {
      hoverLook.x = null;
      hoverLook.y = null;
      return;
    }
    if (hoverLook.x == null) {
      hoverLook.x = event.clientX;
      hoverLook.y = event.clientY;
      return;
    }
    const dx = event.clientX - hoverLook.x;
    const dy = event.clientY - hoverLook.y;
    hoverLook.x = event.clientX;
    hoverLook.y = event.clientY;
    if (Math.hypot(dx, dy) < 1) return;
    turnView(dx, dy);
    return;
  }

  if (!lookDrag.pointers.has(event.pointerId)) return;
  lookDrag.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  const mid = lookMidpoint();
  if (!mid || !lookDrag.lastMid) {
    lookDrag.lastMid = mid;
    return;
  }
  const dx = mid.x - lookDrag.lastMid.x;
  const dy = mid.y - lookDrag.lastMid.y;
  if (Math.hypot(dx, dy) > 4 || lookDrag.pointers.size >= 2) lookDrag.moved = true;
  if (!lookDrag.moved) return;
  turnView(dx, dy);
  lookDrag.lastMid = mid;
});

function endLookPointer(event) {
  state.stick = { x: 0, y: 0 };
  if (!lookDrag.pointers.has(event.pointerId)) return;
  const tap = lookDrag.pointers.size === 1 && !lookDrag.moved;
  lookDrag.pointers.delete(event.pointerId);
  lookDrag.lastMid = lookMidpoint();
  if (tap) walkFrom3D(event);
  if (!lookDrag.pointers.size) lookDrag.moved = false;
}

window.addEventListener("pointerup", endLookPointer);
window.addEventListener("pointercancel", endLookPointer);

function typingInField(event) {
  const field = event.target;
  if (!field || typeof field.closest !== "function") return false;
  return Boolean(field.closest("input, textarea, select, [contenteditable='true']"));
}

window.addEventListener("keydown", (event) => {
  if (typingInField(event)) return;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "a", "d", "w", "s", "q", "z", "e", " "].includes(key) || ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
    event.preventDefault();
  }
  if (state.screen !== "play" || state.overlay || state.cutscene) return;
  state.keys.add(event.key.length === 1 ? event.key.toLowerCase() : event.key);
  if (event.key.toLowerCase() === "e" || event.key === " ") {
    if (state.nearby) tryInteract(state.nearby.id);
  }
});

app.addEventListener("input", (event) => {
  if (event.target.matches(".notes")) state.notes = event.target.value;
  if (event.target.matches("[data-invite] input")) state.invitePseudo = event.target.value;
  if (event.target.matches("[data-chat] input")) state.chatDraft = event.target.value;
});

app.addEventListener("submit", async (event) => {
  const accountForm = event.target.closest("[data-account]");
  const inviteForm = event.target.closest("[data-invite]");
  const chatForm = event.target.closest("[data-chat]");
  if (!accountForm && !inviteForm && !chatForm) return;
  event.preventDefault();

  if (chatForm) {
    const text = chatForm.text.value.replace(/\s+/g, " ").trim().slice(0, 80);
    if (state.duo?.bot) {
      if (!text) return;
      state.chatDraft = "";
      chatForm.text.value = "";
      handleBotChat(text);
      return;
    }
    try {
      const payload = await sendDuoChat(text);
      applyDuoPayload(payload);
      state.chatDraft = "";
      chatForm.text.value = "";
      syncDuoChat();
    } catch (error) {
      state.feedback = error.message;
      updatePrompt();
    }
    return;
  }

  if (accountForm) {
    const pseudo = accountForm.pseudo.value;
    const password = accountForm.password.value;
    try {
      const data =
        state.accountMode === "create"
          ? await register(pseudo, password)
          : await login(pseudo, password);
      saveToken(data.token);
      state.pseudo = data.player.pseudo;
      state.accountMessage = "";
      state.screen = "title";
      startDuoWatch();
      renderTitle();
      refreshDuo(false);
    } catch (error) {
      state.accountMessage = error.message;
      renderAccount();
    }
    return;
  }

  state.invitePseudo = inviteForm.pseudo.value;
  try {
    await sendInvite(state.invitePseudo);
    state.invitePseudo = "";
    state.accountMessage = "Invitation envoyée.";
    await loadSocial();
  } catch (error) {
    state.accountMessage = error.message;
  }
  renderFriends();
});

window.addEventListener("keyup", (event) => {
  state.keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key);
  state.keys.delete(event.key);
});

boot();
