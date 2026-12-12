// Level table for Lantern Depths: every depth is larger, darker and meaner
// for a stated reason, so the run gets harder in ways the player can feel.
export const LEVELS = [
  { name: "The First Descent", cols: 25, rows: 17, lantern: 5.6, doors: 1, embers: 8,  traps: 3,  wisps: 0, oil: 100, braid: 0.10 },
  { name: "Cold Galleries",    cols: 29, rows: 19, lantern: 5.0, doors: 1, embers: 10, traps: 5,  wisps: 1, oil: 100, braid: 0.09 },
  { name: "The Brass Warren",  cols: 33, rows: 21, lantern: 4.5, doors: 2, embers: 12, traps: 7,  wisps: 2, oil: 105, braid: 0.08 },
  { name: "Wisp Hollow",       cols: 37, rows: 23, lantern: 4.1, doors: 2, embers: 14, traps: 9,  wisps: 3, oil: 110, braid: 0.07 },
  { name: "The Drowned Stair", cols: 41, rows: 25, lantern: 3.7, doors: 3, embers: 16, traps: 11, wisps: 3, oil: 115, braid: 0.06 },
  { name: "Heart of the Deep", cols: 45, rows: 27, lantern: 3.4, doors: 3, embers: 18, traps: 13, wisps: 4, oil: 120, braid: 0.05 },
];

export function levelConfig(index) {
  if (index < LEVELS.length) return LEVELS[index];
  const extra = index - LEVELS.length + 1;
  const last = LEVELS[LEVELS.length - 1];
  return {
    name: "The Endless Deep " + extra,
    cols: last.cols + extra * 2,
    rows: last.rows + extra * 2,
    lantern: Math.max(2.9, last.lantern - extra * 0.12),
    doors: 3,
    embers: last.embers + extra * 2,
    traps: last.traps + extra * 2,
    wisps: Math.min(6, last.wisps + extra),
    oil: last.oil + extra * 5,
    braid: 0.05,
  };
}
