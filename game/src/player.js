// The lantern-bearer: acceleration movement with wall sliding, click-to-walk
// path following, and footstep dust so motion always answers at once.
import { bfsPath, cellKey, DOOR } from "./maze-gen.js";

export class Player {
  constructor(x, y) {
    this.x = x; this.y = y;           // in cell units, centre of the bearer
    this.vx = 0; this.vy = 0;
    this.radius = 0.30;
    this.facing = 1;
    this.walkCycle = 0;
    this.path = null;                  // click-to-move waypoints
    this.invulnerable = 0;
    this.lastCell = cellKey(Math.floor(x), Math.floor(y));
    this.stepDistance = 0;
  }

  cellX() { return Math.floor(this.x); }
  cellY() { return Math.floor(this.y); }

  solidAt(grid, cx, cy) {
    if (cy < 0 || cx < 0 || cy >= grid.length || cx >= grid[0].length) return true;
    const v = grid[cy][cx];
    return v === 1 || v === DOOR;
  }

  collides(grid, x, y) {
    const r = this.radius;
    for (const [cx, cy] of [
      [Math.floor(x - r), Math.floor(y - r)], [Math.floor(x + r), Math.floor(y - r)],
      [Math.floor(x - r), Math.floor(y + r)], [Math.floor(x + r), Math.floor(y + r)],
    ]) {
      if (!this.solidAt(grid, cx, cy)) continue;
      const nearX = Math.max(cx, Math.min(x, cx + 1));
      const nearY = Math.max(cy, Math.min(y, cy + 1));
      if ((x - nearX) ** 2 + (y - nearY) ** 2 < r * r) return true;
    }
    return false;
  }

  walkTo(grid, tx, ty, blockedDoors) {
    const path = bfsPath(grid, this.cellX(), this.cellY(), tx, ty, blockedDoors);
    if (path && path.length > 1) this.path = path.slice(1);
    return !!path;
  }

  // input: {x, y} desired direction, already normalised by the caller.
  update(dt, grid, input, events) {
    const SPEED = 4.6;        // cells per second
    const ACCEL = 34;
    const FRICTION = 11;
    let wantX = input.x, wantY = input.y;
    if ((wantX || wantY) && this.path) this.path = null;
    if (!wantX && !wantY && this.path && this.path.length) {
      const [wx, wy] = this.path[0];
      const dx = wx + 0.5 - this.x, dy = wy + 0.5 - this.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.09) this.path.shift();
      else { wantX = dx / d; wantY = dy / d; }
      if (!this.path.length) this.path = null;
    }
    if (wantX || wantY) {
      this.vx += wantX * ACCEL * dt;
      this.vy += wantY * ACCEL * dt;
      const sp = Math.hypot(this.vx, this.vy);
      if (sp > SPEED) { this.vx = this.vx / sp * SPEED; this.vy = this.vy / sp * SPEED; }
      if (Math.abs(wantX) > 0.1) this.facing = Math.sign(wantX);
    } else {
      const damp = Math.max(0, 1 - FRICTION * dt);
      this.vx *= damp; this.vy *= damp;
      if (Math.hypot(this.vx, this.vy) < 0.02) { this.vx = 0; this.vy = 0; }
    }
    // Axis-separated movement is what makes walls slide instead of stick.
    const nx = this.x + this.vx * dt;
    if (!this.collides(grid, nx, this.y)) this.x = nx; else this.vx = 0;
    const ny = this.y + this.vy * dt;
    if (!this.collides(grid, this.x, ny)) this.y = ny; else this.vy = 0;

    const speed = Math.hypot(this.vx, this.vy);
    this.walkCycle += speed * dt * 2.4;
    this.stepDistance += speed * dt;
    if (this.stepDistance > 0.55 && speed > 0.6) {
      this.stepDistance = 0;
      events.push({ type: "footstep", x: this.x, y: this.y + 0.32 });
    }
    const cell = cellKey(this.cellX(), this.cellY());
    if (cell !== this.lastCell) {
      this.lastCell = cell;
      events.push({ type: "enteredCell", x: this.cellX(), y: this.cellY() });
    }
    if (this.invulnerable > 0) this.invulnerable -= dt;
  }

  knockBack(fromX, fromY) {
    const dx = this.x - fromX, dy = this.y - fromY;
    const d = Math.hypot(dx, dy) || 1;
    this.vx = dx / d * 5.2;
    this.vy = dy / d * 5.2;
    this.path = null;
    this.invulnerable = 1.4;
  }
}
