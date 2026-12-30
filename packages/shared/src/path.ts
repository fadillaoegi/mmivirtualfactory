import type { Layout, Vec2 } from "./layout";
import { constrainToWorld } from "./movement";

/** Fine enough for the narrowest opening (0.4 m of free width beside the floor-2 lift). */
const CELL = 0.2;

interface Grid {
  cols: number;
  rows: number;
  free: Uint8Array;
}
const grids = new WeakMap<Layout, Grid>();

export function isFree(p: Vec2, layout: Layout): boolean {
  const q = constrainToWorld(p, layout);
  return Math.hypot(q.x - p.x, q.z - p.z) < 1e-4;
}

const at = (layout: Layout, col: number, row: number): Vec2 => ({ x: layout.bounds.minX + (col + 0.5) * CELL, z: layout.bounds.minZ + (row + 0.5) * CELL });

function gridOf(layout: Layout): Grid {
  const known = grids.get(layout);
  if (known) return known;
  const cols = Math.floor((layout.bounds.maxX - layout.bounds.minX) / CELL);
  const rows = Math.floor((layout.bounds.maxZ - layout.bounds.minZ) / CELL);
  const free = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (isFree(at(layout, c, r), layout)) free[r * cols + c] = 1;
  const grid = { cols, rows, free };
  grids.set(layout, grid);
  return grid;
}

/** Straight walk from a to b without touching anything. */
export function clearLine(a: Vec2, b: Vec2, layout: Layout): boolean {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.08);
  for (let i = 0; i <= steps; i++) {
    const t = steps === 0 ? 0 : i / steps;
    if (!isFree({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, layout)) return false;
  }
  return true;
}

function nearestFree(p: Vec2, layout: Layout, grid: Grid): number {
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < grid.free.length; i++) {
    if (!grid.free[i]) continue;
    const q = at(layout, i % grid.cols, Math.floor(i / grid.cols));
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/**
 * Walkable corner points from `from` to `to` (excluding `from`), or null when there is no way.
 * A* over a grid of the floor's free cells, then straightened.
 */
export function findPath(layout: Layout, from: Vec2, to: Vec2): Vec2[] | null {
  if (clearLine(from, to, layout)) return [to];
  const grid = gridOf(layout);
  const { cols, rows, free } = grid;
  const start = nearestFree(from, layout, grid);
  const goal = nearestFree(to, layout, grid);
  if (start < 0 || goal < 0) return null;

  const cost = new Float64Array(free.length).fill(Infinity);
  const prev = new Int32Array(free.length).fill(-1);
  const goalCol = goal % cols;
  const goalRow = Math.floor(goal / cols);
  const rest = (i: number) => Math.hypot((i % cols) - goalCol, Math.floor(i / cols) - goalRow);

  // Binary heap of [priority, cell].
  const heap: [number, number][] = [[rest(start), start]];
  const push = (item: [number, number]) => {
    let i = heap.push(item) - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if ((heap[up] as [number, number])[0] <= item[0]) break;
      heap[i] = heap[up] as [number, number];
      i = up;
    }
    heap[i] = item;
  };
  const pop = (): [number, number] => {
    const top = heap[0] as [number, number];
    const last = heap.pop() as [number, number];
    if (heap.length > 0) {
      let i = 0;
      for (;;) {
        let kid = 2 * i + 1;
        if (kid >= heap.length) break;
        if (kid + 1 < heap.length && (heap[kid + 1] as [number, number])[0] < (heap[kid] as [number, number])[0]) kid += 1;
        if ((heap[kid] as [number, number])[0] >= last[0]) break;
        heap[i] = heap[kid] as [number, number];
        i = kid;
      }
      heap[i] = last;
    }
    return top;
  };

  cost[start] = 0;
  while (heap.length > 0) {
    const [priority, cell] = pop();
    if (cell === goal) break;
    if (priority > (cost[cell] as number) + rest(cell) + 1e-9) continue; // superseded entry
    const c = cell % cols;
    const r = Math.floor(cell / cols);
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nc = c + dc;
        const nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
        const next = nr * cols + nc;
        // No cutting corners: both neighbours of a diagonal step must be free.
        if (!free[next] || !free[r * cols + nc] || !free[nr * cols + c]) continue;
        const g = (cost[cell] as number) + Math.hypot(dr, dc);
        if (g >= (cost[next] as number)) continue;
        cost[next] = g;
        prev[next] = cell;
        push([g + rest(next), next]);
      }
    }
  }
  if (goal !== start && prev[goal] === -1) return null;

  const cells: Vec2[] = [];
  for (let i = goal; i !== -1; i = prev[i] as number) cells.unshift(at(layout, i % cols, Math.floor(i / cols)));
  if (isFree(to, layout)) cells.push(to);

  // Keep only the corners: from each point, jump to the furthest one still in a clear line.
  const path: Vec2[] = [];
  let here = from;
  let i = 0;
  while (i < cells.length) {
    let far = i;
    for (let j = cells.length - 1; j > i; j--) {
      if (clearLine(here, cells[j] as Vec2, layout)) {
        far = j;
        break;
      }
    }
    here = cells[far] as Vec2;
    path.push(here);
    i = far + 1;
  }
  return path;
}

export function pathLength(from: Vec2, path: readonly Vec2[]): number {
  let total = 0;
  let here = from;
  for (const p of path) {
    total += Math.hypot(p.x - here.x, p.z - here.z);
    here = p;
  }
  return total;
}
