const ALPHABET_HELP = [
  "A=1  B=2  C=3",
  "D=4  E=5  F=6",
  "G=7  H=8  I=9",
].join("\n");

const LAST_LEVEL = 12;
const ROOM = { w: 480, h: 420 };
const PLAYER_RADIUS = 14;
const INTERACT_RANGE = 52;

const state = {
  screen: "title",
  level: 1,
  hearts: 3,
  overlay: null,
  typed: "",
  feedback: "",
  soundOn: true,
  secretBookRead: false,
  notes: "",
  puzzle: null,
  player: { x: 240, y: 300, facing: "up" },
  keys: new Set(),
  stick: { x: 0, y: 0 },
  target: null,
  nearby: null,
  doorOpen: false,
  loopId: 0,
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

  if ([2, 7, 10, 12].includes(state.level)) {
    if (state.secretBookRead) {
      items.push({ id: "secret-book", label: "Vieux livre", x: 200, y: 300, w: 36, h: 52 });
    } else {
      items.push({ id: "secret-book", label: "Livre un peu caché", x: 358, y: 52, w: 26, h: 46 });
    }
  }

  return items;
}

function startLevel(level) {
  stopLoop();
  state.screen = "play";
  state.level = level;
  state.hearts = 3;
  state.overlay = null;
  state.typed = "";
  state.feedback = "";
  state.secretBookRead = false;
  state.notes = "";
  state.puzzle = makePuzzle(level);
  state.player = { x: 240, y: 300, facing: "up" };
  state.keys.clear();
  state.stick = { x: 0, y: 0 };
  state.target = null;
  state.nearby = null;
  state.doorOpen = false;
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

function submitCode() {
  if (state.typed.length < 4) {
    state.feedback = "Le code a 4 chiffres.";
    syncOverlay();
    return;
  }

  if (state.typed === state.puzzle.code) {
    state.doorOpen = true;
    state.overlay = "bravo";
    playDoorSound();
    syncOverlay();
    updateHud();
    return;
  }

  state.hearts -= 1;
  state.typed = "";
  updateHud();
  if (state.hearts <= 0) {
    state.feedback = "Plus de cœurs. On recommence cette pièce.";
    syncOverlay();
    window.setTimeout(() => startLevel(state.level), 1100);
    return;
  }

  state.feedback = "Ce n’est pas le bon code.";
  syncOverlay();
}

function goNext() {
  if (state.level < LAST_LEVEL) {
    startLevel(state.level + 1);
    return;
  }
  stopLoop();
  state.screen = "end";
  state.overlay = null;
  render();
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

function movePlayer(dx, dy) {
  if (!dx && !dy) return;
  const length = Math.hypot(dx, dy) || 1;
  const stepX = (dx / length) * 2.6;
  const stepY = (dy / length) * 2.6;
  const nextX = state.player.x + stepX;
  const nextY = state.player.y + stepY;

  if (!blocked(nextX, state.player.y)) state.player.x = nextX;
  if (!blocked(state.player.x, nextY)) state.player.y = nextY;

  if (Math.abs(dx) > Math.abs(dy)) state.player.facing = dx > 0 ? "right" : "left";
  else state.player.facing = dy > 0 ? "down" : "up";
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
    return { dx, dy };
  }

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
  if (state.overlay) {
    prompt.style.visibility = "hidden";
    return;
  }
  prompt.style.visibility = "visible";
  if (state.nearby) {
    prompt.textContent = `Appuie sur Regarder pour : ${state.nearby.label}`;
  } else if (state.feedback === "Approche-toi de cet objet.") {
    prompt.textContent = "Approche-toi de l’objet pour l’utiliser.";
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

  ctx.fillStyle = "#6b4a32";
  ctx.fillRect(0, 0, ROOM.w, ROOM.h);
  ctx.fillStyle = "#c4a574";
  ctx.fillRect(28, 28, ROOM.w - 56, ROOM.h - 56);

  ctx.strokeStyle = "rgba(90, 58, 30, 0.12)";
  ctx.lineWidth = 2;
  for (let x = 48; x < ROOM.w - 40; x += 46) {
    ctx.beginPath();
    ctx.moveTo(x, 36);
    ctx.lineTo(x, ROOM.h - 36);
    ctx.stroke();
  }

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
      if (state.doorOpen) {
        ctx.fillStyle = "#1d1611";
        ctx.fillRect(item.x + 8, item.y + 6, item.w - 16, item.h - 6);
        ctx.fillStyle = "#8a6238";
        ctx.fillRect(item.x + 4, item.y + 6, 10, item.h - 6);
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
      ctx.fillStyle = "#c9a227";
      ctx.fillRect(item.x, item.y + 18, item.w, item.h - 18);
      ctx.strokeStyle = "#e0c15a";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(item.x + item.w / 2, item.y + 20, 14, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = "#5c4314";
      ctx.beginPath();
      ctx.arc(item.x + item.w / 2, item.y + 40, 5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = item.id === "book" ? "#8d3b32" : "#3d628c";
      ctx.fillRect(item.x, item.y, item.w, item.h);
      ctx.fillStyle = "#f7edd8";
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
  ctx.fillStyle = "rgba(40, 24, 12, 0.25)";
  ctx.beginPath();
  ctx.ellipse(x, y + 14, 14, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#3d6b8c";
  ctx.fillRect(x - 10, y - 6, 20, 20);
  ctx.fillStyle = "#f0d2b0";
  ctx.beginPath();
  ctx.arc(x, y - 12, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2b2118";
  const eye = facing === "left" ? -3 : facing === "right" ? 3 : 0;
  ctx.fillRect(x - 4 + eye, y - 14, 2, 2);
  ctx.fillRect(x + 2 + eye, y - 14, 2, 2);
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

function tick() {
  const canvas = document.querySelector("#room");
  if (!canvas || state.screen !== "play") return;
  resizeCanvas(canvas);
  if (!state.overlay) {
    const move = currentMove();
    movePlayer(move.dx, move.dy);
    updateNearby();
  }
  drawRoom(canvas);
  state.loopId = window.requestAnimationFrame(tick);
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

function renderTitle() {
  stopLoop();
  app.innerHTML = `
    <section class="screen">
      <h1>La Pièce</h1>
      <p>Tu entres dans une salle. Marche, lis, cherche, réfléchis. Un cadenas attend le bon code.</p>
      <p class="hint">Ordinateur : flèches ou ZQSD. Téléphone : pad ou touche un endroit pour y aller. Approche-toi d’un objet, puis Regarder.</p>
      <button class="primary" data-action="start">Entrer</button>
    </section>
  `;
}

function renderEnd() {
  stopLoop();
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
          <span class="level-label">Niveau ${state.level}</span>
          <span class="hearts" aria-label="${state.hearts} cœurs">${heartsLabel()}</span>
          <button class="icon-btn" data-action="sound" aria-label="${
            state.soundOn ? "Couper le son" : "Remettre le son"
          }">${state.soundOn ? "♪" : "∅"}</button>
        </div>
      </header>
      <section class="stage">
        <canvas id="room"></canvas>
        <div class="overlay-layer">${overlayHtml()}</div>
      </section>
      <p class="prompt"></p>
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
  startLoop();
}

function render() {
  if (state.screen === "title") renderTitle();
  else if (state.screen === "end") renderEnd();
  else renderPlay();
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

  if (canvas && !state.overlay) {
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
  if (action === "start") startLevel(1);
  if (action === "notes") openOverlay("notes");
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
});

app.addEventListener("pointerdown", (event) => {
  const dirBtn = event.target.closest("[data-dir]");
  if (!dirBtn) return;
  event.preventDefault();
  setStickFromDir(dirBtn.dataset.dir, true);
});

window.addEventListener("pointerup", () => {
  state.stick = { x: 0, y: 0 };
});

window.addEventListener("keydown", (event) => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "a", "d", "w", "s", "q", "z", "e", " "].includes(key) || ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
    event.preventDefault();
  }
  if (state.screen !== "play" || state.overlay) return;
  state.keys.add(event.key.length === 1 ? event.key.toLowerCase() : event.key);
  if (event.key.toLowerCase() === "e" || event.key === " ") {
    if (state.nearby) tryInteract(state.nearby.id);
  }
});

app.addEventListener("input", (event) => {
  if (event.target.matches(".notes")) state.notes = event.target.value;
});

window.addEventListener("keyup", (event) => {
  state.keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key);
  state.keys.delete(event.key);
});

render();
