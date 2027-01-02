import * as THREE from "three";

const ROOM = { w: 480, h: 420 };
const WALL_H = 168;

let renderer = null;
let scene = null;
let camera = null;
let player = null;
let doorPivot = null;
let boardMesh = null;
let boardTexture = null;
let boardLabel = "";
let raycaster = null;
const meshes = new Map();
const extras = [];

function canvasTexture(draw, width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d"), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function woodTexture() {
  const texture = canvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#8a5630";
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 20) {
      ctx.fillStyle = y % 40 === 0 ? "#9a6438" : "#7c4c28";
      ctx.fillRect(0, y, w, 18);
      ctx.fillStyle = "rgba(40, 20, 8, 0.28)";
      ctx.fillRect(0, y + 18, w, 2);
      ctx.strokeStyle = "rgba(255, 220, 170, 0.12)";
      ctx.lineWidth = 1;
      for (let x = (y * 5) % 36; x < w; x += 36) {
        ctx.beginPath();
        ctx.moveTo(x, y + 2);
        ctx.lineTo(x + 16, y + 16);
        ctx.stroke();
      }
    }
  }, 256, 256);
  texture.repeat.set(7, 6);
  extras.push(texture);
  return texture;
}

function wallpaperTexture() {
  const texture = canvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#e6d3b4";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "rgba(168, 122, 78, 0.12)";
    for (let x = 0; x < w; x += 18) ctx.fillRect(x, 0, 7, h);
    ctx.fillStyle = "rgba(122, 78, 42, 0.08)";
    for (let y = 10; y < h; y += 22) {
      for (let x = 8; x < w; x += 22) {
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, 256, 256);
  texture.repeat.set(3, 2);
  extras.push(texture);
  return texture;
}

function rugTexture() {
  const texture = canvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#8d3f38";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#e8c98a";
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 22, w - 44, h - 44);
    ctx.fillStyle = "#c45a4a";
    ctx.beginPath();
    ctx.moveTo(w / 2, 48);
    ctx.lineTo(w - 48, h / 2);
    ctx.lineTo(w / 2, h - 48);
    ctx.lineTo(48, h / 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#f0d7a2";
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 16, 0, Math.PI * 2);
    ctx.fill();
  }, 256, 256);
  extras.push(texture);
  return texture;
}

function makeBoardTexture(text) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#f3e6c8";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "rgba(90, 58, 30, 0.18)";
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
  ctx.fillStyle = "#2b2118";
  ctx.font = "28px Palatino, Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const words = String(text || "").split(" ");
  const lines = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > 460 && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  const startY = canvas.height / 2 - ((lines.length - 1) * 32) / 2;
  lines.forEach((entry, index) => {
    ctx.fillText(entry, canvas.width / 2, startY + index * 32);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function mat(color, extrasMat = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.72,
    ...extrasMat,
  });
}

function box(w, h, d, color, extrasMat) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, extrasMat));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function sphere(r, color, extrasMat) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), mat(color, extrasMat));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildPlayer() {
  const group = new THREE.Group();
  const shoeL = box(7, 4, 10, "#3a2418");
  const shoeR = box(7, 4, 10, "#3a2418");
  shoeL.position.set(-5, 2, 1);
  shoeR.position.set(5, 2, 1);
  const legL = box(6, 10, 6, "#2f4d68");
  const legR = box(6, 10, 6, "#2f4d68");
  legL.position.set(-5, 9, 0);
  legR.position.set(5, 9, 0);
  const body = box(18, 16, 11, "#3d6b8c");
  body.position.y = 20;
  const armL = box(5, 14, 5, "#3d6b8c");
  const armR = box(5, 14, 5, "#3d6b8c");
  armL.position.set(-12, 20, 0);
  armR.position.set(12, 20, 0);
  const head = sphere(8.5, "#f0d2b0", { roughness: 0.55 });
  head.position.y = 36;
  const hair = sphere(8.8, "#4a2d1c", { roughness: 0.8 });
  hair.position.set(0, 39, -1);
  hair.scale.set(1, 0.72, 1.05);
  group.add(shoeL, shoeR, legL, legR, body, armL, armR, head, hair);
  group.userData.parts = { shoeL, shoeR, legL, legR, armL, armR, body, head, hair };
  return group;
}

function animatePlayer(state) {
  const parts = player.userData.parts;
  if (!parts) return;
  const swing = Math.sin(state.walkPhase || 0) * 0.55 * (state.walkAmount || 0);
  const bob = Math.abs(Math.sin(state.walkPhase || 0)) * 1.6 * (state.walkAmount || 0);
  parts.legL.rotation.x = swing;
  parts.legR.rotation.x = -swing;
  parts.shoeL.rotation.x = swing;
  parts.shoeR.rotation.x = -swing;
  parts.armL.rotation.x = -swing * 0.8;
  parts.armR.rotation.x = swing * 0.8;
  parts.legL.position.z = swing * 3;
  parts.legR.position.z = -swing * 3;
  parts.shoeL.position.z = 1 + swing * 4;
  parts.shoeR.position.z = 1 - swing * 4;
  player.position.y = bob;
}

function buildBoard() {
  const group = new THREE.Group();
  const frame = box(228, 64, 8, "#6d4326");
  const paper = new THREE.Mesh(
    new THREE.PlaneGeometry(208, 48),
    mat("#f3e6c8", { roughness: 0.86 }),
  );
  paper.position.z = 4.4;
  paper.castShadow = false;
  paper.receiveShadow = true;
  group.add(frame, paper);
  group.userData.paper = paper;
  return group;
}

function buildLock() {
  const group = new THREE.Group();
  const table = box(62, 28, 40, "#7a4e2d");
  table.position.y = 14;
  const top = box(70, 4, 46, "#9a6438");
  top.position.y = 30;
  const body = box(32, 24, 14, "#d4ad2e", { metalness: 0.45, roughness: 0.35 });
  body.position.y = 44;
  const shackle = new THREE.Mesh(
    new THREE.TorusGeometry(11, 2.6, 10, 18, Math.PI),
    mat("#f0d27a", { metalness: 0.55, roughness: 0.28 }),
  );
  shackle.position.y = 58;
  shackle.castShadow = true;
  const keyhole = sphere(2.2, "#5c4314");
  keyhole.position.set(0, 42, 6.4);
  group.add(table, top, body, shackle, keyhole);
  return group;
}

function buildDoor(width) {
  const group = new THREE.Group();
  const postL = box(8, 92, 10, "#5c3820");
  const postR = box(8, 92, 10, "#5c3820");
  const lintel = box(width, 10, 10, "#5c3820");
  postL.position.set(-width / 2 + 4, 46, 0);
  postR.position.set(width / 2 - 4, 46, 0);
  lintel.position.set(0, 87, 0);
  doorPivot = new THREE.Group();
  const slab = box(width - 14, 80, 6, "#a56a3a");
  slab.position.set((width - 14) / 2, 40, 0);
  const panelTop = box(width - 28, 26, 2, "#8a542c");
  const panelBot = box(width - 28, 26, 2, "#8a542c");
  panelTop.position.set((width - 14) / 2, 54, -4);
  panelBot.position.set((width - 14) / 2, 24, -4);
  const knob = sphere(3, "#e0c15a", { metalness: 0.6, roughness: 0.3 });
  knob.position.set(width - 22, 40, -5);
  doorPivot.add(slab, panelTop, panelBot, knob);
  doorPivot.position.x = -(width - 14) / 2;
  group.add(postL, postR, lintel, doorPivot);
  return group;
}

function buildBook(color) {
  const group = new THREE.Group();
  const cover = box(22, 32, 7, color);
  const pages = box(18, 28, 5, "#f4ead7");
  pages.position.z = 1.4;
  const ribbon = box(2, 10, 1, "#c9a227");
  ribbon.position.set(4, -8, 4);
  group.add(cover, pages, ribbon);
  return group;
}

function addDecor() {
  const rug = new THREE.Mesh(
    new THREE.PlaneGeometry(170, 120),
    new THREE.MeshStandardMaterial({ map: rugTexture(), roughness: 0.9 }),
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(ROOM.w / 2, 0.4, ROOM.h / 2 + 8);
  rug.receiveShadow = true;
  rug.userData.floor = true;
  scene.add(rug);

  const windowFrame = box(8, 74, 82, "#6d4326");
  windowFrame.position.set(22, 98, 188);
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(64, 56),
    new THREE.MeshStandardMaterial({
      color: "#9ec4d8",
      roughness: 0.15,
      metalness: 0.05,
      emissive: "#d7ecf6",
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.88,
    }),
  );
  glass.rotation.y = Math.PI / 2;
  glass.position.set(27, 98, 188);
  const mullionV = box(3, 56, 3, "#6d4326");
  const mullionH = box(3, 3, 64, "#6d4326");
  mullionV.position.set(28, 98, 188);
  mullionH.position.set(28, 98, 188);
  const sill = box(18, 6, 88, "#8a5a32");
  sill.position.set(24, 62, 188);
  const curtainL = box(5, 78, 16, "#8d3f38");
  const curtainR = box(5, 78, 16, "#8d3f38");
  curtainL.position.set(28, 100, 146);
  curtainR.position.set(28, 100, 230);
  scene.add(windowFrame, glass, mullionV, mullionH, sill, curtainL, curtainR);

  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(70, 60),
    new THREE.MeshBasicMaterial({ color: "#8eb7cc" }),
  );
  sky.rotation.y = Math.PI / 2;
  sky.position.set(4, 98, 188);
  scene.add(sky);

  const shelf = box(28, 78, 70, "#6d4326");
  shelf.position.set(ROOM.w - 22, 44, 250);
  scene.add(shelf);
  const bookColors = ["#8d3b32", "#3d628c", "#c9a227", "#2f6b3a", "#7a4e2d", "#5c3d6b"];
  bookColors.forEach((color, index) => {
    const book = box(10, 24 + (index % 3) * 3, 14, color);
    book.position.set(ROOM.w - 40, 30 + (index % 3), 226 + index * 10);
    scene.add(book);
  });
  const shelfTop = box(30, 4, 74, "#8a5a32");
  shelfTop.position.set(ROOM.w - 22, 84, 250);
  scene.add(shelfTop);

  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(8, 6, 12, 12),
    mat("#8d5a3a"),
  );
  pot.position.set(58, 6, 348);
  pot.castShadow = true;
  const plant = sphere(11, "#3f7a45");
  plant.position.set(58, 24, 348);
  const plant2 = sphere(8, "#4f8d52");
  plant2.position.set(67, 28, 343);
  const plant3 = sphere(7, "#356b3c");
  plant3.position.set(50, 27, 344);
  const leaf = box(4, 16, 3, "#2f6b3a");
  leaf.position.set(58, 34, 348);
  leaf.rotation.z = 0.3;
  scene.add(pot, plant, plant2, plant3, leaf);

  const lampStand = new THREE.Mesh(
    new THREE.CylinderGeometry(2, 3, 42, 10),
    mat("#6d4326"),
  );
  lampStand.position.set(92, 21, 92);
  const shade = new THREE.Mesh(
    new THREE.ConeGeometry(14, 16, 16, 1, true),
    mat("#f0d7a2", { roughness: 0.5, side: THREE.DoubleSide }),
  );
  shade.position.set(92, 48, 92);
  scene.add(lampStand, shade);
  const lampLight = new THREE.PointLight("#ffd7a1", 10, 160, 2);
  lampLight.position.set(92, 50, 92);
  scene.add(lampLight);
}

function syncObjects(objects, state) {
  const seen = new Set();
  for (const item of objects) {
    seen.add(item.id);
    let mesh = meshes.get(item.id);
    if (!mesh) {
      if (item.id === "board") {
        mesh = buildBoard();
        boardMesh = mesh;
      } else if (item.id === "lock") {
        mesh = buildLock();
      } else if (item.id === "door") {
        mesh = buildDoor(item.w);
      } else {
        mesh = buildBook(item.id === "book" ? "#8d3b32" : "#3d628c");
        if (item.id === "secret-book") mesh.scale.set(0.78, 0.88, 0.9);
      }
      mesh.userData.id = item.id;
      scene.add(mesh);
      meshes.set(item.id, mesh);
    }

    const cx = item.x + item.w / 2;
    const cz = item.y + item.h / 2;
    if (item.id === "board") {
      mesh.position.set(cx, 86, item.y + 8);
      const label = state.puzzle?.board || "";
      if (label !== boardLabel) {
        boardLabel = label;
        if (boardTexture) boardTexture.dispose();
        boardTexture = makeBoardTexture(label);
        mesh.userData.paper.material = new THREE.MeshStandardMaterial({
          map: boardTexture,
          roughness: 0.86,
        });
      }
    } else if (item.id === "door") {
      mesh.position.set(cx, 0, item.y + 8);
      if (doorPivot) {
        const swing = state.doorSwing ?? (state.doorOpen ? 1 : 0);
        doorPivot.rotation.y = -1.15 * swing;
      }
    } else if (item.id === "lock") {
      mesh.position.set(cx, 0, cz);
    } else if (item.id === "book" || item.id === "secret-book") {
      const standing = item.id === "secret-book" && !state.secretBookRead;
      mesh.rotation.x = standing ? 0 : -Math.PI / 2;
      mesh.position.set(cx, standing ? 24 : 4, standing ? item.y + 6 : cz);
    }

    const near = state.nearby && state.nearby.id === item.id;
    mesh.traverse((child) => {
      if (child.material && "emissive" in child.material) {
        if (child.material.userData.baseEmissive == null) {
          child.material.userData.baseEmissive = child.material.emissive.getHex();
          child.material.userData.baseIntensity = child.material.emissiveIntensity;
        }
        child.material.emissive = new THREE.Color(near ? "#f4ead7" : child.material.userData.baseEmissive);
        child.material.emissiveIntensity = near ? 0.28 : child.material.userData.baseIntensity;
      }
    });
  }

  for (const [id, mesh] of meshes) {
    if (!seen.has(id)) {
      scene.remove(mesh);
      meshes.delete(id);
    }
  }
}

export function mountRoom3D(canvas) {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  scene = new THREE.Scene();
  scene.background = new THREE.Color("#6d5540");
  scene.fog = new THREE.Fog("#6d5540", 420, 820);
  camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1200);
  raycaster = new THREE.Raycaster();

  scene.add(new THREE.HemisphereLight("#fff4df", "#6a4a32", 1.25));
  const sun = new THREE.DirectionalLight("#fff1d2", 1.35);
  const fill = new THREE.DirectionalLight("#ffe7c4", 0.45);
  fill.position.set(240, 80, 420);
  scene.add(fill);
  sun.position.set(90, 240, 210);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 520;
  sun.shadow.camera.left = -260;
  sun.shadow.camera.right = 260;
  sun.shadow.camera.top = 260;
  sun.shadow.camera.bottom = -260;
  scene.add(sun);
  const windowLight = new THREE.DirectionalLight("#d7ecf6", 0.55);
  windowLight.position.set(-40, 120, 188);
  scene.add(windowLight);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(ROOM.w - 40, ROOM.h - 40),
    new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.78 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(ROOM.w / 2, 0, ROOM.h / 2);
  floor.receiveShadow = true;
  floor.userData.floor = true;
  scene.add(floor);

  const wallMap = wallpaperTexture();
  const wallMat = new THREE.MeshStandardMaterial({ map: wallMap, roughness: 0.92 });
  const walls = [
    [ROOM.w, WALL_H, 16, ROOM.w / 2, WALL_H / 2, 8],
    [ROOM.w, WALL_H, 16, ROOM.w / 2, WALL_H / 2, ROOM.h - 8],
    [16, WALL_H, ROOM.h, 8, WALL_H / 2, ROOM.h / 2],
    [16, WALL_H, ROOM.h, ROOM.w - 8, WALL_H / 2, ROOM.h / 2],
  ];
  for (const [w, h, d, x, y, z] of walls) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    wall.position.set(x, y, z);
    wall.receiveShadow = true;
    scene.add(wall);
  }

  const baseboards = [
    [ROOM.w - 20, 10, 6, ROOM.w / 2, 5, 18],
    [ROOM.w - 20, 10, 6, ROOM.w / 2, 5, ROOM.h - 18],
    [6, 10, ROOM.h - 20, 18, 5, ROOM.h / 2],
    [6, 10, ROOM.h - 20, ROOM.w - 18, 5, ROOM.h / 2],
  ];
  for (const [w, h, d, x, y, z] of baseboards) {
    const board = box(w, h, d, "#6d4326");
    board.position.set(x, y, z);
    scene.add(board);
  }

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(ROOM.w, ROOM.h),
    new THREE.MeshStandardMaterial({ color: "#f0e4cc", roughness: 0.95 }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(ROOM.w / 2, WALL_H, ROOM.h / 2);
  scene.add(ceiling);

  addDecor();
  player = buildPlayer();
  scene.add(player);
}

export function resizeRoom3D(canvas) {
  if (!renderer || !camera) return;
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(280, Math.floor(rect.width));
  const height = Math.max(320, Math.floor(rect.height));
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

export function drawRoom3D(state, objects) {
  if (!renderer || !scene || !camera || !player) return;
  syncObjects(objects, state);

  player.visible = state.cutscene ? true : state.view !== "eyes";
  player.position.set(state.player.x, 0, state.player.y);
  player.rotation.y = state.facingAngle ?? state.yaw;
  animatePlayer(state);

  const lookX = Math.sin(state.yaw);
  const lookZ = -Math.cos(state.yaw);
  if (state.cutscene) {
    const arriving = state.cutscene.kind === "arrive";
    camera.position.set(arriving ? 330 : 150, 132, arriving ? 236 : 214);
    camera.lookAt(arriving ? 236 : 242, 34, arriving ? 352 : 368);
  } else if (state.view === "eyes") {
    camera.position.set(state.player.x, 38, state.player.y);
    camera.lookAt(
      state.player.x + lookX * 80,
      38 + Math.sin(state.pitch) * 80,
      state.player.y + lookZ * 80,
    );
  } else {
    const dist = 78;
    camera.position.set(
      Math.max(36, Math.min(ROOM.w - 36, state.player.x - lookX * dist)),
      118 - state.pitch * 30,
      Math.max(36, Math.min(ROOM.h - 70, state.player.y - lookZ * dist)),
    );
    camera.lookAt(
      state.player.x + lookX * 46,
      30,
      state.player.y + lookZ * 46,
    );
  }

  renderer.render(scene, camera);
}

export function pickRoom3D(canvas, clientX, clientY) {
  if (!camera || !scene) return null;
  const rect = canvas.getBoundingClientRect();
  const pointer = new THREE.Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1,
  );
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(scene.children, true);
  for (const hit of hits) {
    let node = hit.object;
    while (node && !node.userData.id && !node.userData.floor) node = node.parent;
    if (node?.userData.id) {
      return { kind: "object", id: node.userData.id };
    }
    if (node?.userData.floor) {
      return { kind: "floor", x: hit.point.x, y: hit.point.z };
    }
  }
  return null;
}

export function disposeRoom3D() {
  if (boardTexture) boardTexture.dispose();
  for (const texture of extras) texture.dispose();
  extras.length = 0;
  renderer?.dispose();
  renderer = null;
  scene = null;
  camera = null;
  player = null;
  doorPivot = null;
  boardMesh = null;
  boardTexture = null;
  boardLabel = "";
  meshes.clear();
}
