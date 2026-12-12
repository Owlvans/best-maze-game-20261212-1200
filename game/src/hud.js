// Heads-up display: the run timed and counted — clock, depth, embers, keys,
// steps, score and the oil bar that makes every wrong turn cost something.
import { roundRect } from "./minimap.js";

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

export function drawTopBar(ctx, w, game) {
  ctx.save();
  const grad = ctx.createLinearGradient(0, 0, 0, 66);
  grad.addColorStop(0, "#16223a");
  grad.addColorStop(1, "#0c1424");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, 66);
  ctx.fillStyle = "#f3c969";
  ctx.fillRect(0, 66, w, 2);

  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd98a";
  ctx.font = "800 25px Georgia, serif";
  ctx.fillText("LANTERN DEPTHS", 20, 32);
  ctx.fillStyle = "#9fb4d8";
  ctx.font = "600 14.5px system-ui, sans-serif";
  ctx.fillText("Depth " + (game.levelIndex + 1) + " · " + game.cfg.name, 20, 55);

  const stats = [
    ["TIME", formatTime(game.elapsed)],
    ["EMBERS", game.embersGot + " / " + game.maze.embers.length],
    ["KEYS", String(game.keysHeld)],
    ["STEPS", String(game.steps)],
    ["SCORE", String(game.score)],
  ];
  let x = 392;
  for (const [label, value] of stats) {
    ctx.fillStyle = "#7e93b8";
    ctx.font = "700 11.5px system-ui, sans-serif";
    ctx.fillText(label, x, 24);
    ctx.fillStyle = "#f4f8ff";
    ctx.font = "800 24px system-ui, sans-serif";
    ctx.fillText(value, x, 52);
    x += label === "EMBERS" ? 128 : label === "SCORE" ? 118 : 104;
  }

  // Oil bar: the run's clock-with-teeth.
  const oilX = 1002, oilW = 252;
  ctx.fillStyle = "#7e93b8";
  ctx.font = "700 11.5px system-ui, sans-serif";
  ctx.fillText("LANTERN OIL", oilX, 24);
  roundRect(ctx, oilX, 32, oilW, 20, 10);
  ctx.fillStyle = "#1a2740";
  ctx.fill();
  const share = Math.max(0, Math.min(1, game.oil / game.cfg.oil));
  if (share > 0) {
    roundRect(ctx, oilX + 2, 34, (oilW - 4) * share, 16, 8);
    const oilGrad = ctx.createLinearGradient(oilX, 0, oilX + oilW, 0);
    if (share < 0.22) { oilGrad.addColorStop(0, "#ff5a3c"); oilGrad.addColorStop(1, "#ff9a3c"); }
    else { oilGrad.addColorStop(0, "#ff8a2a"); oilGrad.addColorStop(1, "#ffd34d"); }
    ctx.fillStyle = oilGrad;
    ctx.fill();
  }
  ctx.strokeStyle = "#3a4f78";
  ctx.lineWidth = 1.5;
  roundRect(ctx, oilX, 32, oilW, 20, 10);
  ctx.stroke();
  ctx.font = "800 13px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.strokeStyle = "rgba(20,12,2,0.85)";
  ctx.lineWidth = 3;
  ctx.strokeText(Math.ceil(game.oil) + " oil", oilX + oilW / 2, 47);
  ctx.fillStyle = "#fff3d6";
  ctx.fillText(Math.ceil(game.oil) + " oil", oilX + oilW / 2, 47);
  ctx.restore();
}

export function drawSidePanel(ctx, box, game) {
  ctx.save();
  roundRect(ctx, box.x, box.y, box.w, box.h, 14);
  ctx.fillStyle = "#101827";
  ctx.fill();
  ctx.strokeStyle = "#2b3a55";
  ctx.lineWidth = 2;
  ctx.stroke();

  let y = box.y + 34;
  ctx.textAlign = "left";
  ctx.fillStyle = "#f3c969";
  ctx.font = "700 17px Georgia, serif";
  ctx.fillText("THE WAY DOWN", box.x + 16, y);
  y += 28;
  ctx.font = "600 15.5px system-ui, sans-serif";
  const lines = [
    ["Reach the teal EXIT portal", "#2dffcd"],
    ["Brass keys open locked doors", "#ffd34d"],
    ["Embers refill oil · +100 pts", "#ff9a3c"],
    ["Spikes and wisps drink oil", "#ff7a6b"],
    ["Wrong turns burn oil", "#c7d5ee"],
  ];
  for (const [text, color] of lines) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(box.x + 22, y - 5, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#dbe6f8";
    ctx.fillText(text, box.x + 36, y);
    y += 23;
  }
  y += 8;
  ctx.fillStyle = "#7e93b8";
  ctx.font = "700 12px system-ui, sans-serif";
  ctx.fillText("CONTROLS", box.x + 16, y);
  y += 24;
  ctx.fillStyle = "#c7d5ee";
  ctx.font = "600 14.5px system-ui, sans-serif";
  for (const line of [
    "WASD / arrows — walk · click — walk there",
    "C — chalk-mark · Shift — hurry",
    "P pause · H help · M mute",
  ]) { ctx.fillText(line, box.x + 16, y); y += 21; }

  ctx.restore();
}

export function wrapText(ctx, text, cx, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "";
  for (const word of words) {
    const trial = line ? line + " " + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, cx, y);
      y += lineHeight;
      line = word;
    } else line = trial;
  }
  if (line) ctx.fillText(line, cx, y);
  return y;
}

export function drawStars(ctx, cx, y, stars, size) {
  for (let i = 0; i < 3; i++) {
    const x = cx + (i - 1) * (size * 2.3);
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    for (let p = 0; p < 10; p++) {
      const r = p % 2 === 0 ? size : size * 0.45;
      const a = -Math.PI / 2 + p * Math.PI / 5;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (p === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    if (i < stars) {
      ctx.fillStyle = "#ffd34d";
      ctx.shadowColor = "rgba(255,190,60,0.8)";
      ctx.shadowBlur = 18;
      ctx.fill();
    } else {
      ctx.fillStyle = "#2b3a55";
      ctx.fill();
    }
    ctx.restore();
  }
}
