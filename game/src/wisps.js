// Wisps: pale flames that drift the corridors and hunt when the lantern
// comes close. A touch drinks oil, so a wrong turn into one costs the run.
import { bfsPath, cellKey } from "./maze-gen.js";

export class Wisp {
  constructor(x, y, rand) {
    this.x = x + 0.5; this.y = y + 0.5;
    this.homeX = x; this.homeY = y;
    this.path = null;
    this.repathIn = rand() * 0.6;
    this.phase = rand() * Math.PI * 2;
    this.hunting = false;
    this.rand = rand;
  }

  update(dt, grid, player, blockedDoors, events) {
    this.phase += dt * 3.1;
    const distToPlayer = Math.hypot(player.x - this.x, player.y - this.y);
    this.hunting = distToPlayer < 6.5;
    this.repathIn -= dt;
    if (this.repathIn <= 0) {
      this.repathIn = this.hunting ? 0.45 : 1.4;
      let tx, ty;
      if (this.hunting) {
        tx = player.cellX(); ty = player.cellY();
      } else {
        // Wander: pick a random reachable cell near home.
        tx = this.homeX + Math.floor(this.rand() * 11) - 5;
        ty = this.homeY + Math.floor(this.rand() * 11) - 5;
        tx = Math.max(1, Math.min(grid[0].length - 2, tx));
        ty = Math.max(1, Math.min(grid.length - 2, ty));
        if (grid[ty][tx] !== 0) { tx = this.homeX; ty = this.homeY; }
      }
      const path = bfsPath(grid, Math.floor(this.x), Math.floor(this.y), tx, ty, blockedDoors);
      this.path = path && path.length > 1 ? path.slice(1) : null;
    }
    const speed = this.hunting ? 2.55 : 1.35;
    if (this.path && this.path.length) {
      const [wx, wy] = this.path[0];
      const dx = wx + 0.5 - this.x, dy = wy + 0.5 - this.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.08) this.path.shift();
      else {
        this.x += dx / d * speed * dt;
        this.y += dy / d * speed * dt;
      }
    }
    if (distToPlayer < 0.52 && player.invulnerable <= 0) {
      events.push({ type: "wispTouch", wisp: this });
    }
    return distToPlayer;
  }

  cellKeyNow() { return cellKey(Math.floor(this.x), Math.floor(this.y)); }
}
