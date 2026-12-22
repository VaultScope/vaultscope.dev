import { animate } from "motion/react";
import { setLine, type Cell } from "./pixel-font";
import { fragmentShader, vertexShader } from "./shaders";

export type Look = "code" | "blocks";
/** A line on the wall of code. `tints` holds one digit per character, see syntax() in shaders.ts. */
export type CodeLine = { text: string; tints: string; app: number };
/** `dim` marks a placeholder, `caret` puts a blinking cursor behind the name. */
export type Address = { name: string; dim?: boolean; caret?: boolean };

const DOMAIN = "vaultscope.dev";
const LINE_HEIGHT = 11;
const FLOATS = 14;
const FIELD_ROWS = 62;
const CODE_COLUMN = 42;
const CODE_LINES = 9;
const LAND_FRONT = 27;

type Mesh = { array: WebGLVertexArrayObject; buffer: WebGLBuffer; count: number };
type Letter = Cell & { order: number; tint: number };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Always the same number for the same place, so the landscape never jumps. */
function random(x: number, y: number) {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
}
function noise(x: number, y: number) {
  const column = Math.floor(x);
  const row = Math.floor(y);
  const u = smooth(0, 1, x - column);
  const v = smooth(0, 1, y - row);
  const top = random(column, row) * (1 - u) + random(column + 1, row) * u;
  const bottom = random(column, row + 1) * (1 - u) + random(column + 1, row + 1) * u;
  return top * (1 - v) + bottom * v;
}

/** Top of the ground at a place: flat below the address, falling towards the viewer, hills behind. */
function ground(x: number, z: number, half: number) {
  const rough = noise(x / 9 + 40, z / 9) * 0.65 + noise(x / 3.5, z / 3.5 + 90) * 0.35;
  const front = -3 - smooth(3, 24, z) * 5 + (rough - 0.5) * 5 * smooth(3, 12, z);
  const sides = 0.42 + 0.58 * smooth(half * 0.35, half * 1.15, Math.abs(x));
  const hills = smooth(-5, -34, z) * (noise(x / 17 + 7, z / 15 + 3) * 24 + rough * 7) * sides;
  return Math.round(z >= 0 ? front : -3 + hills + (rough - 0.5) * 3 * smooth(-3, -10, z));
}

const frame = () => new Promise(resolve => requestAnimationFrame(resolve));

async function compile(gl: WebGL2RenderingContext) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexShader], [gl.FRAGMENT_SHADER, fragmentShader]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  // Asking for the result too early would block the page until the driver is done.
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  while (parallel && !gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) await frame();
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  if (process.env.NODE_ENV !== "production") {
    for (const shader of gl.getAttachedShaders(program) ?? []) console.error(gl.getShaderInfoLog(shader));
  }
  return null;
}

function cube() {
  const data: number[] = [];
  const faces = [
    [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
    [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
    [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
    [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
    [[0, 1, 0], [1, 0, 0], [0, 0, -1]],
    [[0, -1, 0], [1, 0, 0], [0, 0, 1]]
  ];
  for (const [normal, right, up] of faces) {
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      for (let axis = 0; axis < 3; axis++) data.push((normal[axis] + right[axis] * u + up[axis] * v) / 2);
      data.push(...normal);
    }
  }
  return new Float32Array(data);
}

/**
 * Draws an address out of cells. As code, the cells are characters of the app catalog and the
 * address is selected in them. As blocks, the same cells form a landscape at night and the
 * address stands in it. Rendering stops whenever nothing moves or the canvas is off screen.
 */
export class BlockWorld {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly places = new Map<string, WebGLUniformLocation | null>();
  private readonly corners: WebGLBuffer;
  private readonly glyphs: WebGLTexture;
  private readonly field: Mesh;
  private readonly letters: Mesh;
  private readonly ledge: Mesh;
  private readonly cleanup: (() => void)[] = [];
  private readonly running = new Map<string, { stop: () => void }>();

  private address: Address = { name: "" };
  private cells: Letter[] = [];
  private width = 100;
  private lines = 1;
  private columns = 0;
  private fieldKey = "";
  private firstLine = 0;
  private size = { width: 1, height: 1 };
  private slotBox = { x: 0, y: 0, width: 1, height: 1 };
  private frame = 0;
  private visible = false;
  private started = performance.now();
  /** Share of the full resolution. Goes down on devices that can't keep up. */
  private quality = 1;
  private pace = { last: 0, sum: 0, frames: 0 };
  private pointer = { x: 0, y: 0, on: 0, wantX: 0, wantY: 0, want: 0 };
  /** Everything that can be animated. */
  private readonly now = { world: 0, build: 0, pulse: 0, span: 100, app: -1 };

  static async create(canvas: HTMLCanvasElement, slot: HTMLElement, code: CodeLine[], options: { still: boolean; look: Look; font: string }) {
    const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true });
    if (!gl) return null;
    const program = await compile(gl);
    return program ? new BlockWorld(canvas, slot, code, options, gl, program) : null;
  }

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly slot: HTMLElement,
    private readonly code: CodeLine[],
    private readonly options: { still: boolean; look: Look; font: string },
    gl: WebGL2RenderingContext,
    program: WebGLProgram
  ) {
    this.gl = gl;
    this.program = program;
    this.now.world = options.look === "blocks" ? 1 : 0;
    this.corners = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corners);
    gl.bufferData(gl.ARRAY_BUFFER, cube(), gl.STATIC_DRAW);
    this.field = this.mesh();
    this.letters = this.mesh();
    this.ledge = this.mesh();
    this.glyphs = gl.createTexture();
    this.drawGlyphs();
    document.fonts.load(`500 40px ${options.font}`).then(() => this.drawGlyphs(), () => {});

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const resize = new ResizeObserver(() => this.layout());
    resize.observe(canvas);
    resize.observe(slot);
    const watch = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.request();
    });
    watch.observe(canvas);
    this.cleanup.push(() => resize.disconnect(), () => watch.disconnect());
    this.listen();
  }

  /* ------------------------------------------------------------ What the page can do */

  /** Changes the address. Cells that stay where they are keep standing, new ones wait for build(). */
  setAddress(address: Address, keep = false) {
    this.address = address;
    const standing = new Set(keep ? this.cells.map(cell => `${cell.x},${cell.y},${cell.tint}`) : []);
    const narrow = this.slot.clientWidth < 620;
    const [root, end] = DOMAIN.split(".");
    const rows = narrow ? [address.name, `.${root}`, `.${end}`] : [`${address.name}.${DOMAIN}`];
    const placed = rows.map(row => setLine(row));
    const nameWidth = setLine(address.name).width;
    // The cursor gets a gap of its own between the name and the dot.
    if (address.caret && !narrow) {
      placed[0].cells.forEach(cell => void (cell.x >= nameWidth && (cell.x += 2)));
      placed[0].width += 2;
    }
    this.lines = rows.length;
    this.width = Math.max(...placed.map(line => line.width), narrow ? 1 : 84);

    this.cells = placed.flatMap((line, index) => {
      const lift = (rows.length - 1 - index) * LINE_HEIGHT;
      return line.cells.map(cell => {
        const y = cell.y + lift;
        const tint = address.dim && index === 0 && cell.x < nameWidth ? 8 : 0;
        const order = standing.has(`${cell.x},${y},${tint}`) ? -1 : clamp((cell.x / this.width) * 0.62 + ((cell.y + 2) / 9) * 0.2 + random(cell.x, y) * 0.18, 0, 1);
        return { x: cell.x, y, order, tint };
      });
    });
    if (address.caret) {
      const lift = (rows.length - 1) * LINE_HEIGHT;
      for (let y = -1; y <= 6; y++) this.cells.push({ x: nameWidth + 1, y: y + lift, order: -1, tint: 9 });
    }

    this.fillLetters();
    this.layout();
    if (keep) this.tween("span", this.width, 0.5);
    else this.set("span", this.width);
  }

  /** Lets the address grow to a share of its cells. */
  build(to: number, seconds: number, delay = 0) {
    return this.tween("build", to, seconds, delay);
  }

  /** Grows only the cells that setAddress() didn't find standing already. */
  rebuild(seconds: number) {
    this.set("build", 0);
    return this.tween("build", 1, seconds);
  }

  show(look: Look) {
    return this.tween("world", look === "blocks" ? 1 : 0, 1.9, 0, "linear");
  }

  /** One wave through the whole field: the address is live. */
  pulse() {
    if (this.options.still) return;
    this.now.pulse = 0.001;
    this.tween("pulse", 1, 1.7, 0, [0.2, 0.5, 0.5, 1]).then(() => this.set("pulse", 0));
  }

  /** Puts one app's lines below the address and brightens them. */
  choose(app: number) {
    this.now.app = app;
    if (app >= 0 && this.firstLine !== app * CODE_LINES) {
      this.firstLine = app * CODE_LINES;
      this.fillField(this.columns);
    }
    this.request();
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.running.forEach(animation => animation.stop());
    this.cleanup.forEach(clean => clean());
    const { gl } = this;
    for (const { array, buffer } of [this.field, this.letters, this.ledge]) {
      gl.deleteVertexArray(array);
      gl.deleteBuffer(buffer);
    }
    gl.deleteBuffer(this.corners);
    gl.deleteTexture(this.glyphs);
    gl.deleteProgram(this.program);
  }

  /* ------------------------------------------------------------ Motion */

  private set(key: keyof BlockWorld["now"], value: number) {
    this.running.get(key)?.stop();
    this.now[key] = value;
    this.request();
  }

  private tween(key: keyof BlockWorld["now"], to: number, seconds: number, delay = 0, ease: "linear" | [number, number, number, number] = [0.3, 0, 0.2, 1]): Promise<void> {
    this.running.get(key)?.stop();
    if (this.options.still || this.now[key] === to) {
      this.set(key, to);
      return Promise.resolve();
    }
    return new Promise(resolve => {
      const animation = animate(this.now[key], to, {
        duration: seconds,
        delay,
        ease,
        onUpdate: value => {
          this.now[key] = value;
          this.request();
        },
        onComplete: resolve,
        onStop: resolve
      });
      this.running.set(key, animation);
    });
  }

  private listen() {
    if (this.options.still || !window.matchMedia("(hover: hover)").matches) return;
    const area = this.canvas.parentElement ?? this.canvas;
    const move = (event: PointerEvent) => {
      const box = this.canvas.getBoundingClientRect();
      this.pointer.wantX = ((event.clientX - box.left) / box.width) * 2 - 1;
      this.pointer.wantY = 1 - ((event.clientY - box.top) / box.height) * 2;
      if (this.pointer.want === 0 && this.pointer.on < 0.02) {
        this.pointer.x = this.pointer.wantX;
        this.pointer.y = this.pointer.wantY;
      }
      this.pointer.want = 1;
      this.request();
    };
    const leave = () => {
      this.pointer.want = 0;
      this.request();
    };
    area.addEventListener("pointermove", move);
    area.addEventListener("pointerleave", leave);
    this.cleanup.push(() => {
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerleave", leave);
    });
  }

  private request() {
    if (this.visible && !this.frame) this.frame = requestAnimationFrame(this.draw);
  }

  /* ------------------------------------------------------------ Geometry */

  private mesh(): Mesh {
    const { gl } = this;
    const array = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corners);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    let offset = 0;
    [3, 3, 3, 4, 1].forEach((length, index) => {
      gl.enableVertexAttribArray(index + 2);
      gl.vertexAttribPointer(index + 2, length, gl.FLOAT, false, FLOATS * 4, offset * 4);
      gl.vertexAttribDivisor(index + 2, 1);
      offset += length;
    });
    gl.bindVertexArray(null);
    return { array, buffer, count: 0 };
  }

  private fill(mesh: Mesh, data: number[]) {
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, mesh.buffer);
    this.gl.bufferData(this.gl.ARRAY_BUFFER, new Float32Array(data), this.gl.DYNAMIC_DRAW);
    mesh.count = data.length / FLOATS;
  }

  /** The character on the wall at a place, counted from the address. */
  private characterAt(x: number, y: number) {
    const fromLeft = Math.floor(x + this.width / 2);
    const column = Math.floor(fromLeft / CODE_COLUMN);
    const offset = fromLeft - column * CODE_COLUMN;
    // The code leaves a gap for the address, and the chosen app starts right below its name.
    const top = (this.lines - 1) * LINE_HEIGHT + 8;
    if (y > -5 && y < top) return { glyph: 0, tint: 0, app: -1 };
    const row = (y < 0 ? -5 - y : top - 1 - y) + this.firstLine + column * 6 * CODE_LINES;
    const index = ((row % this.code.length) + this.code.length) % this.code.length;
    const line = this.code[index];
    const character = line?.text.charCodeAt(offset);
    if (!line || offset < 0 || !character || character < 33 || character > 126) return { glyph: 0, tint: 0, app: line?.app ?? -1 };
    return { glyph: character - 32, tint: Number(line.tints[offset]), app: line.app };
  }

  private middle() {
    return ((this.lines - 1) * LINE_HEIGHT + 4) / 2;
  }

  private fillLetters() {
    const letters: number[] = [];
    const taken = new Set<string>();
    for (const cell of this.cells) {
      taken.add(`${cell.x},${cell.y}`);
      const x = cell.x + 0.5;
      const { glyph } = this.characterAt(Math.round(cell.x - this.width / 2), cell.y);
      letters.push(x, cell.y, 0.6, x, cell.y, 0, 1, 1, cell.tint === 9 ? 0.6 : 1.6, random(cell.x, cell.y), cell.order, glyph, cell.tint, -1);
    }
    this.fill(this.letters, letters);

    // Something for the letters to stand on. Descenders are set into it.
    const ledge: number[] = [];
    for (let line = 0; line < this.lines; line++) {
      const lift = line * LINE_HEIGHT;
      for (let x = -3; x < this.width + 3; x++) {
        for (const y of [-1, -2]) {
          if (taken.has(`${x},${y + lift}`)) continue;
          ledge.push(x + 0.5, y + lift, 0, x + 0.5, y + lift, 0, 1, 1, 2, random(x, y + 50), clamp(x / this.width, 0, 1) * 0.5, 0, 0, -1);
        }
      }
    }
    this.fill(this.ledge, ledge);
  }

  private fillField(columns: number) {
    const half = this.width / 2;
    const key = `${columns}/${this.lines}/${Math.round(half / 8)}/${this.firstLine}`;
    if (key === this.fieldKey || columns === 0) return;
    this.fieldKey = key;
    this.columns = columns;
    const middle = this.middle();
    const data: number[] = [];
    // Nearest rows first, so the horizon can fade out without showing what is behind it.
    for (let row = 0; row < FIELD_ROWS; row++) {
      const z = LAND_FRONT - row;
      const y = Math.round(middle) - FIELD_ROWS / 2 + row;
      for (let column = 0; column < columns; column++) {
        const x = column - columns / 2 + 0.5;
        const top = ground(x, z, half);
        const tall = z > 0 ? 7 : 12;
        const { glyph, tint, app } = this.characterAt(Math.floor(x), y);
        data.push(x, y, 0, x, top - tall / 2 + 0.5, z, 1, tall, 1, random(column, row), 0, glyph, tint, app);
      }
    }
    this.fill(this.field, data);
    this.fillLetters();
  }

  private drawGlyphs() {
    const { gl } = this;
    const cell = 64;
    const sheet = document.createElement("canvas");
    sheet.width = cell * 16;
    sheet.height = cell * 6;
    const pen = sheet.getContext("2d");
    if (!pen) return;
    pen.fillStyle = "#fff";
    pen.font = `500 ${cell * 0.96}px ${this.options.font}`;
    pen.textAlign = "center";
    pen.textBaseline = "alphabetic";
    for (let index = 1; index < 95; index++) {
      // The cells are square, so the narrow characters of a code font are drawn a little wider.
      pen.setTransform(1.32, 0, 0, 1, ((index % 16) + 0.5) * cell, (Math.floor(index / 16) + 0.78) * cell);
      pen.fillText(String.fromCharCode(32 + index), 0, 0);
    }
    gl.bindTexture(gl.TEXTURE_2D, this.glyphs);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.request();
  }

  private layout() {
    const canvas = this.canvas.getBoundingClientRect();
    const slot = this.slot.getBoundingClientRect();
    if (canvas.width === 0 || slot.width === 0) return;
    if (slot.width < 620 !== this.lines > 1 && this.address.name) {
      this.lines = slot.width < 620 ? 3 : 1;
      this.setAddress(this.address);
      return;
    }
    this.size = { width: canvas.width, height: canvas.height };
    this.slotBox = { x: slot.left - canvas.left, y: slot.top - canvas.top, width: slot.width, height: slot.height };
    const density = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(5_500_000 / (canvas.width * canvas.height))) * this.quality;
    const width = Math.round(canvas.width * density);
    const height = Math.round(canvas.height * density);
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    this.fillField(Math.ceil((canvas.width / slot.width) * this.width * 0.76) * 2);
    this.request();
  }

  /* ------------------------------------------------------------ Drawing */

  private place(name: string) {
    if (!this.places.has(name)) this.places.set(name, this.gl.getUniformLocation(this.program, name));
    return this.places.get(name) ?? null;
  }

  /** Lowers the resolution when 45 frames in a row were slower than about 40 per second. */
  private keepPace() {
    const { pace } = this;
    const time = performance.now();
    const gap = time - pace.last;
    pace.last = time;
    if (gap > 250) return;
    pace.sum += gap;
    pace.frames += 1;
    if (pace.frames < 45) return;
    const slow = pace.sum / pace.frames > 25;
    pace.sum = pace.frames = 0;
    if (!slow || this.quality < 0.4) return;
    this.quality *= 0.75;
    this.layout();
  }

  private readonly draw = () => {
    this.frame = 0;
    const { gl, now, pointer } = this;
    if (gl.isContextLost()) return;
    this.keepPace();
    const time = (performance.now() - this.started) / 1000;
    pointer.x += (pointer.wantX - pointer.x) * 0.12;
    pointer.y += (pointer.wantY - pointer.y) * 0.12;
    pointer.on += (pointer.want - pointer.on) * 0.08;

    // The camera looks straight at the code and from above at the landscape.
    const world = smooth(0, 1, now.world);
    const drift = this.options.still ? 0 : world;
    const pitch = world * 0.29 - pointer.y * pointer.on * 0.03 * (0.4 + world);
    const yaw = world * -0.13 + pointer.x * pointer.on * 0.05 * (0.4 + world) + Math.sin(time * 0.22) * 0.022 * drift;
    const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
    // Rows of the rotation from the world to the camera.
    const right = [cy, 0, sy];
    const up = [sp * sy, cp, -sp * cy];
    const back = [-cp * sy, sp, cp * cy];

    const distance = now.span * 1.3;
    const unit = (this.slotBox.width / now.span) * (1 - (this.lines > 1 ? 0.11 : 0.055) * world);
    const focalY = (2 * distance * unit) / this.size.height;
    const focalX = (2 * distance * unit) / this.size.width;
    const centreX = ((this.slotBox.x + this.slotBox.width / 2) / this.size.width) * 2 - 1;
    const centreY = 1 - ((this.slotBox.y + this.slotBox.height / 2) / this.size.height) * 2;
    const target = [0, this.middle(), 0];
    const near = distance * 0.3;
    const far = distance * 3;

    // Where the pointer meets the wall and the ground.
    const ray = [(pointer.x - centreX) / focalX, (pointer.y - centreY) / focalY, -1];
    const eye = target.map((value, axis) => value + back[axis] * distance);
    const direction = [0, 1, 2].map(axis => right[axis] * ray[0] + up[axis] * ray[1] + back[axis] * ray[2]);
    const wallReach = -eye[2] / direction[2];
    const landReach = direction[1] < -0.01 ? (-2 - eye[1]) / direction[1] : 1e4;

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.program);
    gl.uniformMatrix3fv(this.place("uTurn"), false, [right[0], up[0], back[0], right[1], up[1], back[1], right[2], up[2], back[2]]);
    gl.uniform3fv(this.place("uTarget"), target);
    gl.uniform1f(this.place("uDistance"), distance);
    gl.uniform2f(this.place("uFocal"), focalX, focalY);
    gl.uniform2f(this.place("uCentre"), centreX, centreY);
    gl.uniform2f(this.place("uDepth"), (far + near) / (near - far), (2 * far * near) / (near - far));
    gl.uniform1f(this.place("uWorld"), now.world);
    gl.uniform1f(this.place("uBuild"), now.build);
    gl.uniform1f(this.place("uPulse"), now.pulse);
    gl.uniform1f(this.place("uPointer"), pointer.on);
    gl.uniform2f(this.place("uPointerWall"), eye[0] + direction[0] * wallReach, eye[1] + direction[1] * wallReach);
    gl.uniform2f(this.place("uPointerLand"), eye[0] + direction[0] * landReach, eye[2] + direction[2] * landReach);
    gl.uniform1f(this.place("uLettersX"), -now.span / 2);
    gl.uniform1f(this.place("uHalf"), now.span / 2);
    gl.uniform1f(this.place("uApp"), now.app);
    gl.uniform1f(this.place("uCaret"), time % 1.1 < 0.6 || this.options.still ? 1 : 0);
    gl.uniform2f(this.place("uFade"), LAND_FRONT, LAND_FRONT - FIELD_ROWS);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.glyphs);

    [this.letters, this.ledge, this.field].forEach((mesh, index) => {
      if (mesh.count === 0 || (index === 1 && now.world === 0)) return;
      gl.uniform1f(this.place("uKind"), index === 0 ? 1 : index === 1 ? 2 : 0);
      gl.bindVertexArray(mesh.array);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, mesh.count);
    });

    const following = Math.abs(pointer.want - pointer.on) > 0.004 || (pointer.want > 0 && Math.hypot(pointer.wantX - pointer.x, pointer.wantY - pointer.y) > 0.0008);
    if (following || (now.world > 0 && !this.options.still) || (this.address.caret && !this.options.still)) this.request();
  };
}
