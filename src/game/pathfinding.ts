/**
 * Recast Navigation Equivalent — Fast Grid-based A* Pathfinding (NavMesh/NavGrid).
 * Lets Cyber-Zombies and Shadow Strike patrolling guards dynamically navigate around
 * cover barriers instead of clipping blindly through walls.
 */

export interface GridPoint {
  cx: number;
  cz: number;
}

export interface WorldPoint {
  x: number;
  z: number;
}

export class NavGrid {
  private readonly minX: number;
  private readonly minZ: number;
  private readonly cellSize: number;
  private readonly cols: number;
  private readonly rows: number;
  private readonly blocked: Uint8Array;

  constructor(minX: number, maxX: number, minZ: number, maxZ: number, cellSize = 2.0) {
    this.minX = minX;
    this.minZ = minZ;
    this.cellSize = cellSize;
    this.cols = Math.max(2, Math.ceil((maxX - minX) / cellSize));
    this.rows = Math.max(2, Math.ceil((maxZ - minZ) / cellSize));
    this.blocked = new Uint8Array(this.cols * this.rows);
  }

  public clearObstacles(): void {
    this.blocked.fill(0);
  }

  public addObstacleRect(centerX: number, centerZ: number, halfW: number, halfD: number): void {
    const x0 = Math.max(0, Math.floor((centerX - halfW - this.minX) / this.cellSize));
    const x1 = Math.min(this.cols - 1, Math.floor((centerX + halfW - this.minX) / this.cellSize));
    const z0 = Math.max(0, Math.floor((centerZ - halfD - this.minZ) / this.cellSize));
    const z1 = Math.min(this.rows - 1, Math.floor((centerZ + halfD - this.minZ) / this.cellSize));

    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        this.blocked[z * this.cols + x] = 1;
      }
    }
  }

  private toCell(x: number, z: number): GridPoint {
    const cx = Math.max(0, Math.min(this.cols - 1, Math.floor((x - this.minX) / this.cellSize)));
    const cz = Math.max(0, Math.min(this.rows - 1, Math.floor((z - this.minZ) / this.cellSize)));
    return { cx, cz };
  }

  private toWorld(cx: number, cz: number): WorldPoint {
    return {
      x: this.minX + (cx + 0.5) * this.cellSize,
      z: this.minZ + (cz + 0.5) * this.cellSize,
    };
  }

  public isBlockedWorld(x: number, z: number): boolean {
    const { cx, cz } = this.toCell(x, z);
    return this.blocked[cz * this.cols + cx] === 1;
  }

  /**
   * Computes a smooth waypoint list from start to goal avoiding blocked cover cells.
   * Uses 8-directional A* with capped iterations to guarantee sub-millisecond runtime.
   */
  public findPath(startX: number, startZ: number, goalX: number, goalZ: number, maxSteps = 96): WorldPoint[] {
    const start = this.toCell(startX, startZ);
    const goal = this.toCell(goalX, goalZ);
    if (start.cx === goal.cx && start.cz === goal.cz) {
      return [{ x: goalX, z: goalZ }];
    }

    const total = this.cols * this.rows;
    const gScore = new Float32Array(total).fill(1e9);
    const fScore = new Float32Array(total).fill(1e9);
    const parent = new Int32Array(total).fill(-1);
    const closed = new Uint8Array(total);
    const open: number[] = [];

    const idx = (x: number, z: number) => z * this.cols + x;
    const sIdx = idx(start.cx, start.cz);
    const gIdx = idx(goal.cx, goal.cz);

    const hCost = (x: number, z: number) => Math.hypot(goal.cx - x, goal.cz - z);
    gScore[sIdx] = 0;
    fScore[sIdx] = hCost(start.cx, start.cz);
    open.push(sIdx);

    const dirs: ReadonlyArray<[number, number, number]> = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414],
    ];

    let bestIdx = sIdx;
    let bestH = hCost(start.cx, start.cz);
    let steps = 0;

    while (open.length > 0 && steps < maxSteps) {
      steps += 1;
      let minPos = 0;
      for (let i = 1; i < open.length; i++) {
        if (fScore[open[i]] < fScore[open[minPos]]) minPos = i;
      }
      const current = open.splice(minPos, 1)[0];
      if (current === gIdx) {
        bestIdx = current;
        break;
      }

      closed[current] = 1;
      const cx = current % this.cols;
      const cz = Math.floor(current / this.cols);

      const curH = hCost(cx, cz);
      if (curH < bestH) {
        bestH = curH;
        bestIdx = current;
      }

      for (const [dx, dz, cost] of dirs) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nx >= this.cols || nz < 0 || nz >= this.rows) continue;
        const nIdx = idx(nx, nz);
        if (closed[nIdx]) continue;
        if (this.blocked[nIdx] && nIdx !== gIdx) continue;

        const tentativeG = gScore[current] + cost;
        if (tentativeG < gScore[nIdx]) {
          parent[nIdx] = current;
          gScore[nIdx] = tentativeG;
          fScore[nIdx] = tentativeG + hCost(nx, nz);
          if (!open.includes(nIdx)) open.push(nIdx);
        }
      }
    }

    const waypoints: WorldPoint[] = [];
    let cur = bestIdx;
    while (cur !== -1 && cur !== sIdx) {
      const cx = cur % this.cols;
      const cz = Math.floor(cur / this.cols);
      waypoints.push(this.toWorld(cx, cz));
      cur = parent[cur];
    }
    waypoints.reverse();
    return waypoints;
  }
}
