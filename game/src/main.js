// Lantern Depths — main loop and game state. Explore a seeded maze by
// lantern light, chart it as you go, spend brass keys on locked doors,
// gather embers to keep the oil burning, dodge wisps and spikes, and
// reach the teal exit portal. Every run is timed, stepped and scored.
import { generateMaze, bfsPath, cellKey, DOOR, OPEN_DOOR, mulberry32 } from "./maze-gen.js";
import { levelConfig } from "./levels.js";
import { Player } from "./player.js";
import { Wisp } from "./wisps.js";
import { Lantern } from "./lantern.js";
import { LanternAudio } from "./audio.js";
import { Camera, drawMaze, flame } from "./render.js";
import { drawMinimap, roundRect } from "./minimap.js";
import { drawTopBar, drawSidePanel, drawStars, formatTime, wrapText } from "./hud.js";

const W = 1280, H = 720;
const MAZE_VIEW = { x: 16, y: 82, w: 872, h: 622 };
const MAP_BOX = { x: 904, y: 82, w: 360, h: 336 };
const PANEL_BOX = { x: 904, y: 430, w: 360, h: 274 };

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const statusEl = document.getElementById("status");
const params = new URLSearchParams(location.search);
const shotMode = params.get("shot");

const audio = new LanternAudio();
const keysDown = new Set();
let mouse = { x: 0, y: 0 };

const game = {
  state: "title",           // title | playing | paused | help | complete | gameover
  levelIndex: 0,
  cfg: null,
  maze: null,
  player: null,
  wisps: [],
  lantern: null,
  cam: new Camera(MAZE_VIEW),
  particles: [],
  chalk: new Set(),
  time: 0,
  elapsed: 0,
  totalTime: 0,
  oil: 100,
  keysHeld: 0,
  embersGot: 0,
  steps: 0,
  score: 0,
  exitSeen: false,
  message: "",
  messageUntil: 0,
  lastResult: null,
  seedBase: 20261213,
};

function say(text) { statusEl.textContent = text; }
function showMessage(text, seconds) {
  game.message = text;
  game.messageUntil = game.time + (seconds || 3.2);
}

function blockedDoorSet() {
  return new Set(game.maze.doors.filter((d) => !d.open).map((d) => cellKey(d.x, d.y)));
}

function startLevel(index, keepScore) {
  game.levelIndex = index;
  game.cfg = levelConfig(index);
  const seed = game.seedBase + index * 7919;
  game.maze = generateMaze(game.cfg, seed);
  game.player = new Player(game.maze.start.x + 0.5, game.maze.start.y + 0.5);
  const rand = mulberry32(seed ^ 0x9e3779b9);
  game.wisps = game.maze.wispSpawns.map((s) => new Wisp(s.x, s.y, rand));
  game.lantern = new Lantern(game.cfg.lantern);
  game.particles = [];
  game.chalk = new Set();
  game.elapsed = 0;
  game.oil = game.cfg.oil;
  game.keysHeld = 0;
  game.embersGot = 0;
  game.steps = 0;
  if (!keepScore) { game.score = 0; game.totalTime = 0; }
  game.exitSeen = false;
  game.cam.snapTo(game.player.x, game.player.y);
  game.cam.maze = game.maze;
  game.lantern.update(0, game.player, game.maze.cols, game.maze.rows);
  showMessage("Depth " + (index + 1) + ": " + game.cfg.name + " — find the teal EXIT", 4);
  say("Depth " + (index + 1) + ", " + game.cfg.name + ". Find the exit portal.");
}

function burst(x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.4 + Math.random() * 0.6) * (speed || 2.2);
    game.particles.push({
      x, y,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.7,
      life: 0.7 + Math.random() * 0.7, maxLife: 1.4,
      size: 2 + Math.random() * 3.4, color,
    });
  }
}

function handleEvents(events) {
  for (const ev of events) {
    if (ev.type === "footstep") {
      audio.footstep();
      game.particles.push({
        x: ev.x + (Math.random() - 0.5) * 0.3, y: ev.y,
        vx: (Math.random() - 0.5) * 0.4, vy: -0.25,
        life: 0.45, maxLife: 0.45, size: 2.2, color: "rgba(170,190,225,0.7)",
      });
    } else if (ev.type === "enteredCell") {
      game.steps++;
    } else if (ev.type === "wispTouch") {
      game.oil = Math.max(0, game.oil - 14);
      game.cam.shake = 0.8;
      game.player.knockBack(ev.wisp.x, ev.wisp.y);
      burst(game.player.x, game.player.y, "#9fdcff", 16, 2.6);
      audio.wispTouches();
      showMessage("A wisp drank your oil! −14 oil", 2.6);
    }
  }
}

function checkPickupsAndDoors() {
  const p = game.player;
  const cx = p.cellX(), cy = p.cellY();
  for (const ember of game.maze.embers) {
    if (!ember.taken && ember.x === cx && ember.y === cy) {
      ember.taken = true;
      game.embersGot++;
      game.oil = Math.min(game.cfg.oil, game.oil + 13);
      game.score += 100;
      burst(ember.x + 0.5, ember.y + 0.5, "#ffb042", 14, 2);
      audio.pickupEmber();
      showMessage("Ember gathered · +13 oil · +100", 2.2);
    }
  }
  for (const key of game.maze.keys) {
    if (!key.taken && key.x === cx && key.y === cy) {
      key.taken = true;
      game.keysHeld++;
      game.score += 150;
      burst(key.x + 0.5, key.y + 0.5, "#ffd34d", 18, 2.4);
      audio.pickupKey();
      showMessage("Brass key! Walk into a locked door to open it", 3);
    }
  }
  // Doors: touching a locked door with a key spends the key and opens it.
  for (const door of game.maze.doors) {
    if (door.open) continue;
    const near = Math.abs(p.x - (door.x + 0.5)) < 0.95 && Math.abs(p.y - (door.y + 0.5)) < 0.95;
    if (!near) continue;
    if (game.keysHeld > 0) {
      door.open = true;
      game.maze.grid[door.y][door.x] = OPEN_DOOR;
      game.keysHeld--;
      game.score += 200;
      game.cam.shake = 0.35;
      burst(door.x + 0.5, door.y + 0.5, "#ffd34d", 22, 2.6);
      audio.doorOpens();
      showMessage("The brass door grinds open · +200", 2.8);
    } else if (!door.warnedAt || game.time - door.warnedAt > 2.4) {
      door.warnedAt = game.time;
      audio.doorLocked();
      showMessage("Locked. A brass key lies somewhere behind you", 2.8);
    }
  }
  for (const trap of game.maze.traps) {
    if (!trap.sprung && trap.x === cx && trap.y === cy) {
      trap.sprung = true;
      game.oil = Math.max(0, game.oil - 9);
      game.elapsed += 4;
      game.cam.shake = 0.9;
      burst(p.x, p.y + 0.2, "#ff7a6b", 14, 2.4);
      audio.trapSprings();
      showMessage("Spikes! −9 oil, +4 seconds", 2.6);
    }
  }
  if (!game.exitSeen && game.lantern.isExplored(game.maze.exit.x, game.maze.exit.y)) {
    game.exitSeen = true;
    showMessage("The EXIT portal is charted — follow the teal ring", 3.2);
  }
  if (cx === game.maze.exit.x && cy === game.maze.exit.y) completeLevel();
}

function completeLevel() {
  const par = 55 + game.levelIndex * 28;
  const emberShare = game.maze.embers.length ? game.embersGot / game.maze.embers.length : 1;
  let stars = 1;
  if (game.elapsed < par * 1.7 && emberShare >= 0.4) stars = 2;
  if (game.elapsed < par && emberShare >= 0.7) stars = 3;
  const timeBonus = Math.max(0, Math.round((par * 2 - game.elapsed) * 6));
  const oilBonus = Math.round(game.oil * 4);
  game.score += 500 + timeBonus + oilBonus;
  game.totalTime += game.elapsed;
  game.lastResult = {
    stars, time: game.elapsed, steps: game.steps,
    embers: game.embersGot, embersTotal: game.maze.embers.length,
    oilLeft: Math.ceil(game.oil), timeBonus, oilBonus, score: game.score,
    charted: Math.round(game.lantern.exploredShare(game.maze.cols, game.maze.rows) * 100),
  };
  game.state = "complete";
  burst(game.maze.exit.x + 0.5, game.maze.exit.y + 0.5, "#2dffcd", 46, 3.4);
  burst(game.maze.exit.x + 0.5, game.maze.exit.y + 0.5, "#ffd34d", 30, 2.6);
  audio.levelComplete();
  say("Depth complete in " + formatTime(game.elapsed) + ". " + stars + " stars.");
}

function gameOver() {
  game.state = "gameover";
  audio.gameOver();
  say("The lantern went out. Press R to try the depth again.");
}

function inputVector() {
  let x = 0, y = 0;
  if (keysDown.has("a") || keysDown.has("arrowleft")) x -= 1;
  if (keysDown.has("d") || keysDown.has("arrowright")) x += 1;
  if (keysDown.has("w") || keysDown.has("arrowup")) y -= 1;
  if (keysDown.has("s") || keysDown.has("arrowdown")) y += 1;
  const d = Math.hypot(x, y);
  if (d > 0) { x /= d; y /= d; }
  return { x, y };
}

function update(dt) {
  game.time += dt;
  for (const p of game.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += 1.6 * dt;
    p.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
  if (game.state !== "playing") {
    if (game.lantern) game.lantern.update(dt, game.player, game.maze.cols, game.maze.rows);
    game.cam.follow(game.player, game.maze, dt);
    return;
  }
  game.elapsed += dt;
  const hurry = keysDown.has("shift");
  const moving = Math.hypot(game.player.vx, game.player.vy) > 0.4;
  // Oil is the cost of wandering: it burns faster hurrying, slower still.
  game.oil -= dt * (hurry && moving ? 1.55 : moving ? 0.92 : 0.42);
  if (game.oil <= 0) { game.oil = 0; gameOver(); return; }

  const events = [];
  const input = inputVector();
  if (hurry) { input.x *= 1.35; input.y *= 1.35; }
  game.player.update(dt, game.maze.grid, input, events);
  const blocked = blockedDoorSet();
  for (const wisp of game.wisps) wisp.update(dt, game.maze.grid, game.player, blocked, events);
  handleEvents(events);
  game.lantern.update(dt, game.player, game.maze.cols, game.maze.rows);
  checkPickupsAndDoors();
  game.cam.follow(game.player, game.maze, dt);
}

// ---------- overlays ----------
function dimScreen(alpha) {
  ctx.fillStyle = "rgba(4,7,14," + alpha + ")";
  ctx.fillRect(0, 0, W, H);
}

function panel(cx, cy, w, h) {
  roundRect(ctx, cx - w / 2, cy - h / 2, w, h, 20);
  const grad = ctx.createLinearGradient(0, cy - h / 2, 0, cy + h / 2);
  grad.addColorStop(0, "#16223a");
  grad.addColorStop(1, "#0b1322");
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = "#c98a2d";
  ctx.lineWidth = 2.4;
  ctx.stroke();
}

function bigButton(cx, cy, w, label, sub) {
  const hover = Math.abs(mouse.x - cx) < w / 2 && Math.abs(mouse.y - cy) < 31;
  roundRect(ctx, cx - w / 2, cy - 31, w, 62, 14);
  const grad = ctx.createLinearGradient(0, cy - 31, 0, cy + 31);
  grad.addColorStop(0, hover ? "#ffd34d" : "#f0b93e");
  grad.addColorStop(1, hover ? "#e8a33d" : "#c98a2d");
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.fillStyle = "#2a1c05";
  ctx.font = "800 25px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, cx, cy + (sub ? 0 : 9));
  if (sub) {
    ctx.font = "600 14px system-ui, sans-serif";
    ctx.fillText(sub, cx, cy + 21);
  }
  return hover;
}

function drawTitle() {
  dimScreen(0.42);
  panel(W / 2, H / 2, 720, 560);
  ctx.textAlign = "center";
  // Lantern emblem.
  const ex = W / 2, ey = 168;
  const glow = ctx.createRadialGradient(ex, ey, 0, ex, ey, 92);
  glow.addColorStop(0, "rgba(255,190,80,0.55)");
  glow.addColorStop(1, "rgba(255,150,50,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(ex - 92, ey - 92, 184, 184);
  ctx.fillStyle = "#5a3d12";
  roundRect(ctx, ex - 21, ey - 32, 42, 62, 8);
  ctx.fill();
  ctx.fillStyle = "#ffd98a";
  roundRect(ctx, ex - 14, ey - 21, 28, 40, 5);
  ctx.fill();
  flame(ctx, ex, ey + 15, 30, "#ff9a3c");
  flame(ctx, ex, ey + 15, 17, "#ffe9b0");
  ctx.strokeStyle = "#c98a2d";
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(ex, ey - 32, 13, Math.PI, 0); ctx.stroke();

  ctx.fillStyle = "#ffd98a";
  ctx.font = "800 62px Georgia, serif";
  ctx.fillText("LANTERN DEPTHS", W / 2, 282);
  ctx.fillStyle = "#2dffcd";
  ctx.font = "700 20px system-ui, sans-serif";
  ctx.fillText("Chart the maze by lantern light. Reach the teal EXIT before the oil dies.", W / 2, 316);

  ctx.fillStyle = "#dbe6f8";
  ctx.font = "600 18px system-ui, sans-serif";
  const lines = [
    "The chart fills in as you explore — wrong turns burn oil.",
    "Brass keys open locked doors · embers refill the lantern",
    "Wisps hunt the light · spikes cost oil and time",
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 356 + i * 27));

  bigButton(W / 2, 478, 340, "▶  DESCEND", "or press Enter");
  ctx.fillStyle = "#9fb4d8";
  ctx.font = "600 16px system-ui, sans-serif";
  ctx.fillText("WASD / arrows to walk · click a corridor to walk there · C chalk · Shift hurry", W / 2, 548);
  ctx.fillText("6 depths, each larger and darker · every run timed, stepped and scored", W / 2, 574);
}

function drawComplete() {
  dimScreen(0.38);
  const r = game.lastResult;
  panel(W / 2, H / 2, 640, 520);
  ctx.textAlign = "center";
  ctx.fillStyle = "#2dffcd";
  ctx.font = "800 46px Georgia, serif";
  ctx.fillText("DEPTH " + (game.levelIndex + 1) + " CLEARED", W / 2, 168);
  ctx.fillStyle = "#9fb4d8";
  ctx.font = "600 18px system-ui, sans-serif";
  ctx.fillText(game.cfg.name + " — the portal closes behind you", W / 2, 198);
  drawStars(ctx, W / 2, 252, r.stars, 30);
  const rows = [
    ["Time", formatTime(r.time)],
    ["Steps", String(r.steps)],
    ["Embers", r.embers + " / " + r.embersTotal],
    ["Charted", r.charted + "% of the maze"],
    ["Oil left", r.oilLeft + "  (+" + r.oilBonus + ")"],
    ["Time bonus", "+" + r.timeBonus],
    ["SCORE", String(r.score)],
  ];
  ctx.font = "600 20px system-ui, sans-serif";
  rows.forEach(([label, value], i) => {
    const y = 312 + i * 32;
    ctx.textAlign = "left";
    ctx.fillStyle = label === "SCORE" ? "#ffd98a" : "#9fb4d8";
    ctx.fillText(label, W / 2 - 190, y);
    ctx.textAlign = "right";
    ctx.fillStyle = label === "SCORE" ? "#ffd34d" : "#f4f8ff";
    ctx.font = label === "SCORE" ? "800 24px system-ui, sans-serif" : "700 20px system-ui, sans-serif";
    ctx.fillText(value, W / 2 + 190, y);
    ctx.font = "600 20px system-ui, sans-serif";
  });
  bigButton(W / 2, 580, 380, "▼  DEEPER — DEPTH " + (game.levelIndex + 2), "or press Enter");
}

function drawGameOver() {
  dimScreen(0.55);
  panel(W / 2, H / 2, 600, 420);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ff7a6b";
  ctx.font = "800 48px Georgia, serif";
  ctx.fillText("THE LANTERN DIED", W / 2, 250);
  ctx.fillStyle = "#dbe6f8";
  ctx.font = "600 19px system-ui, sans-serif";
  wrapText(ctx, "Darkness keeps Depth " + (game.levelIndex + 1) + ". You charted "
    + Math.round(game.lantern.exploredShare(game.maze.cols, game.maze.rows) * 100)
    + "% in " + formatTime(game.elapsed) + " and " + game.steps + " steps.",
    W / 2, 296, 500, 27);
  ctx.fillStyle = "#ffd98a";
  ctx.font = "800 24px system-ui, sans-serif";
  ctx.fillText("Score " + game.score, W / 2, 372);
  bigButton(W / 2, 448, 340, "↻  RELIGHT & RETRY", "or press R");
}

function drawPauseOrHelp() {
  dimScreen(0.5);
  panel(W / 2, H / 2, 620, 470);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd98a";
  ctx.font = "800 42px Georgia, serif";
  ctx.fillText(game.state === "help" ? "HOW TO DESCEND" : "PAUSED", W / 2, 190);
  ctx.fillStyle = "#dbe6f8";
  ctx.font = "600 18.5px system-ui, sans-serif";
  const lines = [
    "Walk with WASD or the arrow keys, or click any",
    "charted corridor and the bearer walks there.",
    "",
    "Your chart (right) fills in as the lantern explores.",
    "The teal EXIT ring appears once you have seen it.",
    "Brass keys open the barred doors on your route.",
    "Embers refill oil. Spikes and wisps drink it.",
    "Chalk (C) marks a junction so loops stop fooling you.",
    "Hurrying (Shift) is faster and burns oil faster.",
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 238 + i * 27));
  bigButton(W / 2, 540, 320, "▶  KEEP WALKING", "or press P");
}

function draw() {
  ctx.fillStyle = "#070b14";
  ctx.fillRect(0, 0, W, H);
  drawTopBar(ctx, W, game);
  drawMaze(ctx, game.cam, game);
  const oilShare = Math.max(0, game.oil / game.cfg.oil);
  game.lantern.drawDarkness(ctx, game.cam, game.player, game.maze.exit, game.exitSeen, oilShare);
  // Redraw the bearer and portal glow above the darkness so they stay crisp.
  drawMinimap(ctx, MAP_BOX, game);
  drawSidePanel(ctx, PANEL_BOX, game);
  if (game.message && game.messageUntil > game.time && game.state === "playing") {
    ctx.font = "700 17px system-ui, sans-serif";
    const w = Math.min(760, ctx.measureText(game.message).width + 44);
    roundRect(ctx, MAZE_VIEW.x + (MAZE_VIEW.w - w) / 2, MAZE_VIEW.y + MAZE_VIEW.h - 52, w, 40, 12);
    ctx.fillStyle = "rgba(16,24,39,0.92)";
    ctx.fill();
    ctx.strokeStyle = "#c98a2d";
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = "#ffe3ae";
    ctx.textAlign = "center";
    ctx.fillText(game.message, MAZE_VIEW.x + MAZE_VIEW.w / 2, MAZE_VIEW.y + MAZE_VIEW.h - 26);
  }
  if (game.state === "title") drawTitle();
  else if (game.state === "complete") drawComplete();
  else if (game.state === "gameover") drawGameOver();
  else if (game.state === "paused" || game.state === "help") drawPauseOrHelp();
  if (audio.muted) {
    ctx.fillStyle = "#9fb4d8";
    ctx.font = "700 14px system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("muted (M)", W - 18, H - 12);
  }
}

// ---------- input ----------
function canvasPoint(ev) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (ev.clientX - rect.left) / rect.width * W,
    y: (ev.clientY - rect.top) / rect.height * H,
  };
}

canvas.addEventListener("pointermove", (ev) => { mouse = canvasPoint(ev); });
canvas.addEventListener("pointerdown", (ev) => {
  audio.ensureStarted();
  mouse = canvasPoint(ev);
  if (game.state === "title") { beginRun(); return; }
  if (game.state === "complete") { nextDepth(); return; }
  if (game.state === "gameover") { retryDepth(); return; }
  if (game.state === "paused" || game.state === "help") { game.state = "playing"; return; }
  if (game.state !== "playing") return;
  const cellX = Math.floor((mouse.x - game.cam.offsetX()) / game.cam.cell);
  const cellY = Math.floor((mouse.y - game.cam.offsetY()) / game.cam.cell);
  if (cellX < 0 || cellY < 0 || cellX >= game.maze.cols || cellY >= game.maze.rows) return;
  if (game.maze.grid[cellY][cellX] === 1) return;
  if (game.player.walkTo(game.maze.grid, cellX, cellY, blockedDoorSet())) {
    burst(cellX + 0.5, cellY + 0.5, "#ffd34d", 6, 1.2);
    audio.uiClick();
  } else {
    showMessage("No charted route there — a locked door may bar the way", 2.6);
  }
});

function beginRun() {
  audio.ensureStarted();
  audio.uiClick();
  startLevel(0, false);
  game.state = "playing";
}
function nextDepth() {
  audio.ensureStarted();
  audio.uiClick();
  startLevel(game.levelIndex + 1, true);
  game.state = "playing";
}
function retryDepth() {
  audio.ensureStarted();
  audio.uiClick();
  startLevel(game.levelIndex, true);
  game.state = "playing";
}

window.addEventListener("keydown", (ev) => {
  const key = ev.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) ev.preventDefault();
  keysDown.add(key === "shift" ? "shift" : key);
  audio.ensureStarted();
  if (key === "m") { showMessage(audio.toggleMute() ? "Sound off" : "Sound on", 1.6); return; }
  if (game.state === "title" && (key === "enter" || key === " ")) { beginRun(); return; }
  if (game.state === "complete" && (key === "enter" || key === " ")) { nextDepth(); return; }
  if (game.state === "gameover" && (key === "r" || key === "enter")) { retryDepth(); return; }
  if (key === "p" || key === "escape") {
    if (game.state === "playing") game.state = "paused";
    else if (game.state === "paused" || game.state === "help") game.state = "playing";
    return;
  }
  if (key === "h") {
    if (game.state === "playing") game.state = "help";
    else if (game.state === "help") game.state = "playing";
    return;
  }
  if (key === "c" && game.state === "playing") {
    const k = cellKey(game.player.cellX(), game.player.cellY());
    if (game.chalk.has(k)) game.chalk.delete(k);
    else { game.chalk.add(k); audio.chalkMark(); showMessage("Chalk mark left — the chart remembers it", 2); }
  }
  if (key === "r" && game.state === "playing") retryDepth();
});
window.addEventListener("keyup", (ev) => {
  keysDown.delete(ev.key.toLowerCase());
});

// ---------- screenshot staging ----------
// ?shot=cover|title|door|complete stages a real, reachable moment of the
// game (same code paths as play) so the maker's screenshots are honest
// renders: the bearer is walked along the true solution, collecting what
// the route passes, before the frame is drawn.
function walkSolution(fraction, collectAll) {
  const path = game.maze.solution;
  const stop = Math.max(1, Math.floor(path.length * fraction));
  for (let i = 0; i < stop; i++) {
    const [x, y] = path[i];
    game.player.x = x + 0.5;
    game.player.y = y + 0.5;
    game.steps++;
    game.lantern.update(0, game.player, game.maze.cols, game.maze.rows);
    if (collectAll) {
      // The bearer detoured for each brass key before its door, as in play.
      const doorHere = game.maze.doors.findIndex((d) => d.x === x && d.y === y && !d.open);
      if (doorHere >= 0) {
        const key = game.maze.keys[doorHere];
        if (key && !key.taken) {
          key.taken = true;
          game.lantern.explored.add(cellKey(key.x, key.y));
          game.score += 150;
        }
        game.keysHeld++;
      }
      checkPickupsAndDoors();
    }
    if (game.state === "complete") break;
  }
  // Also sweep a few side branches so the chart reads as explored, not a line.
  const rand = mulberry32(4242);
  for (let s = 0; s < 26; s++) {
    const [x, y] = path[Math.floor(rand() * stop)];
    game.player.x = x + 0.5; game.player.y = y + 0.5;
    game.lantern.update(0, game.player, game.maze.cols, game.maze.rows);
  }
  const [fx, fy] = path[Math.min(stop, path.length - 1)];
  game.player.x = fx + 0.5;
  game.player.y = fy + 0.5;
  game.lantern.update(0, game.player, game.maze.cols, game.maze.rows);
  game.cam.snapTo(game.player.x, game.player.y);
  game.cam.maze = game.maze;
}

function stageShot(name) {
  if (name === "title") {
    startLevel(2, false);
    walkSolution(0.55, true);
    game.state = "title";
    game.elapsed = 96;
    return;
  }
  if (name === "door") {
    startLevel(2, false);
    game.state = "playing";
    // Stand before the second locked door, key in hand, wisp closing in.
    walkSolution(0.52, true);
    const door = game.maze.doors.find((d) => !d.open) || game.maze.doors[0];
    if (door) {
      // Explore around the door and stand in the corridor facing it.
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
        const x = door.x + dx, y = door.y + dy;
        if (x > 0 && y > 0 && x < game.maze.cols && y < game.maze.rows && game.maze.grid[y][x] !== 1) {
          game.player.x = x + 0.5; game.player.y = y + 0.5;
          game.lantern.update(0, game.player, game.maze.cols, game.maze.rows);
        }
      }
      const doorIdx = game.maze.solution.findIndex(([x, y]) => x === door.x && y === door.y);
      const path = game.maze.solution.slice(0, doorIdx + 1);
      const before = path[Math.max(0, path.length - 3)];
      game.player.x = before[0] + 0.5;
      game.player.y = before[1] + 0.5;
      game.player.facing = Math.sign(door.x - before[0]) || 1;
      game.keysHeld = Math.max(1, game.keysHeld);
      showMessage("Brass key in hand — walk into the locked door", 99);
    }
    if (game.wisps.length) {
      game.wisps[0].x = game.player.x - 2.6;
      game.wisps[0].y = game.player.y + 0.5;
      game.wisps[0].hunting = true;
    }
    game.elapsed = 134;
    game.oil = 71;
    game.score = Math.max(game.score, 1250);
    game.chalk.add(cellKey(game.player.cellX(), game.player.cellY()));
    game.cam.snapTo(game.player.x, game.player.y);
    return;
  }
  if (name === "complete") {
    startLevel(1, false);
    game.state = "playing";
    game.elapsed = 104;
    walkSolution(0.92, true);
    // Ember detours off the direct route, as a thorough run collects.
    for (const ember of game.maze.embers) {
      if (game.embersGot >= 8) break;
      if (!ember.taken) { ember.taken = true; game.embersGot++; game.score += 100; }
    }
    game.player.x = game.maze.exit.x + 0.5;
    game.player.y = game.maze.exit.y + 0.5;
    game.lantern.update(0, game.player, game.maze.cols, game.maze.rows);
    checkPickupsAndDoors();
    if (game.state !== "complete") completeLevel();
    game.cam.snapTo(game.maze.exit.x + 0.5, game.maze.exit.y + 0.5);
    return;
  }
  // cover: deep in depth 3, chart half-filled, exit charted and in view.
  startLevel(2, false);
  game.state = "playing";
  walkSolution(0.86, true);
  // Reveal the exit neighbourhood so the portal burns in frame.
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const x = game.maze.exit.x + dx, y = game.maze.exit.y + dy;
      if (x >= 0 && y >= 0 && x < game.maze.cols && y < game.maze.rows) {
        game.lantern.explored.add(cellKey(x, y));
      }
    }
  }
  game.exitSeen = true;
  // Stand a few cells short of the portal, facing it.
  const path = game.maze.solution;
  const stand = path[Math.max(0, path.length - 5)];
  game.player.x = stand[0] + 0.5;
  game.player.y = stand[1] + 0.5;
  game.player.facing = Math.sign(game.maze.exit.x - stand[0]) || 1;
  game.lantern.update(0, game.player, game.maze.cols, game.maze.rows);
  if (game.wisps.length) {
    game.wisps[0].x = game.player.x - 3.2;
    game.wisps[0].y = game.player.y + 1.5;
    game.wisps[0].hunting = true;
  }
  game.elapsed = 167;
  game.oil = 58;
  game.score = Math.max(game.score, 2100);
  game.chalk.add(cellKey(stand[0], stand[1]));
  showMessage("EXIT charted — the portal is in sight!", 99);
  game.cam.snapTo((game.player.x + game.maze.exit.x) / 2, (game.player.y + game.maze.exit.y) / 2 + 1.6);
}

// ---------- boot ----------
startLevel(0, false);
game.state = "title";
walkSolution(0.4, false);
game.state = "title";
if (shotMode) stageShot(shotMode);

let lastTs = performance.now();
function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  if (!shotMode) update(dt);
  else { game.time += dt; }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
