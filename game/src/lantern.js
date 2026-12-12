// Lantern light and fog of war: a flickering warm radius around the bearer,
// explored stone stays dimly remembered, the rest is honest darkness.
import { cellKey } from "./maze-gen.js";

export class Lantern {
  constructor(radiusCells) {
    this.radius = radiusCells;
    this.explored = new Set();
    this.flicker = 0;
    this.time = 0;
  }

  update(dt, player, cols, rows) {
    this.time += dt;
    // Layered sines read as flame flutter without random jitter.
    this.flicker = Math.sin(this.time * 11.3) * 0.05
      + Math.sin(this.time * 23.7 + 1.7) * 0.035
      + Math.sin(this.time * 5.1 + 0.4) * 0.045;
    const r = this.radius;
    const x0 = Math.max(0, Math.floor(player.x - r - 1));
    const x1 = Math.min(cols - 1, Math.ceil(player.x + r + 1));
    const y0 = Math.max(0, Math.floor(player.y - r - 1));
    const y1 = Math.min(rows - 1, Math.ceil(player.y + r + 1));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x + 0.5 - player.x, y + 0.5 - player.y);
        if (d < r + 0.6) this.explored.add(cellKey(x, y));
      }
    }
  }

  isExplored(x, y) { return this.explored.has(cellKey(x, y)); }

  exploredShare(cols, rows) {
    return this.explored.size / (cols * rows);
  }

  // Darkness overlay: radial gradient punched around the bearer, plus a
  // faint teal counter-glow where the exit portal burns through the fog.
  drawDarkness(ctx, view, player, exit, exitSeen, oilShare) {
    const px = view.toScreenX(player.x);
    const py = view.toScreenY(player.y);
    const lightR = this.radius * view.cell * (0.72 + 0.28 * oilShare) * (1 + this.flicker);
    const grad = ctx.createRadialGradient(px, py, lightR * 0.18, px, py, lightR);
    grad.addColorStop(0, "rgba(4,6,14,0)");
    grad.addColorStop(0.55, "rgba(4,6,14,0.06)");
    grad.addColorStop(0.82, "rgba(3,5,12,0.34)");
    grad.addColorStop(1, "rgba(2,4,10,0.60)");
    ctx.save();
    ctx.beginPath();
    ctx.rect(view.x, view.y, view.w, view.h);
    ctx.clip();
    ctx.fillStyle = grad;
    ctx.fillRect(view.x, view.y, view.w, view.h);
    // Warm halo so the lantern itself feels like the light source.
    const warm = ctx.createRadialGradient(px, py, 0, px, py, lightR * 0.85);
    warm.addColorStop(0, "rgba(255,176,66,0.20)");
    warm.addColorStop(0.5, "rgba(255,140,40,0.07)");
    warm.addColorStop(1, "rgba(255,120,30,0)");
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = warm;
    ctx.fillRect(view.x, view.y, view.w, view.h);
    if (exitSeen) {
      const ex = view.toScreenX(exit.x + 0.5);
      const ey = view.toScreenY(exit.y + 0.5);
      const pulse = 0.75 + Math.sin(this.time * 2.6) * 0.25;
      const teal = ctx.createRadialGradient(ex, ey, 0, ex, ey, view.cell * 2.6 * pulse);
      teal.addColorStop(0, "rgba(45,255,205,0.34)");
      teal.addColorStop(1, "rgba(45,255,205,0)");
      ctx.fillStyle = teal;
      ctx.fillRect(ex - view.cell * 3, ey - view.cell * 3, view.cell * 6, view.cell * 6);
    }
    ctx.restore();
  }
}
