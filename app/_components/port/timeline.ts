// One timeline drives the whole sequence. Units are metres and radians.
// Mirrored by tools/port-render/build.py, which renders the frames: change both together.
// The flat-top tower crane stands at the origin and slews clockwise, carrying the slung container to the truck.

export const C_LEN = 6.058; // 20 ft ISO container
export const C_H = 2.591;
export const C_W = 2.438;

export const MAST_TOP = 30; // top of the lattice mast / slewing ring
export const ROPE_TOP = MAST_TOP + 1.35; // hoist rope sheaves on the trolley (Katze)
export const HOOK_DROP = 1.6; // from the bottom of the ropes to the hook's sling point
export const SLING = 3.4; // vertical reach of the four-leg sling

export const PICK_R = 24; // radius at which the container hangs when the sequence opens
export const START_BOTTOM = 4; // already slung and lifted at frame 0
export const GROUND_BOTTOM = 0.15; // legacy: only the unused port/scene.tsx still reads this
export const CLEAR_BOTTOM = 8; // hoisted clear of the truck
export const DECK_TOP = 1.52; // twistlock height of the skeletal trailer
export const SLEW_END = (100 * Math.PI) / 180;
export const DROP_R = 18;
export const TRUCK_EXIT = 60;
export const SLACK = 0.5; // hook above the roof while the master link is taken off

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => {
  const t = clamp01(v);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const seg = (p: number, a: number, b: number) => smooth((p - a) / (b - a));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export type CraneState = {
  slew: number;
  radius: number;
  hookY: number; // world height of the hook's sling point
  containerBottom: number;
  attached: boolean;
  loaded: boolean;
  truckD: number;
  free: number; // 0..1, how freely the load may swing
  status: string;
  state: "idle" | "busy" | "done";
};

export function stateAt(p: number): CraneState {
  const slew = lerp(0, SLEW_END, seg(p, 0.16, 0.5));
  const radius = lerp(PICK_R, DROP_R, seg(p, 0.2, 0.47));

  let containerBottom = lerp(START_BOTTOM, CLEAR_BOTTOM, seg(p, 0.04, 0.16));
  if (p >= 0.5) {
    // inch the load down at the end, the way an operator would
    const t = clamp01((p - 0.5) / 0.2);
    containerBottom = lerp(CLEAR_BOTTOM, DECK_TOP, 1 - Math.pow(1 - smooth(t), 1.7));
  }

  // The container is slung from the first frame. On the truck the legs slacken, the master link is
  // laid on the roof and the hook rises clear before the truck pulls away.
  const roof1 = DECK_TOP + C_H;
  let hookY: number;
  if (p < 0.7) hookY = containerBottom + C_H + SLING;
  else if (p < 0.76) hookY = lerp(roof1 + SLING, roof1 + SLACK, seg(p, 0.7, 0.73));
  else hookY = lerp(roof1 + SLACK, roof1 + SLACK + 12, seg(p, 0.76, 0.88));

  const attached = p < 0.73;
  const loaded = p < 0.7;
  const truckD = lerp(0, TRUCK_EXIT, Math.pow(seg(p, 0.86, 1), 1.5));
  const free = clamp01((p - 0.05) / 0.04) * (1 - clamp01((p - 0.58) / 0.06));

  const status =
    p < 0.04 ? "STANDBY" :
    p < 0.16 ? "HOISTING" :
    p < 0.5 ? "SLEWING" :
    p < 0.7 ? "LOWERING" :
    p < 0.73 ? "LANDED" :
    p < 0.86 ? "UNHOOKED" : "DISPATCHED";
  const state = p < 0.04 ? "idle" : p < 0.73 ? "busy" : "done";

  return { slew, radius, hookY, containerBottom, attached, loaded, truckD, free, status, state };
}

export { clamp01, smooth, lerp };
