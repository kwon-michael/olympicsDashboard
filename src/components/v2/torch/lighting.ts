// ============================================
// Torch Run's lighting: normal and roughness maps for the stone
// ============================================
// The stone has a height map, made from its block layout and some noise. From
// that come a normal map (which way each pixel faces) and a roughness map
// (worn spots are smooth and shine, grit is rough and doesn't). Each frame,
// the torch and anything glowing light the stone pixel by pixel, and the
// result is added over the scene. The sky lights it too: faint cool light on
// whatever faces up, the city's warm glow on what faces sideways, and the moon
// glinting off anything polished. Looks only: none of this touches the rules.

import { SKY_LIGHT } from "./sky";

export interface SurfaceMaps {
  w: number;
  h: number;
  /** x, y, z per pixel, unit length. Screen axes: y points down, z at you. */
  normal: Float32Array;
  /** 0 is polished, 1 is chalky. */
  rough: Float32Array;
  /** Ambient occlusion: 1 is open to the light, 0 is tucked away in a crack. */
  ao: Float32Array;
}

/** Normals from a height map: steeper change, more tilt. Wraps across x. */
export function surfaceMaps(w: number, h: number, height: (x: number, y: number) => number, rough: (x: number, y: number) => number, depth = 2.2): SurfaceMaps {
  const hs = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) hs[y * w + x] = height(x, y);
  const at = (x: number, y: number) => hs[Math.min(h - 1, Math.max(0, y)) * w + ((x + w) % w)];
  const normal = new Float32Array(w * h * 3);
  const r = new Float32Array(w * h);
  const ao = new Float32Array(w * h);
  const REACH = 3;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = -(at(x + 1, y) - at(x - 1, y)) * depth;
      const ny = -(at(x, y + 1) - at(x, y - 1)) * depth;
      const len = Math.sqrt(nx * nx + ny * ny + 1);
      const i = y * w + x;
      normal[i * 3] = nx / len;
      normal[i * 3 + 1] = ny / len;
      normal[i * 3 + 2] = 1 / len;
      r[i] = rough(x, y);
      // How much of what's round this pixel stands above it, nearer counting more.
      let [shut, total] = [0, 0];
      for (let dy = -REACH; dy <= REACH; dy++) {
        for (let dx = -REACH; dx <= REACH; dx++) {
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d === 0 || d > REACH) continue;
          const weight = 1 / d;
          shut += Math.max(0, Math.min(1, (at(x + dx, y + dy) - hs[i]) * 1.6)) * weight;
          total += weight;
        }
      }
      ao[i] = 1 - Math.min(1, (shut / total) * 1.8);
    }
  }
  return { w, h, normal, rough: r, ao };
}

export interface Light {
  x: number;
  y: number;
  /** How far in front of the stone it is. */
  z: number;
  color: readonly [number, number, number];
  power: number;
  reach: number;
}

/** A 4×4 ordered dither, so light falls off in pixel-art steps, not a blur. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.5);
const STEPS = 7;

/**
 * Lights stone into an RGBA buffer the size of the view. Call `surface` for
 * each run of lit stone, then `finish` to add it all over the scene.
 */
export class Lighting {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private image: ImageData;
  private lights: Light[] = [];

  constructor(
    private w: number,
    private h: number
  ) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = w;
    this.canvas.height = h;
    this.ctx = this.canvas.getContext("2d")!;
    this.image = this.ctx.createImageData(w, h);
  }

  begin(lights: Light[]) {
    this.lights = lights;
    this.image.data.fill(0);
  }

  /**
   * Lights a rectangle of the view with `maps`, sampled from (`mx`, `my`) on:
   * the maps wrap across x, so long surfaces can reuse one tile.
   */
  surface(maps: SurfaceMaps, x0: number, y0: number, w: number, h: number, mx: number, my: number) {
    const { data } = this.image;
    const left = Math.max(0, Math.round(x0));
    const right = Math.min(this.w, Math.round(x0 + w));
    const top = Math.max(0, Math.round(y0));
    const bottom = Math.min(this.h, Math.round(y0 + h));
    for (let y = top; y < bottom; y++) {
      const row = Math.min(maps.h - 1, Math.max(0, y - Math.round(y0) + my));
      for (let x = left; x < right; x++) {
        const col = (((x - Math.round(x0) + mx) % maps.w) + maps.w) % maps.w;
        const m = row * maps.w + col;
        const [nx, ny, nz] = [maps.normal[m * 3], maps.normal[m * 3 + 1], maps.normal[m * 3 + 2]];
        const rough = maps.rough[m];
        const open = maps.ao[m];
        const shine = 2 + (1 - rough) * (1 - rough) * 60;
        // The sky first: how much faces up, and how much the moon catches it.
        const up = Math.max(0, -ny);
        const side = 1 - up;
        const sky = (open * (0.35 + 0.65 * nz)) / 255;
        let r = (SKY_LIGHT.zenith[0] * up + SKY_LIGHT.horizon[0] * side) * sky * 255;
        let g = (SKY_LIGHT.zenith[1] * up + SKY_LIGHT.horizon[1] * side) * sky * 255;
        let b = (SKY_LIGHT.zenith[2] * up + SKY_LIGHT.horizon[2] * side) * sky * 255;
        const [ox, oy, oz] = SKY_LIGHT.moonDir;
        const oh = Math.sqrt(ox * ox + oy * oy + (oz + 1) ** 2);
        const glint = Math.pow(Math.max(0, (nx * ox + ny * oy + nz * (oz + 1)) / oh), shine * 1.5) * (1 - rough) * open * 0.5;
        r += SKY_LIGHT.moon[0] * glint;
        g += SKY_LIGHT.moon[1] * glint;
        b += SKY_LIGHT.moon[2] * glint;
        for (const l of this.lights) {
          const [lx, ly, lz] = [l.x - x, l.y - y, l.z];
          const dist = Math.sqrt(lx * lx + ly * ly + lz * lz);
          if (dist >= l.reach) continue;
          const [ux, uy, uz] = [lx / dist, ly / dist, lz / dist];
          const diffuse = Math.max(0, nx * ux + ny * uy + nz * uz);
          // Halfway between the light and your eye, which looks straight in.
          const [hx, hy, hz] = [ux, uy, uz + 1];
          const hl = Math.sqrt(hx * hx + hy * hy + hz * hz);
          const spec = Math.pow(Math.max(0, (nx * hx + ny * hy + nz * hz) / hl), shine) * (1 - rough) * 1.4;
          const fade = (1 - dist / l.reach) ** 2;
          // Light reaches into the cracks less, and glints there less still.
          const amount = (diffuse * 0.5 * open + spec * open * open) * fade * l.power;
          r += l.color[0] * amount;
          g += l.color[1] * amount;
          b += l.color[2] * amount;
        }
        if (r + g + b < 1) continue;
        // Into steps, dithered, so it stays pixel art.
        const step = (v: number) => Math.max(0, Math.min(255, Math.floor((v / 255) * STEPS + 0.5 + BAYER[(y & 3) * 4 + (x & 3)]) * (255 / STEPS)));
        const i = (y * this.w + x) * 4;
        data[i] = step(r);
        data[i + 1] = step(g);
        data[i + 2] = step(b);
        data[i + 3] = 255;
      }
    }
  }

  /** Adds the light over whatever's on `target` already. */
  finish(target: CanvasRenderingContext2D) {
    this.ctx.putImageData(this.image, 0, 0);
    const was = target.globalCompositeOperation;
    target.globalCompositeOperation = "lighter";
    target.drawImage(this.canvas, 0, 0);
    target.globalCompositeOperation = was;
  }
}
