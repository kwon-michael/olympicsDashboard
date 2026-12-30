// ============================================
// Torch Run on a canvas
// ============================================
// Runs the engine (lib/torch/engine.ts) at its fixed 60 ticks a second,
// records the ticks the button changed on, and draws it. Nothing in here can
// affect a score: the drawing only reads the run.

import {
  FLAME_MAX,
  FLARE_H,
  FLARE_W,
  RUNNER_W,
  RUNNER_H,
  RUNNER_X,
  TICK_HZ,
  VIEW_W,
  heightOf,
  inputCode,
  newRun,
  platformTop,
  scoreOf,
  step,
  type Run,
} from "@/lib/torch/engine";
import { Lighting, type Light } from "./lighting";
import { Backdrop, GROUND, GROUND_W, VIEW_H, drawContact, drawHazard, drawPit, drawPlatform, jumble, noise1, stoneMaps } from "./scene";
import type { TorchSound } from "./sound";

export { VIEW_H };

const TICK_MS = 1000 / TICK_HZ;

const C = {
  void: "#050505",
  bone: "#E9DEC1",
  dust: "#9B8B74",
  signal: "#16BA9F",
  signalDeep: "#00947E",
  signalBright: "#38C5AD",
  beacon: "#0A59DC",
  beaconBright: "#2B6FF1",
  danger: "#E4572E",
  dangerDeep: "#8A2A12",
  gold: "#F2C14E",
  boost: "#B04CE0",
  boostBright: "#D58CF5",
  flame: "#F58A2E",
};

// b skin and kit, s singlet, d shorts, h headband, t torch.
const INK: Record<string, string> = { b: C.bone, s: C.signal, d: C.signalDeep, h: C.danger, t: C.dust, g: C.gold, w: C.bone, p: C.boost, q: C.boostBright, m: "#5CD6F0", n: "#E4FAFF" };
/** A mirror: flips the world round. Icy blue, so it's nothing else. */
const MIRROR = ["..m.....", ".mm.....", "mnmmmmm.", ".mm.....", ".....mm.", ".mmmmmnm", ".....mm.", "......m."];
/** Ducked, 10 tall. */
const CROUCH = [
  "...hhhh.....",
  ".h.bbbb..t..",
  "...bbbb..t..",
  "..ssssssbb..",
  ".bsssssss...",
  "b.ssssss....",
  "..ddddd.....",
  ".bb..bb.....",
  "bb....bb....",
  "b......bb...",
];
/** Mid-lunge: diving forward, torch out behind. */
const LUNGE = [
  ".........hhh..",
  "t.......bbbb..",
  "t.....ssbbbb..",
  "bb.sssssssbb..",
  "..bssssssss.b.",
  "...dddddd...b.",
  "..bb...bb.....",
  ".bb.....bb....",
  "bb.......b....",
  "..............",
];
/** A boost: a bolt, in a colour nothing else uses. */
const BOLT = ["....pp..", "...pp...", "..pqp...", ".pqqqqp.", "...pqp..", "...pp...", "..pp....", ".p......"];
/** A star: points, no flame. */
const STAR = ["...gg...", "...gg...", "gggwwggg", ".ggwwgg.", "..gggg..", ".gg..gg.", "gg....gg"];
const STAR_TWINKLE = ["...gg...", "...ww...", "gggwwggg", ".ggwwgg.", "..gggg..", ".gg..gg.", "gw....wg"];
const TORSO = [
  "...hhhh.....",
  ".h.bbbb...t.",
  "...bbbb...t.",
  "...bbbb..bb.",
  "....bb..bb..",
  "..ssssssb...",
  ".bssssss....",
  "b.sssss.....",
  "b.sssss.....",
  ".bsssss.....",
  "..ddddd.....",
];
const LEGS = {
  run: [
    ["..dd.dd.....", ".bb...bb....", ".bb....b....", "bb.....bb...", "b.......b...", "b.......b...", "........bb.."],
    ["..dddd......", "..bb.bb.....", "..bb..b.....", ".bb..bb.....", ".b...b......", ".....b......", ".....bb....."],
    ["..dddd......", "..bbbb......", "...bbb......", "..b.bb......", ".bb.b.......", "....b.......", "....bb......"],
    ["..dd.dd.....", "..bb..bb....", "...b...b....", "..bb..bb....", "..b...b.....", "..b.........", "..bb........"],
  ],
  jump: ["..dd.ddd....", ".bb....bb...", "bb.....bb...", "b.....bb....", "b.....b.....", "............", "............"],
  stand: ["..dd.dd.....", "..bb.bb.....", "..bb.bb.....", "..b...b.....", "..b...b.....", "..b...b.....", "..bb..bb...."],
};

interface Spark {
  /** World x, and height above the ground. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
  color: string;
}


interface Handlers {
  onHud: (score: number, flame: number, boosts: number, mirror: number) => void;
  onDeath: (run: Run, inputs: number[]) => void;
}

export class TorchGame {
  private ctx: CanvasRenderingContext2D;
  private scale = 1;
  private frame = 0;
  private last = 0;
  private owed = 0;

  private run: Run = newRun(1);
  private running = false;
  private from = { x: 0, y: 0 };
  private held = false;
  private crouch = false;
  /** Where each button is now: jump, then duck. */
  private wanted = [false, false];
  /** Button changes not yet given to a tick. One each, so a quick tap isn't lost. */
  private queue: { duck: boolean; down: boolean }[] = [];
  /** 1 facing right, -1 mirrored, and in between while it flips. */
  private face = 1;
  private flipped: HTMLCanvasElement | null = null;
  private inputs: number[] = [];

  private backdrop = new Backdrop();
  private lighting = new Lighting(VIEW_W, VIEW_H);
  private sparks: Spark[] = [];
  private shake = 0;
  private calm: boolean;

  constructor(
    private canvas: HTMLCanvasElement,
    private sound: TorchSound,
    private handlers: Handlers
  ) {
    this.ctx = canvas.getContext("2d")!;
    this.calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.resize();
    this.frame = requestAnimationFrame(this.loop);
  }

  destroy() {
    cancelAnimationFrame(this.frame);
  }

  /** Match the canvas to the screen's own pixels, in whole multiples. */
  resize() {
    const width = this.canvas.clientWidth * (window.devicePixelRatio || 1);
    this.scale = Math.max(1, Math.ceil(width / VIEW_W));
    this.canvas.width = VIEW_W * this.scale;
    this.canvas.height = VIEW_H * this.scale;
  }

  start(seed: number) {
    this.run = newRun(seed);
    this.from = { x: 0, y: 0 };
    this.held = false;
    this.crouch = false;
    this.face = 1;
    this.queue = [];
    this.inputs = [];
    this.sparks = [];
    this.shake = 0;
    this.owed = 0;
    this.last = performance.now();
    this.running = true;
  }

  /** A button: jump, or with `duck`, duck. The press that starts a run isn't part of it. */
  press(down: boolean, duck = false) {
    const i = duck ? 1 : 0;
    if (down === this.wanted[i]) return;
    this.wanted[i] = down;
    if (this.running) this.queue.push({ duck, down });
  }

  private loop = (now: number) => {
    this.frame = requestAnimationFrame(this.loop);
    const passed = Math.max(0, now - this.last);
    this.last = now;
    if (this.running) {
      // However long it's been: hiding the tab doesn't pause the run.
      this.owed += passed;
      const quiet = this.owed > 250;
      while (this.running && this.owed >= TICK_MS) {
        this.owed -= TICK_MS;
        this.tick(quiet);
      }
      this.handlers.onHud(scoreOf(this.run), this.run.flame / FLAME_MAX, this.run.boosts, Math.ceil(this.run.mirror / TICK_HZ));
    }
    this.moveSparks(Math.min(passed / TICK_MS, 4));
    this.draw(this.running ? this.owed / TICK_MS : 1);
  };

  private tick(quiet: boolean) {
    const run = this.run;
    // At most one change of each button a tick, jump's code first.
    const done = [false, false];
    const codes: number[] = [];
    this.queue = this.queue.filter(({ duck, down }) => {
      const i = duck ? 1 : 0;
      if (done[i]) return true;
      if (down === (duck ? this.crouch : this.held)) return false;
      done[i] = true;
      if (duck) this.crouch = down;
      else this.held = down;
      codes.push(inputCode(run.tick + 1, duck));
      return false;
    });
    this.inputs.push(...codes.sort((a, b) => a - b));
    const was = { grounded: run.grounded, embers: run.embers, stars: run.stars, boosts: run.boosts, vy: run.vy, buffer: run.buffer, bumps: run.bumps, lunged: run.lunged, flips: run.flips };
    this.from = { x: run.x, y: run.y };
    step(run, this.held, this.crouch);
    if (quiet && !run.dead) return;

    if (run.vy > 4 && was.vy <= 4) {
      this.sound.jump();
      this.burst(run.x + 4, 1, 4, C.dust, 0.6);
    }
    if (!was.grounded && run.grounded) this.burst(run.x + 5, 1, 4, C.dust, 0.7);
    if (run.bumps > was.bumps) {
      this.sound.bump();
      this.burst(run.x + 5, run.y + heightOf(run), 6, C.dust, 0.8);
    }
    if (run.lunged && !was.lunged) {
      this.sound.lunge();
      this.burst(run.x, run.y + 6, 8, C.dust, 1);
    }
    if (run.flips > was.flips) {
      this.sound.mirror();
      this.burst(run.x + 6, run.y + 10, 18, INK.m, 2.4);
    }
    if (run.boosts > was.boosts) {
      this.sound.boost();
      this.burst(run.x + 6, run.y + 10, 18, C.boost, 2.4);
    }
    if (run.stars > was.stars) {
      this.sound.star();
      this.burst(run.x + 8, run.y + 14, 16, C.bone, 2);
    }
    if (run.embers > was.embers) {
      this.sound.ember();
      this.burst(run.x + 12, run.y + 16, 12, C.gold, 1.6);
    }
    if (run.flame < FLAME_MAX / 4 && run.tick % 30 === 0) this.sound.lowFlame();
    if (run.tick % 3 === 0) {
      this.spark(run.x + 11, run.y + 21, -0.4, 0.5 + Math.random() * 0.5, 14, 1, C.flame);
    }

    if (run.dead) {
      this.running = false;
      this.sound.die();
      if (!this.calm) this.shake = 14;
      if (run.dead === "flame") {
        for (let i = 0; i < 10; i++) this.spark(run.x + 11, run.y + 20, Math.random() - 0.5, 0.4 + Math.random(), 50, 2, C.dust);
      } else {
        this.burst(run.x + 5, Math.max(run.y, 0) + 9, 26, C.bone, 2.4);
        this.burst(run.x + 11, Math.max(run.y, 0) + 18, 14, C.flame, 2.4);
      }
      this.handlers.onDeath(run, this.inputs);
    }
  }

  // ---- Sparks ----

  private spark(x: number, y: number, vx: number, vy: number, life: number, size: number, color: string) {
    if (this.sparks.length < 120) this.sparks.push({ x, y, vx, vy, life, size, color });
  }

  private burst(x: number, y: number, count: number, color: string, speed: number) {
    for (let i = 0; i < count; i++) {
      this.spark(x, y, (Math.random() - 0.5) * 2 * speed, Math.random() * speed * 1.4, 18 + Math.random() * 20, Math.random() < 0.4 ? 2 : 1, color);
    }
  }

  private moveSparks(ticks: number) {
    for (const s of this.sparks) {
      s.x += s.vx * ticks;
      s.y += s.vy * ticks;
      s.vy -= 0.05 * ticks;
      s.life -= ticks;
    }
    this.sparks = this.sparks.filter((s) => s.life > 0);
    this.shake = Math.max(0, this.shake - ticks);
  }

  // ---- Drawing ----

  /** To the nearest real pixel, so nothing is drawn blurred. */
  private snap = (v: number) => Math.round(v * this.scale) / this.scale;

  private box(color: string, x: number, y: number, w: number, h: number) {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(this.snap(x), this.snap(y), this.snap(w), this.snap(h));
  }

  private sprite(rows: string[], x: number, y: number, size = 1) {
    rows.forEach((row, dy) => {
      for (let dx = 0; dx < row.length; dx++) {
        const ink = INK[row[dx]];
        if (ink) this.box(ink, x + dx * size, y + dy * size, size, size);
      }
    });
  }

  /** A power-up, twice size, centred on where an 8-pixel pickup at (wx, height) would be. */
  private powerUp(rows: string[], wx: number, height: number, cam: number, lift = 0) {
    this.sprite(rows, Math.round(wx - cam) - 4, GROUND - height - 12 - lift, 2);
  }

  private draw(part: number) {
    const { run } = this;
    const x = this.from.x + (run.x - this.from.x) * part;
    const y = this.from.y + (run.y - this.from.y) * part;
    const cam = x - RUNNER_X;
    const clock = run.tick - 1 + part;
    const flame = run.flame / FLAME_MAX;

    const jolt = this.shake > 0 ? Math.round((Math.random() - 0.5) * (this.shake / 3)) : 0;
    this.ctx.setTransform(this.scale, 0, 0, this.scale, jolt * this.scale, 0);
    this.box(C.void, -8, 0, VIEW_W + 16, VIEW_H);

    // How much the torch is flickering right now, -0.5 to 0.5. Smooth, so it
    // breathes rather than strobes.
    const flicker = this.calm ? 0 : noise1(clock / 9, 5) * 0.7 + noise1(clock / 3, 9) * 0.3 - 0.5;
    this.backdrop.draw(this.ctx, cam, this.snap, clock, this.calm);
    this.darkness(RUNNER_X + 11, GROUND - y - 20, flame, flicker);
    this.ash(cam, clock);

    // Everything from here on stays lit, however dark it gets: the dark is
    // pressure, not a trick. Whole pixels, so the art stays crisp.
    const at = (wx: number) => Math.round(wx - cam);
    for (const p of run.pits) drawPit(this.ctx, at(p.x), Math.round(p.w), clock);
    for (const p of run.platforms) drawPlatform(this.ctx, at(p.x), Math.round(GROUND - platformTop(p, clock)), Math.round(p.w), p.hot, clock, Math.floor(p.x));
    this.light(cam, clock, x, y, flame, flicker);
    this.contacts(cam, clock, x, y);
    for (const h of run.hazards) drawHazard(this.ctx, h.kind, at(h.x), GROUND - h.y - h.h, h.w, h.h, GROUND - h.y);
    this.flares(cam, clock);
    // The torch's own warm light, a few pixels round the flame.
    if (!run.dead) {
      this.ctx.fillStyle = `rgba(245, 138, 46, ${(0.07 + flicker * 0.04).toFixed(3)})`;
      const grow = Math.round(flicker * 4);
      for (const r of [14 + grow, 10 + grow, 6]) this.ctx.fillRect(Math.round(x - cam + 10 - r), Math.round(GROUND - y - 22 - r), r * 2, r * 2);
    }
    for (const e of run.pickups) {
      const bob = Math.floor(clock / 10) % 2;
      const [ex, ey] = [e.x - cam, GROUND - e.y - 8 + bob];
      this.box(C.flame, ex + 2, ey, 4, 8);
      this.box(C.flame, ex, ey + 2, 8, 4);
      this.box(C.gold, ex + 2, ey + 2, 4, 4);
      this.box(C.bone, ex + 3, ey + 3, 2, 2);
    }
    for (const e of run.boosters) {
      const pulse = Math.floor(clock / 8) % 2;
      this.powerUp(BOLT, e.x, e.y, cam, pulse);
    }
    for (const e of run.mirrors) {
      const pulse = Math.floor(clock / 8) % 2;
      this.powerUp(MIRROR, e.x, e.y, cam, pulse);
    }
    for (const e of run.bonuses) {
      const twinkle = Math.floor((clock + e.x) / 8) % 4 === 0;
      this.sprite(twinkle ? STAR_TWINKLE : STAR, e.x - cam, GROUND - e.y - 8);
    }

    // Speed streaks behind a boosted runner, more for each boost.
    for (let i = 0; i < Math.min(run.boosts, 5) * 2; i++) {
      const len = 6 + Math.floor(jumble(i + Math.floor(clock / 3) * 7) * 14);
      this.box(i % 2 ? C.boost : C.boostBright, x - cam - 4 - len, GROUND - y - 4 - i * 3, len, 1);
    }
    this.runner(x - cam, y, flame);
    for (const s of this.sparks) this.box(s.color, s.x - cam, GROUND - s.y, s.size, s.size);
    this.mirrorView(run.mirror);
  }

  /**
   * Mirrored: the whole picture flipped, so you run right to left. It turns
   * over in a few frames rather than jumping. In its last 2 seconds it
   * shimmers at the edges, so the flip back isn't a surprise.
   */
  private mirrorView(mirror: number) {
    const target = mirror > 0 ? -1 : 1;
    this.face = this.calm ? target : this.face + Math.max(-0.25, Math.min(0.25, target - this.face));
    const ctx = this.ctx;
    if (mirror > 0 && mirror < 2 * TICK_HZ && Math.floor(mirror / 8) % 2 === 0) {
      ctx.fillStyle = INK.m;
      ctx.fillRect(0, 0, VIEW_W, 1);
      ctx.fillRect(0, VIEW_H - 1, VIEW_W, 1);
    }
    if (this.face === 1) return;
    const { width, height } = this.canvas;
    const copy = (this.flipped ??= document.createElement("canvas"));
    if (copy.width !== width || copy.height !== height) {
      copy.width = width;
      copy.height = height;
    }
    const c = copy.getContext("2d")!;
    c.clearRect(0, 0, width, height);
    c.drawImage(this.canvas, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = C.void;
    ctx.fillRect(0, 0, width, height);
    // Squeezed to a sliver mid-turn, never quite to nothing.
    const s = Math.abs(this.face) < 0.08 ? Math.sign(this.face || 1) * 0.08 : this.face;
    ctx.setTransform(s, 0, 0, 1, ((1 - s) * width) / 2, 0);
    ctx.drawImage(copy, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** Dark closing in round the torch, in chunky steps. */
  /**
   * Lights the stone: the torch, red-hot platforms, coals in the pits and
   * flares in flight, each lighting the track and the walkways through their
   * normal and roughness maps.
   */
  private light(cam: number, clock: number, x: number, y: number, flame: number, flicker: number) {
    const { run } = this;
    const at = (wx: number) => Math.round(wx - cam);
    const lights: Light[] = [];
    if (!run.dead) {
      lights.push({
        x: x - cam + 10,
        y: GROUND - y - 22,
        z: 16,
        color: [255, 150, 60],
        power: (0.25 + flame * 0.55) * (1 + flicker * 0.35),
        reach: 50 + flame * 50,
      });
    }
    for (const p of run.platforms) {
      if (!p.hot || at(p.x) > VIEW_W + 40 || at(p.x + p.w) < -40) continue;
      const pulse = this.calm ? 0 : noise1(clock / 7 + p.x, 4) - 0.5;
      lights.push({ x: at(p.x) + p.w / 2, y: GROUND - platformTop(p, clock), z: 8, color: [255, 90, 40], power: 0.7 + pulse * 0.3, reach: 40 + p.w * 0.4 });
    }
    for (const p of run.pits) {
      if (at(p.x) > VIEW_W + 30 || at(p.x + p.w) < -30) continue;
      lights.push({ x: at(p.x) + p.w / 2, y: VIEW_H - 4, z: 6, color: [220, 60, 20], power: 0.5, reach: 24 + p.w * 0.25 });
    }
    for (const f of run.flares) {
      if (!f.awake || at(f.x) > VIEW_W + 50) continue;
      lights.push({ x: at(f.x) + 3, y: GROUND - f.y - 2, z: 10, color: [255, 210, 130], power: 1, reach: 60 });
    }
    if (lights.length === 0) return;

    const { track, slab } = stoneMaps();
    this.lighting.begin(lights);
    // The track, between the pits, down to where it fades out.
    const off = Math.round(cam % GROUND_W);
    const holes = run.pits.map((p) => [at(p.x) - 3, at(p.x) + Math.round(p.w) + 3] as const).sort((a, b) => a[0] - b[0]);
    let from = 0;
    for (const [left, right] of [...holes, [VIEW_W, VIEW_W] as const]) {
      if (left > from) this.lighting.surface(track, from, GROUND, Math.min(left, VIEW_W) - from, VIEW_H - GROUND - 12, off + from, 0);
      from = Math.max(from, right);
      if (from >= VIEW_W) break;
    }
    // The walkway slabs, with their texture fixed to them.
    for (const p of run.platforms) {
      if (p.hot || at(p.x) > VIEW_W || at(p.x + p.w) < 0) continue;
      this.lighting.surface(slab, at(p.x), Math.round(GROUND - platformTop(p, clock)), Math.round(p.w), 6, Math.floor(p.x), 0);
    }
    this.lighting.finish(this.ctx);
  }

  /** The surface under world x, at or below `y`: a walkway, the ground, or none over a pit. */
  private surfaceUnder(wx: number, w: number, y: number, clock: number): number | null {
    let best: number | null = null;
    for (const p of this.run.platforms) {
      const top = platformTop(p, clock);
      if (p.x < wx + w - 2 && p.x + p.w > wx + 2 && top <= y + 0.5 && (best === null || top > best)) best = top;
    }
    if (best !== null) return best;
    const overPit = this.run.pits.some((p) => wx + 2 > p.x && wx + w - 2 < p.x + p.w);
    return overPit ? null : 0;
  }

  /** Contact shadows: under hurdles and crates, and under you, shrinking as you jump. */
  private contacts(cam: number, clock: number, x: number, y: number) {
    const { run } = this;
    for (const h of run.hazards) {
      if (h.kind === "flyer" || h.kind === "flue" || h.x - cam > VIEW_W || h.x + h.w - cam < 0) continue;
      drawContact(this.ctx, Math.round(h.x - cam) - 1, GROUND - h.y - 2, h.w + 2, h.kind === "low" ? 0.8 : 1);
    }
    if (run.dead && run.dead !== "flame") return;
    const under = this.surfaceUnder(x, RUNNER_W, y, clock);
    if (under === null) return;
    const lift = Math.max(0, y - under);
    const strength = Math.max(0, 1 - lift / 45);
    const w = RUNNER_W + 2 - Math.min(6, lift / 8);
    drawContact(this.ctx, Math.round(x - cam + (RUNNER_W + 2 - w) / 2) - 1, Math.round(GROUND - under) - 2, w, strength);
  }

  /** Flares in flight, and a warning on the right edge as each one comes. */
  private flares(cam: number, clock: number) {
    for (const f of this.run.flares) {
      if (!f.awake) continue;
      const sx = Math.round(f.x - cam);
      const sy = GROUND - f.y - FLARE_H;
      if (sx > VIEW_W - 2) {
        // Not on screen yet: a blinking marker where it'll come in.
        if (Math.floor(clock / 5) % 2 === 0) {
          this.box(C.danger, VIEW_W - 9, sy - 2, 7, 9);
          this.box(C.bone, VIEW_W - 6, sy - 1, 1, 5);
          this.box(C.bone, VIEW_W - 6, sy + 5, 1, 1);
        }
        continue;
      }
      // A trail behind it, flickering, then the bright head.
      for (let i = 0; i < 12; i++) {
        if (jumble(i + Math.floor(clock / 2) * 7) < i / 14) continue;
        this.box(i < 4 ? C.flame : i < 8 ? C.danger : "#5A1C0C", sx + FLARE_W - 1 + i, sy + 1 + (i % 3 === 0 ? 1 : 2), 1, i < 6 ? 2 : 1);
      }
      this.box(C.danger, sx, sy, FLARE_W, FLARE_H);
      this.box(C.flame, sx + 1, sy + 1, FLARE_W - 3, FLARE_H - 2);
      this.box(C.gold, sx + 1, sy + 1, 3, 3);
      this.box(C.bone, sx + 1, sy + 2, 2, 1);
    }
  }

  /** Ash and the odd spark, drifting up through the air. Just for looks. */
  private ash(cam: number, clock: number) {
    if (this.calm) return;
    const span = VIEW_W + 40;
    for (let i = 0; i < 22; i++) {
      const life = 360 + jumble(i * 5 + 1) * 360;
      const age = ((clock + jumble(i * 7 + 2) * life) % life) / life;
      const round = Math.floor((clock + jumble(i * 7 + 2) * life) / life);
      const pace = 0.3 + jumble(i * 3 + 3) * 0.4;
      const home = jumble(i * 11 + round * 17) * span;
      const sway = (noise1(clock / 50 + i * 3, i) - 0.5) * 14;
      const sx = (((home - cam * pace - clock * 0.12 + sway) % span) + span) % span - 20;
      const sy = GROUND - 6 - age * (GROUND - 30);
      const spark = i % 5 === 0;
      if (age > 0.85 && !spark) continue;
      const color = spark ? (age < 0.5 ? "#F58A2E" : "#8A3A16") : age < 0.4 ? "#5A4A3A" : "#3A3029";
      this.box(color, Math.round(sx), Math.round(sy), 1, 1);
    }
  }

  private darkness(cx: number, cy: number, flame: number, flicker = 0) {
    const ROW = 4;
    this.ctx.fillStyle = "rgba(5, 5, 5, 0.42)";
    for (let ring = 0; ring < 3; ring++) {
      const r = 26 + flame * 290 + ring * 20 + flicker * 8;
      for (let top = 0; top < VIEW_H; top += ROW) {
        const dy = top + ROW / 2 - cy;
        const half = r > Math.abs(dy) ? Math.round(Math.sqrt(r * r - dy * dy) / ROW) * ROW : 0;
        const left = Math.max(0, cx - half);
        const right = Math.min(VIEW_W, cx + half);
        if (left > 0) this.ctx.fillRect(0, top, left, ROW);
        if (right < VIEW_W) this.ctx.fillRect(right, top, VIEW_W - right, ROW);
      }
    }
  }

  private runner(x: number, y: number, flame: number) {
    const { run } = this;
    const left = x - 1;
    const pose = run.lunge > 0 ? "lunge" : run.crouch && run.grounded ? "crouch" : "up";
    const top = GROUND - y - (pose === "up" ? RUNNER_H : heightOf(run));
    if (!run.dead || run.dead === "flame") {
      if (pose === "lunge") this.sprite(LUNGE, left, top);
      else if (pose === "crouch") this.sprite(CROUCH, left, top);
      else {
        const legs = run.tick === 0 || run.dead ? LEGS.stand : run.grounded ? LEGS.run[Math.floor(run.x / 13) % 4] : LEGS.jump;
        this.sprite(TORSO, left, top);
        this.sprite(legs, left, top + TORSO.length);
      }
    }
    if (run.dead) return;
    // The flame shrinks with what's left of it, and flickers. Out behind you mid-lunge.
    const size = 3 + Math.ceil(flame * 6);
    const lean = Math.floor(performance.now() / 90) % 2;
    const fx = pose === "lunge" ? left - 9 : left;
    this.box(C.flame, fx + 9 - lean, top - size + 1, 4, size);
    this.box(C.flame, fx + 8 - lean, top - Math.ceil(size / 2) + 1, 6, Math.ceil(size / 2));
    this.box(C.gold, fx + 10 - lean, top - Math.ceil(size / 2) + 1, 2, Math.ceil(size / 2));
  }
}
