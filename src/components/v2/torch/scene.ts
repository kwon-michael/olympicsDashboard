// ============================================
// Torch Run's scenery and obstacles, drawn as pixel art
// ============================================
// A torch relay through a city at night, on event day: bunting strung between
// the street lamps, a stone track, and the skyline going by at three depths.
//
// The backdrop and the track are drawn once, into strips at the game's own
// 320×200 size, and slid past each frame. Obstacles are drawn live, since
// they come and go. None of this touches the rules: it only reads them.

import { VIEW_W } from "@/lib/torch/engine";
import { surfaceMaps, type SurfaceMaps } from "./lighting";
import { paintHdriSky } from "./sky";

export const VIEW_H = 200;
/** The ground's line on the screen. */
export const GROUND = 170;

type Ctx = CanvasRenderingContext2D;

/** The same jumble every time, for anything that should look random but hold still. */
export function jumble(n: number): number {
  let t = Math.imul(n + 0x9e3779b9, 0x85ebca6b);
  t = Math.imul(t ^ (t >>> 13), 0xc2b2ae35);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}

// ---- Noise ----
// Smooth noise, made from the jumble: the same place gives the same value, so
// textures hold still and wrap cleanly. `period` makes it repeat across x.

const smooth = (f: number) => f * f * (3 - 2 * f);

/** Smooth noise along a line, 0 to 1. */
export function noise1(x: number, seed = 0): number {
  const i = Math.floor(x);
  const a = jumble(i * 7919 + seed);
  const b = jumble((i + 1) * 7919 + seed);
  return a + (b - a) * smooth(x - i);
}

/** Smooth noise over a plane, 0 to 1, repeating every `period` across x. */
function noise2(x: number, y: number, seed = 0, period = 0): number {
  const [xi, yi] = [Math.floor(x), Math.floor(y)];
  const wrap = (i: number) => (period ? ((i % period) + period) % period : i);
  const at = (i: number, j: number) => jumble(wrap(i) * 3761 + j * 6689 + seed * 101);
  const [sx, sy] = [smooth(x - xi), smooth(y - yi)];
  const top = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * sx;
  const bottom = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * sx;
  return top + (bottom - top) * sy;
}

/** A few layers of noise, each finer and fainter: clouds, grain, haze. */
function layered(x: number, y: number, seed: number, period: number, layers = 3): number {
  let [sum, weight, scale] = [0, 0, 1];
  for (let i = 0; i < layers; i++) {
    const w = 1 / scale;
    sum += noise2(x * scale, y * scale, seed + i, period * scale) * w;
    weight += w;
    scale *= 2;
  }
  return sum / weight;
}

function strip(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!];
}

function px(ctx: Ctx, color: string, x: number, y: number, w = 1, h = 1) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/** Two colours in a checkerboard: how pixel art blends without new colours. */
function dither(ctx: Ctx, a: string, b: string, x: number, y: number, w: number, h: number) {
  px(ctx, a, x, y, w, h);
  ctx.fillStyle = b;
  for (let j = 0; j < h; j++) for (let i = (j + x + y) % 2; i < w; i += 2) ctx.fillRect(x + i, y + j, 1, 1);
}

// ---- The backdrop ----

/** A repeating strip of buildings. Each is drawn twice, a strip apart, so it wraps cleanly. */
function paintSkyline(width: number, draw: (ctx: Ctx, x: number, n: number) => number): HTMLCanvasElement {
  const [c, ctx] = strip(width, GROUND);
  let x = 0;
  let n = 0;
  while (x < width) {
    const w = draw(ctx, x, n);
    draw(ctx, x - width, n);
    x += w;
    n += 1;
  }
  return c;
}

function paintFar(): HTMLCanvasElement {
  const ink = "#120D12";
  return paintSkyline(960, (ctx, x, n) => {
    const w = 14 + Math.floor(jumble(n + 300) * 28);
    const h = 30 + Math.floor(jumble(n + 400) * 50);
    const top = GROUND - h;
    px(ctx, ink, x, top, w, h);
    const kind = Math.floor(jumble(n + 500) * 5);
    if (kind === 0) px(ctx, ink, x + 3, top - 6, w - 6, 6); // stepped
    if (kind === 1) {
      // A spire.
      for (let i = 0; i < 8; i++) px(ctx, ink, x + Math.floor(w / 2) - 3 + Math.floor(i / 3), top - i - 1, 6 - 2 * Math.floor(i / 3), 1);
      px(ctx, ink, x + Math.floor(w / 2), top - 14, 1, 6);
    }
    if (kind === 2) px(ctx, ink, x + 4, top - 12, 1, 12); // an aerial
    if (kind === 3 && w > 18) {
      // A water tower.
      px(ctx, ink, x + 5, top - 4, 1, 4);
      px(ctx, ink, x + 11, top - 4, 1, 4);
      px(ctx, ink, x + 3, top - 11, 11, 7);
      px(ctx, ink, x + 5, top - 13, 7, 2);
    }
    for (let i = 0; i < 3; i++) {
      if (jumble(n * 9 + i) > 0.55) px(ctx, "#3A2C1E", x + 2 + Math.floor(jumble(n * 3 + i) * (w - 4)), top + 4 + Math.floor(jumble(n * 5 + i) * (h - 8)));
    }
    return w + Math.floor(jumble(n + 600) * 6);
  });
}

function paintMid(): HTMLCanvasElement {
  return paintSkyline(1200, (ctx, x, n) => {
    const w = 26 + Math.floor(jumble(n + 700) * 34);
    const h = 22 + Math.floor(jumble(n + 800) * 42);
    const top = GROUND - h;
    px(ctx, "#1A1317", x, top, w, h);
    // Moonlight catching the roof and the left edge.
    px(ctx, "#2A1E22", x, top, w, 1);
    px(ctx, "#241A1E", x, top, 1, h);
    px(ctx, "#140F12", x + w - 1, top, 1, h);
    // A ledge, and something on the roof.
    px(ctx, "#221A1D", x - 1, top + 3, w + 2, 1);
    if (jumble(n + 900) > 0.5) px(ctx, "#1A1317", x + 4, top - 3, 6, 3);
    for (let wy = top + 7; wy < GROUND - 6; wy += 8) {
      for (let wx = x + 4; wx < x + w - 5; wx += 6) {
        const r = jumble(wx * 31 + wy * 7);
        px(ctx, r > 0.93 ? "#8A6A34" : r > 0.8 ? "#4A3820" : "#120D10", wx, wy, 2, 3);
      }
    }
    return w + 2 + Math.floor(jumble(n + 950) * 8);
  });
}

/** Muted, so the bunting reads as scenery and never as something to grab. */
const PENNANTS = ["#0F6B5E", "#1C4A94", "#A3822D", "#A2412A", "#A0977F"];

function paintNear(): HTMLCanvasElement {
  const [c, ctx] = strip(720, GROUND);
  const gap = 180;
  for (let post = 0; post < 720; post += gap) {
    // A street lamp: pole, arm, lamp.
    px(ctx, "#2B2226", post, GROUND - 72, 2, 72);
    px(ctx, "#2B2226", post - 2, GROUND - 3, 6, 3);
    px(ctx, "#2B2226", post, GROUND - 72, 7, 1);
    px(ctx, "#3A2E26", post + 5, GROUND - 71, 4, 2);
    px(ctx, "#C9A25A", post + 6, GROUND - 69, 2, 1);
    // Bunting to the next post, sagging in the middle.
    for (let i = 0; i < gap; i++) {
      const t = i / gap;
      const y = GROUND - 66 + Math.round(18 * 4 * t * (1 - t));
      px(ctx, "#3A3030", post + 2 + i, y);
      if (i % 9 === 4 && i < gap - 6) {
        const color = PENNANTS[(post / gap + i) % PENNANTS.length];
        for (let row = 0; row < 6; row++) {
          const half = 2 - Math.floor(row / 2);
          px(ctx, color, post + 2 + i - half, y + 1 + row, half * 2 + 1, 1);
        }
      }
    }
  }
  return c;
}

/** Haze hanging over the city: thin near the top, thicker toward the street. */
const HAZE_W = 640;
function paintHaze(): HTMLCanvasElement {
  const [c, ctx] = strip(HAZE_W, GROUND);
  for (let y = 30; y < GROUND; y++) {
    // Strongest a little above the street, fading out above and below.
    const band = Math.max(0, 1 - Math.abs(y - 118) / 70);
    for (let x = 0; x < HAZE_W; x++) {
      const n = layered(x / 64, y / 18, 7, HAZE_W / 64) * band;
      if (n > 0.42) px(ctx, "rgba(70, 52, 58, 0.16)", x, y);
      else if (n > 0.34 && (x + y) % 2 === 0) px(ctx, "rgba(70, 52, 58, 0.12)", x, y);
    }
  }
  return c;
}

/** The track: a lit edge over courses of stone, grainy and worn, fading into the dark. */
export const GROUND_W = 128;

/**
 * Where (x, y) on the track tile falls: on a block's face, and how far in
 * from its edge, or in the mortar between. Matches how paintGround lays them.
 */
function trackBlock(x: number, y: number): number {
  if (y < 2) return 3;
  const row = Math.floor((y - 2) / 7);
  const fy = y - 2 - row * 7;
  const fx = (((x - (row % 2 ? 8 : 0)) % 16) + 16) % 16;
  if (fx < 1 || fy < 1) return -1;
  return Math.min(fx - 1, 15 - fx, fy - 1, 6 - fy);
}

/** Darkens the cracks, by the maps' ambient occlusion, from row `top` down. */
function shade(ctx: Ctx, maps: SurfaceMaps, x0: number, top: number) {
  for (let y = top; y < maps.h; y++) {
    for (let x = 0; x < maps.w; x++) {
      const shut = 1 - maps.ao[y * maps.w + x];
      if (shut < 0.12) continue;
      px(ctx, `rgba(0, 0, 0, ${Math.min(0.75, shut * 0.9).toFixed(2)})`, x0 + x, y);
    }
  }
}

let slabShade: HTMLCanvasElement | null = null;
/** The slabs' occlusion, as an overlay to tile along each walkway. */
function slabShadeStrip(): HTMLCanvasElement {
  if (!slabShade) {
    const maps = stoneMaps().slab;
    const [c, ctx] = strip(maps.w, maps.h);
    shade(ctx, maps, 0, 2);
    slabShade = c;
  }
  return slabShade;
}

let stone: { track: SurfaceMaps; slab: SurfaceMaps } | null = null;

/** Height and roughness for the track and the walkway slabs, made once. */
export function stoneMaps() {
  stone ??= {
    track: surfaceMaps(
      GROUND_W,
      VIEW_H - GROUND,
      (x, y) => {
        const d = trackBlock(x, y);
        if (d < 0) return 0;
        const bevel = 0.45 + 0.55 * Math.min(1, d / 2);
        return bevel + (layered(x / 6, y / 3, 11, GROUND_W / 6) - 0.5) * 0.5;
      },
      (x, y) => {
        if (y < 2) return 0.2;
        if (trackBlock(x, y) < 0) return 1;
        // A fleck of something shiny in the stone, now and then.
        if (jumble(x * 131 + y * 977) > 0.985) return 0.1;
        return layered(x / 12, y / 5, 3, GROUND_W / 12) > 0.62 ? 0.3 : 0.85;
      }
    ),
    slab: surfaceMaps(
      48,
      8,
      (x, y) => {
        if (y < 2) return 1;
        const joint = x % 12 === 10;
        if (joint || y >= 6) return 0;
        const d = Math.min(y - 2, 5 - y, Math.abs((x % 12) - 10), 12 - Math.abs((x % 12) - 10));
        return 0.5 + 0.5 * Math.min(1, d / 2) + (layered(x / 4, y / 2, 21, 12) - 0.5) * 0.4;
      },
      (x, y) => (y < 2 ? 0.15 : jumble(x * 57 + y * 211) > 0.9 ? 0.35 : 0.75)
    ),
  };
  return stone;
}
function paintGround(): HTMLCanvasElement {
  const h = VIEW_H - GROUND;
  const [c, ctx] = strip(GROUND_W, h);
  px(ctx, "#0E0B08", 0, 0, GROUND_W, h);
  for (let row = 0; row * 7 + 2 < h; row++) {
    const y = 2 + row * 7;
    for (let i = -1; i < GROUND_W / 16 + 1; i++) {
      const x = i * 16 + (row % 2 ? 8 : 0);
      const block = ((i % (GROUND_W / 16)) + GROUND_W / 16) % (GROUND_W / 16);
      px(ctx, jumble(row * 37 + block + 40) > 0.5 ? "#1D1710" : "#19130D", x + 1, y + 1, 15, 6);
      px(ctx, "#281F15", x + 1, y + 1, 15, 1);
    }
  }
  // Grain: worn patches and specks across the stone, from noise so it wraps.
  for (let y = 3; y < h - 6; y++) {
    for (let x = 0; x < GROUND_W; x++) {
      const wear = layered(x / 12, y / 5, 3, GROUND_W / 12);
      const speck = jumble(x * 131 + y * 977);
      if (wear > 0.62 && speck > 0.55) px(ctx, "#2E2418", x, y);
      else if (wear < 0.36 && speck > 0.6) px(ctx, "#120E0A", x, y);
      else if (speck > 0.985) px(ctx, "#3A2E20", x, y);
    }
  }
  shade(ctx, stoneMaps().track, 0, 2);
  px(ctx, "#38C5AD", 0, 0, GROUND_W, 1);
  px(ctx, "#00947E", 0, 1, GROUND_W, 1);
  for (let y = h - 14; y < h; y += 2) dither(ctx, "#050505", "#0E0B08", 0, y, GROUND_W, 1 + ((y - (h - 14)) > 6 ? 1 : 0));
  px(ctx, "#050505", 0, h - 4, GROUND_W, 4);
  return c;
}

export class Backdrop {
  private sky = paintHdriSky(VIEW_W, GROUND);
  private far = paintFar();
  private mid = paintMid();
  private near = paintNear();
  private haze = paintHaze();
  private ground = paintGround();

  /**
   * Everything behind the action. `snap` rounds to a real pixel; `clock` lets
   * the haze drift on its own, unless `still`.
   */
  draw(ctx: Ctx, cam: number, snap: (v: number) => number, clock = 0, still = false) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.sky, 0, 0);
    const drift = still ? 0 : clock * 0.04;
    for (const [layer, pace, extra] of [
      [this.far, 0.1, 0],
      [this.haze, 0.18, drift],
      [this.mid, 0.28, 0],
      [this.near, 0.6, 0],
    ] as const) {
      const off = snap((cam * pace + extra) % layer.width);
      ctx.drawImage(layer, -off, 0);
      ctx.drawImage(layer, layer.width - off, 0);
    }
    // Where the city meets the street, the light can't get in.
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = `rgba(0, 0, 0, ${(0.06 + i * 0.05).toFixed(2)})`;
      ctx.fillRect(0, GROUND - 6 + i, VIEW_W, 1);
    }
    const off = snap(cam % this.ground.width);
    for (let x = -off; x < VIEW_W; x += this.ground.width) ctx.drawImage(this.ground, x, GROUND);
  }
}

/**
 * A contact shadow: where something meets the surface at `y`, the light can't
 * reach, so the surface darkens there, most in the middle.
 */
export function drawContact(ctx: Ctx, x: number, y: number, w: number, strength = 1) {
  if (strength <= 0.02 || w < 2) return;
  for (const [row, inset, alpha] of [[2, 0, 0.5], [3, 2, 0.32], [4, 4, 0.16]] as const) {
    const left = Math.round(x + inset);
    const width = Math.round(w - inset * 2);
    if (width <= 0) continue;
    ctx.fillStyle = `rgba(0, 0, 0, ${(alpha * strength).toFixed(3)})`;
    ctx.fillRect(left, y + row, width, 1);
    // Softer at the ends.
    ctx.fillStyle = `rgba(0, 0, 0, ${(alpha * strength * 0.5).toFixed(3)})`;
    ctx.fillRect(left - 2, y + row, 2, 1);
    ctx.fillRect(left + width, y + row, 2, 1);
  }
}

// ---- Obstacles ----

const RED = { light: "#F07050", main: "#E4572E", deep: "#8A2A12", dark: "#4A1608" };
const BONE = { light: "#E9DEC1", main: "#BFB49A", deep: "#7D745F" };
const BLUE = { light: "#2B6FF1", main: "#0A59DC", deep: "#063A9A", mortar: "#04276A" };

/** A pit: a hole in the track with coals glowing at the bottom. */
export function drawPit(ctx: Ctx, x: number, w: number, clock: number) {
  px(ctx, "#050505", x, GROUND, w, VIEW_H - GROUND);
  // The track's cut edges.
  px(ctx, "#1D1710", x - 2, GROUND + 2, 2, 12);
  px(ctx, "#1D1710", x + w, GROUND + 2, 2, 12);
  px(ctx, "#00947E", x - 3, GROUND, 3, 2);
  px(ctx, "#00947E", x + w, GROUND, 3, 2);
  dither(ctx, "#050505", "#2A0C06", Math.round(x), VIEW_H - 12, Math.round(w), 6);
  px(ctx, "#2A0C06", x, VIEW_H - 6, w, 6);
  const flick = Math.floor(clock / 7);
  for (let i = 3; i < w - 3; i += 7) {
    const r = jumble(Math.floor(i) + flick * 13);
    px(ctx, r > 0.6 ? RED.main : RED.deep, x + i, VIEW_H - 4 - Math.floor(r * 3), 2, 2);
  }
}

/** A platform: a stone slab, or a red-hot one with flames coming off it. */
export function drawPlatform(ctx: Ctx, x: number, top: number, w: number, hot: boolean, clock: number, seed = 0) {
  if (!hot) {
    px(ctx, "#2B2419", x, top + 2, w, 4);
    // Grain, fixed to the slab so it moves with it.
    for (let i = 0; i < w; i++) {
      for (let j = 2; j < 6; j++) {
        const g = jumble(seed * 31 + i * 131 + j * 977);
        if (g > 0.86) px(ctx, "#372E21", x + i, top + j);
        else if (g < 0.1) px(ctx, "#1E1912", x + i, top + j);
      }
    }
    for (let i = 10; i < w - 2; i += 12) px(ctx, "#15100B", x + i, top + 2, 1, 4);
    px(ctx, "#15100B", x, top + 6, w, 1);
    // The slab's own occlusion, fixed to it like the grain.
    const strip = slabShadeStrip();
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, top, w, 8);
    ctx.clip();
    for (let sx = x - (((seed % strip.width) + strip.width) % strip.width); sx < x + w; sx += strip.width) ctx.drawImage(strip, sx, top);
    ctx.restore();
    px(ctx, "#38C5AD", x, top, w, 1);
    px(ctx, "#16BA9F", x, top + 1, w, 1);
    for (let i = 3; i < w - 2; i += 7) if (jumble(Math.floor(x / 3) + i) > 0.5) px(ctx, "#00947E", x + i, top + 7, 1, 1 + Math.floor(jumble(i) * 2));
    return;
  }
  const flick = Math.floor(clock / 6);
  px(ctx, RED.dark, x, top + 2, w, 5);
  px(ctx, RED.main, x, top + 1, w, 1);
  px(ctx, flick % 2 ? "#F2C14E" : "#F58A2E", x, top, w, 1);
  // Cracks, glowing.
  for (let i = 4; i < w - 4; i += 9) {
    px(ctx, "#F58A2E", x + i, top + 3, 2, 1);
    px(ctx, "#F58A2E", x + i + 1, top + 4, 1, 1);
    px(ctx, RED.main, x + i + 2, top + 5, 2, 1);
  }
  for (let i = 2; i < w - 3; i += 6) {
    const tall = 2 + Math.floor(jumble(Math.floor(i) + flick * 31) * 4);
    px(ctx, i % 12 ? "#F58A2E" : "#F2C14E", x + i, top - tall, 2, tall);
    px(ctx, "#F2C14E", x + i, top - 1, 1, 1);
  }
}

/** A hurdle: striped bar on bone legs. Wide ones get a third leg. */
function drawHurdle(ctx: Ctx, x: number, top: number, w: number, h: number) {
  const legs = w > 14 ? [1, Math.floor(w / 2) - 1, w - 3] : [1, w - 3];
  for (const l of legs) {
    px(ctx, BONE.main, x + l, top + 3, 2, h - 4);
    px(ctx, BONE.deep, x + l + 1, top + 3, 1, h - 4);
    px(ctx, BONE.deep, x + l - 1, top + h - 1, 4, 1);
  }
  for (let i = 0; i < w; i += 2) px(ctx, (i / 2) % 2 ? BONE.light : RED.main, x + i, top, Math.min(2, w - i), 3);
  px(ctx, RED.deep, x, top + 3, w, 1);
}

/** A stack of crates, each with a cross brace. */
function drawCrates(ctx: Ctx, x: number, top: number, w: number, h: number) {
  const sizes = [Math.floor(h / 3), Math.floor(h / 3), h - 2 * Math.floor(h / 3)];
  let y = top;
  for (const ch of sizes) {
    px(ctx, RED.deep, x, y, w, ch);
    px(ctx, RED.main, x + 1, y + 1, w - 2, ch - 2);
    px(ctx, RED.light, x + 1, y + 1, w - 2, 1);
    for (let i = 0; i < ch - 4; i++) {
      const d = Math.round((i * (w - 4)) / (ch - 5));
      px(ctx, RED.deep, x + 2 + d, y + 2 + i);
      px(ctx, RED.deep, x + w - 3 - d, y + 2 + i);
    }
    y += ch;
  }
}

/** A stone column hanging from above, teeth at the bottom. Go under it. */
function drawColumn(ctx: Ctx, x: number, w: number, bottom: number) {
  px(ctx, BLUE.main, x, 0, w, bottom);
  for (let y = 0, course = 0; y < bottom - 6; y += 8, course++) {
    px(ctx, BLUE.mortar, x, y, w, 1);
    px(ctx, BLUE.mortar, x + (course % 2 ? 4 : 9), y, 1, 8);
  }
  px(ctx, BLUE.light, x, 0, 2, bottom);
  px(ctx, BLUE.deep, x + w - 2, 0, 2, bottom);
  px(ctx, BONE.main, x, bottom - 6, w, 2);
  px(ctx, BONE.deep, x, bottom - 4, w, 1);
  for (let i = 0; i < w; i += 3) {
    px(ctx, BONE.light, x + i, bottom - 3, 2, 2);
    px(ctx, BONE.light, x + i, bottom - 1, 1, 1);
  }
}

const BRONZE = { light: "#E8B864", main: "#B07A34", deep: "#6E4A1C", dark: "#3A2610" };

/** A pipe's body: bronze, lit down its left, banded every 10 pixels. */
function pipeBody(ctx: Ctx, x: number, top: number, w: number, h: number) {
  if (h <= 0) return;
  px(ctx, BRONZE.main, x + 1, top, w - 2, h);
  px(ctx, BRONZE.light, x + 2, top, 2, h);
  px(ctx, BRONZE.deep, x + w - 4, top, 2, h);
  px(ctx, BRONZE.dark, x + w - 2, top, 1, h);
  for (let y = top + 4; y < top + h - 1; y += 10) px(ctx, BRONZE.deep, x + 1, y, w - 2, 1);
}

/** A brazier pillar up from the ground, coals glowing on its lip: jump over it, but not too high. */
function drawPipe(ctx: Ctx, x: number, top: number, w: number, h: number) {
  pipeBody(ctx, x, top + 4, w, h - 4);
  px(ctx, BRONZE.dark, x - 2, top, w + 4, 5);
  px(ctx, BRONZE.light, x - 1, top + 1, w + 2, 1);
  px(ctx, BRONZE.main, x - 1, top + 2, w + 2, 2);
  for (let i = 0; i < w; i += 3) px(ctx, i % 2 ? RED.light : "#F58A2E", x + i, top - 1, 2, 1);
}

/** A flue hanging from above, its mouth sooty: go under it. */
function drawFlue(ctx: Ctx, x: number, w: number, bottom: number) {
  pipeBody(ctx, x, 0, w, bottom - 4);
  px(ctx, BRONZE.dark, x - 2, bottom - 5, w + 4, 5);
  px(ctx, BRONZE.main, x - 1, bottom - 4, w + 2, 2);
  px(ctx, BRONZE.light, x - 1, bottom - 4, w + 2, 1);
  px(ctx, "#1A120A", x + 2, bottom - 1, w - 4, 1);
}

export function drawHazard(ctx: Ctx, kind: "low" | "tall" | "flyer" | "pipe" | "flue", x: number, top: number, w: number, h: number, bottom: number) {
  if (kind === "flyer") drawColumn(ctx, x, w, bottom);
  else if (kind === "flue") drawFlue(ctx, x, w, bottom);
  else if (kind === "pipe") drawPipe(ctx, x, top, w, h);
  else if (kind === "tall") drawCrates(ctx, x, top, w, h);
  else drawHurdle(ctx, x, top, w, h);
}
