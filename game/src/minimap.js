// The chart: a parchment-dark map in the side panel that fills in cell by
// cell as the lantern explores, with the bearer, keys, doors and the exit
// marked once seen. This is the run's memory made visible.
import { WALL, DOOR, OPEN_DOOR, cellKey } from "./maze-gen.js";

export function drawMinimap(ctx, box, game) {
  const { maze, lantern, player } = game;
  ctx.save();
  // Panel
  roundRect(ctx, box.x, box.y, box.w, box.h, 14);
  ctx.fillStyle = "#101827";
  ctx.fill();
  ctx.strokeStyle = "#2b3a55";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#f3c969";
  ctx.font = "700 17px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText("CHART OF THE DEPTH", box.x + 16, box.y + 28);
  const share = Math.round(lantern.exploredShare(maze.cols, maze.rows) * 100);
  ctx.fillStyle = "#9fb4d8";
  ctx.font = "600 15px system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(share + "% charted", box.x + box.w - 16, box.y + 28);

  const mapX = box.x + 14, mapY = box.y + 40;
  const mapW = box.w - 28, mapH = box.h - 96;
  const cell = Math.min(mapW / maze.cols, mapH / maze.rows);
  const ox = mapX + (mapW - cell * maze.cols) / 2;
  const oy = mapY + (mapH - cell * maze.rows) / 2;

  ctx.fillStyle = "#070d18";
  ctx.fillRect(ox - 3, oy - 3, cell * maze.cols + 6, cell * maze.rows + 6);

  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!lantern.isExplored(x, y)) continue;
      const v = maze.grid[y][x];
      if (v === WALL) ctx.fillStyle = "#223354";
      else if (v === DOOR) ctx.fillStyle = "#c98a2d";
      else if (v === OPEN_DOOR) ctx.fillStyle = "#6e5626";
      else ctx.fillStyle = "#6d88b8";
      ctx.fillRect(ox + x * cell, oy + y * cell, Math.ceil(cell), Math.ceil(cell));
    }
  }

  // Chalk marks the player left at junctions.
  ctx.fillStyle = "#e8eefc";
  for (const k of game.chalk) {
    const [x, y] = k.split(",").map(Number);
    ctx.beginPath();
    ctx.arc(ox + (x + 0.5) * cell, oy + (y + 0.5) * cell, Math.max(1.6, cell * 0.16), 0, Math.PI * 2);
    ctx.fill();
  }

  // Seen keys and embers.
  for (const key of maze.keys) {
    if (key.taken || !lantern.isExplored(key.x, key.y)) continue;
    drawMapDot(ctx, ox + (key.x + 0.5) * cell, oy + (key.y + 0.5) * cell, Math.max(2.4, cell * 0.3), "#ffd34d", "#7a5410");
  }
  for (const ember of maze.embers) {
    if (ember.taken || !lantern.isExplored(ember.x, ember.y)) continue;
    drawMapDot(ctx, ox + (ember.x + 0.5) * cell, oy + (ember.y + 0.5) * cell, Math.max(1.7, cell * 0.2), "#ff9a3c", null);
  }

  // The way out, once the lantern has seen it: a pulsing teal ring + EXIT.
  if (game.exitSeen) {
    const ex = ox + (maze.exit.x + 0.5) * cell;
    const ey = oy + (maze.exit.y + 0.5) * cell;
    const pulse = 1 + Math.sin(game.time * 3.2) * 0.22;
    ctx.strokeStyle = "#2dffcd";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(ex, ey, Math.max(5, cell * 0.85) * pulse, 0, Math.PI * 2);
    ctx.stroke();
    drawMapDot(ctx, ex, ey, Math.max(3, cell * 0.42), "#2dffcd", "#06382c");
    ctx.fillStyle = "#2dffcd";
    ctx.font = "800 13px system-ui, sans-serif";
    ctx.textAlign = "center";
    const labelY = ey > oy + cell * maze.rows - 18 ? ey - 12 : ey + 20;
    ctx.fillText("EXIT", ex, labelY);
  }

  // Start marker.
  ctx.fillStyle = "#8fa8cf";
  ctx.font = "700 11px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("IN", ox + (maze.start.x + 0.5) * cell, oy + (maze.start.y + 0.5) * cell + 4);

  // The bearer: amber dot with a white core and a soft ring.
  const px = ox + player.x * cell, py = oy + player.y * cell;
  ctx.strokeStyle = "rgba(255,190,80,0.75)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(px, py, Math.max(5, cell * 0.8), 0, Math.PI * 2); ctx.stroke();
  drawMapDot(ctx, px, py, Math.max(3.2, cell * 0.45), "#ffb042", "#fff3d6");

  // Legend row.
  const ly = box.y + box.h - 22;
  ctx.textAlign = "left";
  ctx.font = "600 13.5px system-ui, sans-serif";
  legendItem(ctx, box.x + 16, ly, "#ffb042", "you");
  legendItem(ctx, box.x + 78, ly, "#2dffcd", "exit");
  legendItem(ctx, box.x + 142, ly, "#ffd34d", "key");
  legendItem(ctx, box.x + 204, ly, "#ff9a3c", "ember");
  legendItem(ctx, box.x + 282, ly, "#c98a2d", "door");
  ctx.restore();
}

function drawMapDot(ctx, x, y, r, fill, core) {
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  if (core) {
    ctx.fillStyle = core;
    ctx.beginPath(); ctx.arc(x, y, r * 0.45, 0, Math.PI * 2); ctx.fill();
  }
}

function legendItem(ctx, x, y, color, label) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x + 5, y - 4, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#c7d5ee";
  ctx.fillText(label, x + 14, y);
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export { cellKey };
