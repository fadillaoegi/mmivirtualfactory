import { ANNEX, LAB, MEETING_TABLES, ROOF, type FloorNumber } from "@mmivf/shared";
import type { RefObject } from "react";
import { Props, Where, type Placement } from "../Props";
import { random } from "./realWarehouse";

/** Where the photoscanned props stand. Each replaces something the drawn version of the room has. */
const LAMPS: Placement[] = ([[2, -25.3], [11, -25.3], [2, -32.4], [11, -32.4]] as const).map(([x, z]) => ({ at: [x, ANNEX.gudangHeight - 0.85, z], scale: 1.1 }));
const near = (me: { x: number; z: number }) => me.z < -7.6;

const BENCH_TOP = 0.945;
const benchZ = LAB.benches.map((b) => (b.minZ + b.maxZ) / 2);
const GLASSWARE: Placement[] = benchZ.flatMap((z) => [-11.4, -8.6].map((x, i) => ({ at: [x, BENCH_TOP, z + 0.2] as const, ry: i ? 0.12 : -0.1, scale: 1.45 })));
const MICROSCOPES: Placement[] = benchZ.map((z) => ({ at: [-6.1, BENCH_TOP, z + 0.12], ry: -0.5, scale: 1.05 }));
const OWNER = MEETING_TABLES[2].find((t) => t.id === "owner")!;
const OWNER_CHAIRS: Placement[] = OWNER.seats.map((s) => ({ at: [s.x, 0, s.z], ry: s.ry, scale: 1.03 }));
const POTS: Placement[] = ([[-15.2, 9.8], [15.2, 9.8], [15.2, 3.8], [9.35, -6.65], [-6.35, -7.75], [-15.25, -10.25]] as const).map(([x, z], i) => ({ at: [x, 0.46, z], ry: i * 1.7, scale: 1.25 }));

const GARDEN_CHAIRS: Placement[] = MEETING_TABLES[4].flatMap((t) => t.seats.map((s) => ({ at: [s.x, 0, s.z] as const, ry: s.ry, scale: 1.05 })));
/** Rows of one plant in a roof planter (index into ROOF.planters). */
function rows(index: number, step: number, scale: number, y: number, seed: number): Placement[] {
  const b = ROOF.planters[index]!, r = random(seed), out: Placement[] = [];
  const nx = Math.max(1, Math.floor((b.maxX - b.minX - 0.35) / step)), nz = Math.max(1, Math.floor((b.maxZ - b.minZ - 0.35) / step));
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    const x = b.minX + 0.18 + ((b.maxX - b.minX - 0.36) / nx) * (i + 0.5 + (r() - 0.5) * 0.35), z = b.minZ + 0.18 + ((b.maxZ - b.minZ - 0.36) / nz) * (k + 0.5 + (r() - 0.5) * 0.35);
    out.push({ at: [x, y, z], ry: r() * 6.28, scale: scale * (0.8 + r() * 0.45) });
  }
  return out;
}
const SOIL = 0.6;
const ALOE = rows(0, 0.62, 3.6, SOIL - 0.5, 3);
const CENTELLA = rows(1, 0.4, 2.6, SOIL, 4);
const ROSES = rows(2, 0.44, 1.75, SOIL, 5);
const TEA = rows(4, 0.36, 1.75, SOIL, 6);

export function RealProps({ floor, selfPos }: { floor: FloorNumber; selfPos: RefObject<{ x: number; z: number }> }) {
  if (floor === 1) return <Where selfPos={selfPos} shown={near}><Props id="bay-lamp" places={LAMPS} /></Where>;
  if (floor === 2) {
    return (
      <>
        <Props id="glassware" places={GLASSWARE_SOUTH} />
        <Props id="microscope" places={MICROSCOPE_SOUTH} />
        {/* on the bench that steps aside for the owner's room */}
        <Where selfPos={selfPos} shown={(me) => !(me.x < -1.2 && me.z < -6.9)}>
          <Props id="glassware" places={GLASSWARE_NORTH} />
          <Props id="microscope" places={MICROSCOPE_NORTH} />
        </Where>
        <Props id="dining-chair" places={OWNER_CHAIRS} />
        <Props id="cabinet" places={CABINET} />
        <Props id="money-tree" places={POTS} />
        <Props id="camera" places={CAMERA} />
      </>
    );
  }
  if (floor === 4) {
    return (
      <>
        <Props id="garden-chair" places={GARDEN_CHAIRS} />
        <Props id="aloe" places={ALOE} />
        <Props id="sorrel" places={CENTELLA} />
        <Props id="periwinkle" places={ROSES} />
        <Props id="shrub" places={TEA} />
      </>
    );
  }
  return null;
}
const GLASSWARE_SOUTH = GLASSWARE.slice(2), MICROSCOPE_SOUTH = MICROSCOPES.slice(1);
const GLASSWARE_NORTH = GLASSWARE.slice(0, 2), MICROSCOPE_NORTH = MICROSCOPES.slice(0, 1);
const CABINET: Placement[] = [{ at: [-4.3, 0, -10.6], scale: 1.12 }];
const CAMERA: Placement[] = [{ at: [LAB.corridor.westWallNorth.maxX + 0.2, 2.62, -10.55], ry: 0.6 }];
