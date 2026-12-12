// Rendering the depth: bevelled stone walls, worn floor flags, the brass
// doors, ember flames, spike traps, wisps, the hooded bearer and the exit
// portal — one charcoal-navy + amber + teal palette throughout.
import { WALL, DOOR, OPEN_DOOR } from "./maze-gen.js";
import { roundRect } from "./minimap.js";

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

export class Camera {
  constructor(view) {
    this.view = view;      // {x, y, w, h} screen box for the maze
    this.cell = 46;
    this.cx = 0; this.cy = 0;
    this.shake = 0;
  }

  follow(player, maze, dt) {
    const tx = player.x, ty = player.y;
    const k = dt === 0 ? 1 : Math.min(1, dt * 7);
    this.cx += (tx - this.cx) * k;
    this.cy += (ty - this.cy) * k;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 2.6);
    this.maze = maze;
  }

  snapTo(x, y) { this.cx = x; this.cy = y; }

  offsetX() {
    const halfW = this.view.w / this.cell / 2;
    let cx = this.cx;
    if (this.maze && this.maze.cols > halfW * 2) cx = Math.max(halfW - 3, Math.min(this.maze.cols - halfW + 3, cx));
    else if (this.maze) cx = this.maze.cols / 2;
    const shakeX = this.shake ? (Math.random() - 0.5) * this.shake * 14 : 0;
    return this.view.x + this.view.w / 2 - cx * this.cell + shakeX;
  }

  offsetY() {
    const halfH = this.view.h / this.cell / 2;
    let cy = this.cy;
    if (this.maze && this.maze.rows > halfH * 2) cy = Math.max(halfH - 2.5, Math.min(this.maze.rows - halfH + 2.5, cy));
    else if (this.maze) cy = this.maze.rows / 2;
    const shakeY = this.shake ? (Math.random() - 0.5) * this.shake * 14 : 0;
    return this.view.y + this.view.h / 2 - cy * this.cell + shakeY;
  }

  toScreenX(cellX) { return this.offsetX() + cellX * this.cell; }
  toScreenY(cellY) { return this.offsetY() + cellY * this.cell; }
  get x() { return this.view.x; }
  get y() { return this.view.y; }
  get w() { return this.view.w; }
  get h() { return this.view.h; }
}

export function drawMaze(ctx, cam, game) {
  const { maze, lantern, time } = game;
  const cell = cam.cell;
  ctx.save();
  ctx.beginPath();
  ctx.rect(cam.view.x, cam.view.y, cam.view.w, cam.view.h);
  ctx.clip();
  ctx.fillStyle = "#05080f";
  ctx.fillRect(cam.view.x, cam.view.y, cam.view.w, cam.view.h);

  const x0 = Math.max(0, Math.floor((cam.view.x - cam.offsetX()) / cell) - 1);
  const x1 = Math.min(maze.cols - 1, Math.ceil((cam.view.x + cam.view.w - cam.offsetX()) / cell) + 1);
  const y0 = Math.max(0, Math.floor((cam.view.y - cam.offsetY()) / cell) - 1);
  const y1 = Math.min(maze.rows - 1, Math.ceil((cam.view.y + cam.view.h - cam.offsetY()) / cell) + 1);

  // Floors first, then walls with a lit top edge so corridors read instantly.
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const sx = cam.toScreenX(x), sy = cam.toScreenY(y);
      if (!lantern.isExplored(x, y)) {
        ctx.fillStyle = maze.grid[y][x] === WALL ? "#111b2f" : "#0a1120";
        ctx.fillRect(sx, sy, cell, cell);
        continue;
      }
      if (maze.grid[y][x] === WALL) continue;
      drawFloorTile(ctx, sx, sy, cell, x, y);
    }
  }
  drawChalkMarks(ctx, cam, game);
  drawTraps(ctx, cam, game);
  drawEmbers(ctx, cam, game);
  drawKeys(ctx, cam, game);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (!lantern.isExplored(x, y)) continue;
      const v = maze.grid[y][x];
      const sx = cam.toScreenX(x), sy = cam.toScreenY(y);
      if (v === WALL) drawStoneWall(ctx, sx, sy, cell, x, y, maze);
      else if (v === DOOR) drawLockedDoor(ctx, sx, sy, cell, time);
      else if (v === OPEN_DOOR) drawOpenDoor(ctx, sx, sy, cell);
    }
  }
  drawExitPortal(ctx, cam, game);
  drawClickPath(ctx, cam, game);
  for (const wisp of game.wisps) drawWisp(ctx, cam, wisp, time);
  drawParticles(ctx, cam, game);
  drawBearer(ctx, cam, game);
  ctx.restore();

  // Frame around the maze view.
  ctx.strokeStyle = "#2b3a55";
  ctx.lineWidth = 2;
  roundRect(ctx, cam.view.x, cam.view.y, cam.view.w, cam.view.h, 14);
  ctx.stroke();
}

function drawFloorTile(ctx, sx, sy, cell, x, y) {
  const checker = (x + y) % 2 === 0;
  ctx.fillStyle = checker ? "#2e4066" : "#283a5e";
  ctx.fillRect(sx, sy, cell, cell);
  ctx.strokeStyle = "rgba(70,95,140,0.35)";
  ctx.lineWidth = 1;
  ctx.strokeRect(sx + 0.5, sy + 0.5, cell - 1, cell - 1);
  const h = hash2(x, y);
  if (h > 0.72) {
    ctx.fillStyle = "rgba(120,150,200,0.13)";
    ctx.beginPath();
    ctx.ellipse(sx + cell * (0.25 + h * 0.5), sy + cell * 0.62, cell * 0.16, cell * 0.07, h, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStoneWall(ctx, sx, sy, cell, x, y, maze) {
  const h = hash2(x * 3 + 1, y * 5 + 2);
  const grad = ctx.createLinearGradient(sx, sy, sx, sy + cell);
  grad.addColorStop(0, h > 0.5 ? "#35486e" : "#2f4062");
  grad.addColorStop(0.24, "#24334f");
  grad.addColorStop(1, "#141f33");
  ctx.fillStyle = grad;
  ctx.fillRect(sx, sy, cell, cell);
  // Lit cap where the wall meets a corridor below it.
  const below = y + 1 < maze.rows ? maze.grid[y + 1][x] : WALL;
  ctx.fillStyle = "rgba(190,214,255,0.34)";
  ctx.fillRect(sx, sy, cell, 4);
  if (below !== WALL) {
    ctx.fillStyle = "rgba(10,16,28,0.55)";
    ctx.fillRect(sx, sy + cell - 7, cell, 7);
    ctx.fillStyle = "rgba(255,190,100,0.20)";
    ctx.fillRect(sx, sy + cell - 9, cell, 2);
  }
  // Brick seams, offset per row.
  ctx.strokeStyle = "rgba(12,20,36,0.65)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(sx, sy + cell * 0.52);
  ctx.lineTo(sx + cell, sy + cell * 0.52);
  const seam = sx + cell * (y % 2 ? 0.34 : 0.66);
  ctx.moveTo(seam, sy + 4);
  ctx.lineTo(seam, sy + cell * 0.52);
  const seam2 = sx + cell * (y % 2 ? 0.72 : 0.3);
  ctx.moveTo(seam2, sy + cell * 0.52);
  ctx.lineTo(seam2, sy + cell);
  ctx.stroke();
  if (h > 0.8) {
    ctx.strokeStyle = "rgba(140,175,230,0.28)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(sx + cell * 0.2, sy + cell * 0.2);
    ctx.lineTo(sx + cell * 0.38, sy + cell * 0.44);
    ctx.lineTo(sx + cell * 0.3, sy + cell * 0.66);
    ctx.stroke();
  }
}

function drawLockedDoor(ctx, sx, sy, cell, time) {
  ctx.fillStyle = "#4a3410";
  ctx.fillRect(sx, sy, cell, cell);
  const grad = ctx.createLinearGradient(sx, sy, sx + cell, sy);
  grad.addColorStop(0, "#8a5f1c");
  grad.addColorStop(0.5, "#d9a441");
  grad.addColorStop(1, "#8a5f1c");
  ctx.fillStyle = grad;
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(sx + 5 + i * (cell - 10) / 3 - 3, sy + 3, 6, cell - 6);
  }
  ctx.fillStyle = "#6e4c14";
  ctx.fillRect(sx + 2, sy + cell * 0.16, cell - 4, 7);
  ctx.fillRect(sx + 2, sy + cell * 0.76, cell - 4, 7);
  // Padlock with a breathing glint.
  const cx = sx + cell / 2, cy = sy + cell / 2;
  ctx.strokeStyle = "#ffe9b0";
  ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.arc(cx, cy - 4, 8, Math.PI, 0); ctx.stroke();
  roundRect(ctx, cx - 11, cy - 5, 22, 19, 4);
  ctx.fillStyle = "#f0b93e";
  ctx.fill();
  ctx.strokeStyle = "#7a5410";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#4a3410";
  ctx.beginPath(); ctx.arc(cx, cy + 3, 3.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(cx - 1.8, cy + 3, 3.6, 6);
  const glint = 0.35 + Math.sin(time * 2.4) * 0.3;
  ctx.fillStyle = "rgba(255,244,200," + glint + ")";
  ctx.beginPath(); ctx.arc(cx - 6, cy, 2.6, 0, Math.PI * 2); ctx.fill();
}

function drawOpenDoor(ctx, sx, sy, cell) {
  ctx.fillStyle = "rgba(120,90,35,0.35)";
  ctx.fillRect(sx + 3, sy + 3, 7, cell - 6);
  ctx.fillRect(sx + cell - 10, sy + 3, 7, cell - 6);
}

function drawExitPortal(ctx, cam, game) {
  const { maze, lantern, time } = game;
  if (!lantern.isExplored(maze.exit.x, maze.exit.y)) return;
  const cx = cam.toScreenX(maze.exit.x + 0.5);
  const cy = cam.toScreenY(maze.exit.y + 0.5);
  const cell = cam.cell;
  // Light beam so the way out is findable at a glance, even shrunk.
  const beam = ctx.createLinearGradient(cx, cy - cell * 2.4, cx, cy);
  beam.addColorStop(0, "rgba(45,255,205,0)");
  beam.addColorStop(1, "rgba(45,255,205,0.30)");
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(cx - cell * 0.34, cy);
  ctx.lineTo(cx - cell * 0.12, cy - cell * 2.4);
  ctx.lineTo(cx + cell * 0.12, cy - cell * 2.4);
  ctx.lineTo(cx + cell * 0.34, cy);
  ctx.closePath();
  ctx.fill();
  // Stone arch.
  ctx.strokeStyle = "#5b719c";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(cx, cy + cell * 0.32, cell * 0.46, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = "#46587c";
  ctx.fillRect(cx - cell * 0.5, cy - cell * 0.1, 9, cell * 0.55);
  ctx.fillRect(cx + cell * 0.5 - 9, cy - cell * 0.1, 9, cell * 0.55);
  // Swirling teal disc.
  const pulse = 1 + Math.sin(time * 3) * 0.07;
  const disc = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 0.42 * pulse);
  disc.addColorStop(0, "#d8fff4");
  disc.addColorStop(0.35, "#2dffcd");
  disc.addColorStop(0.8, "rgba(20,190,160,0.75)");
  disc.addColorStop(1, "rgba(10,120,110,0.15)");
  ctx.fillStyle = disc;
  ctx.beginPath(); ctx.arc(cx, cy, cell * 0.42 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(220,255,246,0.9)";
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 3; i++) {
    const a0 = time * 1.8 + i * (Math.PI * 2 / 3);
    ctx.beginPath();
    ctx.arc(cx, cy, cell * (0.18 + i * 0.09), a0, a0 + 1.7);
    ctx.stroke();
  }
  // EXIT sign above the arch.
  ctx.fillStyle = "#06231c";
  roundRect(ctx, cx - 31, cy - cell * 0.98, 62, 24, 7);
  ctx.fill();
  ctx.strokeStyle = "#2dffcd";
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = "#2dffcd";
  ctx.font = "800 16px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("EXIT", cx, cy - cell * 0.98 + 17);
}

function drawKeys(ctx, cam, game) {
  for (const key of game.maze.keys) {
    if (key.taken || !game.lantern.isExplored(key.x, key.y)) continue;
    const cx = cam.toScreenX(key.x + 0.5);
    const cy = cam.toScreenY(key.y + 0.5) + Math.sin(game.time * 2.6 + key.x) * 4;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 30);
    glow.addColorStop(0, "rgba(255,211,77,0.45)");
    glow.addColorStop(1, "rgba(255,211,77,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(cx - 30, cy - 30, 60, 60);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.6);
    ctx.strokeStyle = "#ffd34d";
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(-9, 0, 8, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-2, 0); ctx.lineTo(17, 0); ctx.stroke();
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(11, 0); ctx.lineTo(11, 8);
    ctx.moveTo(17, 0); ctx.lineTo(17, 10);
    ctx.stroke();
    ctx.restore();
  }
}

function drawEmbers(ctx, cam, game) {
  for (const ember of game.maze.embers) {
    if (ember.taken || !game.lantern.isExplored(ember.x, ember.y)) continue;
    const cx = cam.toScreenX(ember.x + 0.5);
    const cy = cam.toScreenY(ember.y + 0.5);
    const flick = Math.sin(game.time * 7 + ember.x * 2.1 + ember.y) * 2;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 26);
    glow.addColorStop(0, "rgba(255,154,60,0.5)");
    glow.addColorStop(1, "rgba(255,154,60,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(cx - 26, cy - 26, 52, 52);
    ctx.fillStyle = "#3a2410";
    ctx.beginPath(); ctx.ellipse(cx, cy + 9, 10, 4.5, 0, 0, Math.PI * 2); ctx.fill();
    flame(ctx, cx, cy + 8, 15 + flick, "#ff7a2a");
    flame(ctx, cx, cy + 8, 9.5 + flick * 0.6, "#ffb042");
    flame(ctx, cx, cy + 8, 5, "#ffe9b0");
  }
}

export function flame(ctx, cx, baseY, height, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx - height * 0.42, baseY);
  ctx.quadraticCurveTo(cx - height * 0.4, baseY - height * 0.55, cx, baseY - height);
  ctx.quadraticCurveTo(cx + height * 0.4, baseY - height * 0.55, cx + height * 0.42, baseY);
  ctx.quadraticCurveTo(cx, baseY + height * 0.14, cx - height * 0.42, baseY);
  ctx.fill();
}

function drawTraps(ctx, cam, game) {
  for (const trap of game.maze.traps) {
    if (!game.lantern.isExplored(trap.x, trap.y)) continue;
    const sx = cam.toScreenX(trap.x), sy = cam.toScreenY(trap.y);
    const cell = cam.cell;
    ctx.fillStyle = trap.sprung ? "#2a1c1c" : "#241d2e";
    ctx.fillRect(sx + 5, sy + 5, cell - 10, cell - 10);
    ctx.strokeStyle = trap.sprung ? "#6e3a3a" : "#8a5a6e";
    ctx.lineWidth = 1.6;
    ctx.strokeRect(sx + 5, sy + 5, cell - 10, cell - 10);
    const up = trap.sprung ? 15 : 8 + Math.sin(game.time * 1.7 + trap.x) * 1.4;
    ctx.fillStyle = trap.sprung ? "#d8dee9" : "#9fb0c8";
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 2; j++) {
        const px = sx + cell * (0.28 + i * 0.22);
        const py = sy + cell * (0.42 + j * 0.34);
        ctx.beginPath();
        ctx.moveTo(px - 5, py);
        ctx.lineTo(px, py - up);
        ctx.lineTo(px + 5, py);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
}

function drawChalkMarks(ctx, cam, game) {
  ctx.strokeStyle = "rgba(232,238,252,0.9)";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  for (const k of game.chalk) {
    const [x, y] = k.split(",").map(Number);
    if (!game.lantern.isExplored(x, y)) continue;
    const cx = cam.toScreenX(x + 0.5), cy = cam.toScreenY(y + 0.5);
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - 8); ctx.lineTo(cx + 8, cy + 8);
    ctx.moveTo(cx + 8, cy - 8); ctx.lineTo(cx - 8, cy + 8);
    ctx.stroke();
  }
}

function drawClickPath(ctx, cam, game) {
  const path = game.player.path;
  if (!path || !path.length) return;
  ctx.fillStyle = "rgba(255,211,77,0.85)";
  for (const [x, y] of path) {
    ctx.beginPath();
    ctx.arc(cam.toScreenX(x + 0.5), cam.toScreenY(y + 0.5), 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWisp(ctx, cam, wisp, time) {
  if (wisp.x < 0) return;
  const cx = cam.toScreenX(wisp.x);
  const cy = cam.toScreenY(wisp.y) + Math.sin(wisp.phase) * 4;
  const hunting = wisp.hunting;
  const glowColor = hunting ? "rgba(255,90,90," : "rgba(140,220,255,";
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 42);
  glow.addColorStop(0, glowColor + "0.5)");
  glow.addColorStop(1, glowColor + "0)");
  ctx.fillStyle = glow;
  ctx.fillRect(cx - 42, cy - 42, 84, 84);
  flame(ctx, cx, cy + 16, 34, hunting ? "rgba(255,110,90,0.92)" : "rgba(150,225,255,0.92)");
  flame(ctx, cx, cy + 15, 22, hunting ? "#ffc4a3" : "#dff6ff");
  // Eyes: two dark slits that widen when hunting.
  ctx.fillStyle = "#10203a";
  const ew = hunting ? 3.4 : 2.4;
  ctx.beginPath(); ctx.ellipse(cx - 5.5, cy - 2, ew, ew * 1.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + 5.5, cy - 2, ew, ew * 1.5, 0, 0, Math.PI * 2); ctx.fill();
  if (hunting) {
    ctx.fillStyle = "#ff6b5a";
    ctx.font = "800 15px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("!", cx, cy - 26 + Math.sin(time * 6) * 2);
  }
}

function drawParticles(ctx, cam, game) {
  for (const p of game.particles) {
    const sx = cam.toScreenX(p.x), sy = cam.toScreenY(p.y);
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(sx, sy, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawBearer(ctx, cam, game) {
  const player = game.player;
  const cx = cam.toScreenX(player.x);
  const cy = cam.toScreenY(player.y);
  const bob = Math.abs(Math.sin(player.walkCycle * Math.PI)) * 3;
  const blink = player.invulnerable > 0 && Math.floor(game.time * 12) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.45;
  // Shadow.
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath(); ctx.ellipse(cx, cy + 17, 15, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  // Cloak.
  const cloak = ctx.createLinearGradient(cx, cy - 20, cx, cy + 18);
  cloak.addColorStop(0, "#3a9a8f");
  cloak.addColorStop(1, "#1d5a5e");
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 21 - bob);
  ctx.quadraticCurveTo(cx + 15, cy - 8 - bob, cx + 13, cy + 16);
  ctx.quadraticCurveTo(cx, cy + 20, cx - 13, cy + 16);
  ctx.quadraticCurveTo(cx - 15, cy - 8 - bob, cx, cy - 21 - bob);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,211,77,0.55)";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Hood and face in lantern light.
  ctx.fillStyle = "#f2c894";
  ctx.beginPath(); ctx.arc(cx, cy - 11 - bob, 8.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#245a56";
  ctx.beginPath(); ctx.arc(cx, cy - 13.5 - bob, 10.6, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  ctx.fillStyle = "#20304a";
  ctx.beginPath(); ctx.arc(cx - 3.2 + player.facing * 1.6, cy - 10.5 - bob, 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 3.2 + player.facing * 1.6, cy - 10.5 - bob, 1.5, 0, Math.PI * 2); ctx.fill();
  // Scarf.
  ctx.fillStyle = "#e8a33d";
  roundRect(ctx, cx - 8, cy - 4.5 - bob, 16, 5.5, 2.7);
  ctx.fill();
  // The lantern, held out toward facing.
  const lx = cx + player.facing * 17;
  const ly = cy + 4 - bob + Math.sin(player.walkCycle * Math.PI * 2) * 1.6;
  ctx.strokeStyle = "#c98a2d";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(cx + player.facing * 8, cy + 2 - bob);
  ctx.lineTo(lx, ly - 9);
  ctx.stroke();
  const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, 34);
  glow.addColorStop(0, "rgba(255,190,80,0.75)");
  glow.addColorStop(1, "rgba(255,150,50,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(lx - 34, ly - 34, 68, 68);
  ctx.fillStyle = "#5a3d12";
  roundRect(ctx, lx - 7, ly - 10, 14, 20, 3);
  ctx.fill();
  ctx.fillStyle = "#ffd98a";
  roundRect(ctx, lx - 4.6, ly - 6.5, 9.2, 13, 2);
  ctx.fill();
  flame(ctx, lx, ly + 5.5, 10, "#ff9a3c");
  ctx.restore();
}
