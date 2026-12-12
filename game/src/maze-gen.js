// Seeded maze generation: recursive backtracker, braided loops, and a
// key-before-door placement that is provably solvable by construction.
export const WALL = 1;
export const FLOOR = 0;
export const DOOR = 2;
export const OPEN_DOOR = 3;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function cellKey(x, y) { return x + "," + y; }

export function isPassable(grid, x, y, doorsOpen) {
  if (y < 0 || x < 0 || y >= grid.length || x >= grid[0].length) return false;
  const v = grid[y][x];
  return v === FLOOR || v === OPEN_DOOR || (doorsOpen && v === DOOR);
}

// Breadth-first distances over passable cells; blocked holds "x,y" doors shut.
export function bfsDistances(grid, sx, sy, blocked) {
  const dist = new Map();
  const queue = [[sx, sy]];
  dist.set(cellKey(sx, sy), 0);
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    const d = dist.get(cellKey(x, y));
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = cellKey(nx, ny);
      if (dist.has(k) || (blocked && blocked.has(k))) continue;
      if (!isPassable(grid, nx, ny, false)) continue;
      dist.set(k, d + 1);
      queue.push([nx, ny]);
    }
  }
  return dist;
}

export function bfsPath(grid, sx, sy, tx, ty, blocked) {
  const prev = new Map();
  const queue = [[sx, sy]];
  prev.set(cellKey(sx, sy), null);
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    if (x === tx && y === ty) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = cellKey(nx, ny);
      if (prev.has(k) || (blocked && blocked.has(k))) continue;
      if (!isPassable(grid, nx, ny, false)) continue;
      prev.set(k, [x, y]);
      queue.push([nx, ny]);
    }
  }
  if (!prev.has(cellKey(tx, ty))) return null;
  const path = [];
  let cur = [tx, ty];
  while (cur) { path.push(cur); cur = prev.get(cellKey(cur[0], cur[1])); }
  return path.reverse();
}

function carveMaze(cols, rows, rand) {
  const grid = Array.from({ length: rows }, () => new Array(cols).fill(WALL));
  const stack = [[1, 1]];
  grid[1][1] = FLOOR;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const options = [];
    for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) {
      const nx = x + dx, ny = y + dy;
      if (nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && grid[ny][nx] === WALL) {
        options.push([nx, ny, x + dx / 2, y + dy / 2]);
      }
    }
    if (!options.length) { stack.pop(); continue; }
    const [nx, ny, wx, wy] = options[Math.floor(rand() * options.length)];
    grid[wy][wx] = FLOOR;
    grid[ny][nx] = FLOOR;
    stack.push([nx, ny]);
  }
  return grid;
}

function braidLoops(grid, cols, rows, rand, braid) {
  // Knock out some dead-end walls so wrong turns loop back instead of
  // always ending in a cul-de-sac: route choice, not just backtracking.
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (grid[y][x] !== FLOOR) continue;
      const walls = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => grid[y + dy][x + dx] === WALL);
      if (walls.length === 3 && rand() < braid * 3) {
        const [dx, dy] = walls[Math.floor(rand() * walls.length)];
        const nx = x + dx * 2, ny = y + dy * 2;
        if (nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1) grid[y + dy][x + dx] = FLOOR;
      }
    }
  }
}

function farthestCell(dist, exclude) {
  let best = null, bestD = -1;
  for (const [k, d] of dist) {
    if (exclude && exclude.has(k)) continue;
    if (d > bestD) { bestD = d; best = k.split(",").map(Number); }
  }
  return best;
}

function scatter(grid, dist, count, rand, taken, minDist, maxDist) {
  const cells = [];
  for (const [k, d] of dist) {
    if (d >= minDist && d <= maxDist && !taken.has(k)) cells.push(k.split(",").map(Number));
  }
  const out = [];
  while (out.length < count && cells.length) {
    const i = Math.floor(rand() * cells.length);
    const [x, y] = cells.splice(i, 1)[0];
    if (taken.has(cellKey(x, y))) continue;
    taken.add(cellKey(x, y));
    out.push({ x, y, taken: false });
  }
  return out;
}

// Build one depth. Doors sit on the solution path; each brass key is placed
// in the region reachable before its door, so the level always solves.
export function generateMaze(cfg, seed) {
  const rand = mulberry32(seed);
  const cols = cfg.cols % 2 ? cfg.cols : cfg.cols + 1;
  const rows = cfg.rows % 2 ? cfg.rows : cfg.rows + 1;
  const grid = carveMaze(cols, rows, rand);
  braidLoops(grid, cols, rows, rand, cfg.braid);

  const start = { x: 1, y: 1 };
  const fromStart = bfsDistances(grid, start.x, start.y, null);
  const exitCell = farthestCell(fromStart, new Set([cellKey(1, 1)]));
  const exit = { x: exitCell[0], y: exitCell[1] };
  const solution = bfsPath(grid, start.x, start.y, exit.x, exit.y, null);

  const taken = new Set([cellKey(start.x, start.y), cellKey(exit.x, exit.y)]);
  const doors = [];
  const keys = [];
  // Phase 1: doors on cut cells of the solution path — removing one must
  // disconnect start from exit, so no braided loop lets the player slip by.
  const doorBlocked = new Set();
  for (let i = 0; i < cfg.doors; i++) {
    const target = Math.floor(solution.length * (i + 1) / (cfg.doors + 1));
    let chosen = null;
    for (let off = 0; off < solution.length && !chosen; off++) {
      for (const idx of [target + off, target - off]) {
        if (idx < 4 || idx >= solution.length - 3) continue;
        const [dx, dy] = solution[idx];
        if (taken.has(cellKey(dx, dy))) continue;
        const trial = new Set(doorBlocked);
        trial.add(cellKey(dx, dy));
        const reach = bfsDistances(grid, start.x, start.y, trial);
        if (!reach.has(cellKey(exit.x, exit.y))) { chosen = [dx, dy]; break; }
      }
    }
    if (!chosen) break;
    const [dx, dy] = chosen;
    grid[dy][dx] = DOOR;
    doorBlocked.add(cellKey(dx, dy));
    taken.add(cellKey(dx, dy));
    doors.push({ x: dx, y: dy, open: false });
  }
  doors.sort((a, b) => solution.findIndex(([x, y]) => x === a.x && y === a.y)
    - solution.findIndex(([x, y]) => x === b.x && y === b.y));
  // Phase 2: each key in the region reachable with earlier doors open and
  // its own door (and later ones) still shut — solvable in order, always.
  for (let i = 0; i < doors.length; i++) {
    for (let j = 0; j < i; j++) grid[doors[j].y][doors[j].x] = OPEN_DOOR;
    const shut = new Set(doors.slice(i).map((d) => cellKey(d.x, d.y)));
    const reach = bfsDistances(grid, start.x, start.y, shut);
    let keySpots = [];
    for (const [k, d] of reach) {
      if (d > 6 && !taken.has(k)) keySpots.push([k, d]);
    }
    if (!keySpots.length) {
      for (const [k, d] of reach) if (d > 1 && !taken.has(k)) keySpots.push([k, d]);
    }
    keySpots.sort((a, b) => b[1] - a[1]);
    const pickFrom = keySpots.slice(0, Math.max(3, Math.floor(keySpots.length / 4)));
    const keyCell = pickFrom[Math.floor(rand() * pickFrom.length)][0].split(",").map(Number);
    taken.add(cellKey(keyCell[0], keyCell[1]));
    keys.push({ x: keyCell[0], y: keyCell[1], taken: false });
  }
  for (const d of doors) grid[d.y][d.x] = DOOR;

  for (const d of doors) grid[d.y][d.x] = OPEN_DOOR;
  const distAll = bfsDistances(grid, start.x, start.y, null);
  for (const d of doors) grid[d.y][d.x] = DOOR;
  const maxD = Math.max(...distAll.values());
  const embers = scatter(grid, distAll, cfg.embers, rand, taken, 4, maxD);
  const traps = scatter(grid, distAll, cfg.traps, rand, taken, 8, maxD)
    .map((t) => ({ x: t.x, y: t.y, sprung: false }));
  const wispSpawns = scatter(grid, distAll, cfg.wisps, rand, taken, Math.floor(maxD * 0.45), maxD);

  return { grid, cols, rows, start, exit, solution, doors, keys, embers, traps, wispSpawns, seed };
}

// Headless solvability proof used by the build checks: with keys collected
// in order, every door opens and the exit is reachable.
export function mazeIsSolvable(maze) {
  const blocked = new Set(maze.doors.map((d) => cellKey(d.x, d.y)));
  let at = [maze.start.x, maze.start.y];
  for (let i = 0; i < maze.doors.length; i++) {
    const reach = bfsDistances(maze.grid, at[0], at[1], blocked);
    const key = maze.keys[i];
    if (!key || !reach.has(cellKey(key.x, key.y))) return false;
    blocked.delete(cellKey(maze.doors[i].x, maze.doors[i].y));
    const doorGrid = maze.grid.map((row) => row.slice());
    doorGrid[maze.doors[i].y][maze.doors[i].x] = OPEN_DOOR;
    if (!bfsPath(doorGrid, key.x, key.y, maze.doors[i].x, maze.doors[i].y, blocked)) return false;
    at = [maze.doors[i].x, maze.doors[i].y];
    maze.grid[maze.doors[i].y][maze.doors[i].x] = OPEN_DOOR;
  }
  const ok = !!bfsPath(maze.grid, at[0], at[1], maze.exit.x, maze.exit.y, null);
  for (const d of maze.doors) maze.grid[d.y][d.x] = DOOR;
  return ok;
}
