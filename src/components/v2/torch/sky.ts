// ============================================
// Torch Run's sky, as an HDRI
// ============================================
// The night sky is worked out in high dynamic range first: real brightness,
// where the moon is hundreds of times brighter than the sky round it and a
// bright star outshines a faint one many times over. Bright things then bloom,
// and the whole sky is tone-mapped down to what a screen can show and dithered
// into pixel-art steps. The same sky also lights the stone (see SKY_LIGHT):
// cool light from above, warm city glow from the horizon, and the moon as a
// light of its own. Looks only: none of this touches the rules.

type Rgb = [number, number, number];

/** Where the moon sits, and how big it is, in view pixels. */
export const MOON = { x: 262, y: 30, r: 9 };

/** How the sky lights things: used by the lighting for the stone. */
export const SKY_LIGHT = {
  /** Straight up: cool, faint. 0–255 scale, already tone-mapped. */
  zenith: [10, 13, 26] as const,
  /** From the horizon: the city's warm glow. */
  horizon: [24, 13, 9] as const,
  /** The moon, as a far-off light: which way it lies, and its colour. */
  moonDir: normalize([0.55, -0.62, 0.56]),
  moon: [150, 160, 190] as const,
};

function normalize([x, y, z]: Rgb): Rgb {
  const l = Math.sqrt(x * x + y * y + z * z);
  return [x / l, y / l, z / l];
}

/** The same jumble every time, for anything that should look random but hold still. */
function jumble(n: number): number {
  let t = Math.imul(n + 0x9e3779b9, 0x85ebca6b);
  t = Math.imul(t ^ (t >>> 13), 0xc2b2ae35);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}

const smooth = (f: number) => f * f * (3 - 2 * f);

function noise(x: number, y: number, seed: number): number {
  const [xi, yi] = [Math.floor(x), Math.floor(y)];
  const at = (i: number, j: number) => jumble(i * 3761 + j * 6689 + seed * 101);
  const [sx, sy] = [smooth(x - xi), smooth(y - yi)];
  const top = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * sx;
  const bottom = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * sx;
  return top + (bottom - top) * sy;
}

function layered(x: number, y: number, seed: number, layers = 4): number {
  let [sum, weight, scale] = [0, 0, 1];
  for (let i = 0; i < layers; i++) {
    sum += noise(x * scale, y * scale, seed + i) / scale;
    weight += 1 / scale;
    scale *= 2;
  }
  return sum / weight;
}

/** ACES filmic tone mapping: bright things roll off instead of clipping flat. */
function aces(x: number): number {
  return Math.min(1, Math.max(0, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)));
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.5);

/** The sky's radiance at each pixel, before any of it is squashed to fit a screen. */
function radiance(w: number, h: number): Float32Array {
  const hdr = new Float32Array(w * h * 3);
  const add = (x: number, y: number, [r, g, b]: Rgb, k = 1) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = (y * w + x) * 3;
    hdr[i] += r * k;
    hdr[i + 1] += g * k;
    hdr[i + 2] += b * k;
  };

  for (let y = 0; y < h; y++) {
    const t = y / h;
    // Deep blue-violet overhead, the city's sodium glow along the bottom.
    const glow = Math.exp(-(1 - t) * 4.2);
    for (let x = 0; x < w; x++) {
      add(x, y, [0.0016 + 0.0018 * t, 0.0016 + 0.0012 * t, 0.0042 + 0.002 * t]);
      add(x, y, [0.05, 0.022, 0.012], glow);
      // The Milky Way: a soft band across the sky, torn by dark dust.
      const line = 104 - x * 0.24;
      const band = Math.exp(-(((y - line) / 24) ** 2));
      if (band > 0.02) {
        const cloud = layered(x / 26, y / 11, 31);
        const dust = smooth(Math.min(1, Math.max(0, (layered(x / 9, y / 5, 47, 3) - 0.42) * 3.5)));
        add(x, y, [0.0065, 0.006, 0.009], band * (0.35 + cloud) * (1 - 0.8 * dust) * (1 - glow));
      }
    }
  }

  // Stars: most faint, a few very bright, more of them along the Milky Way.
  for (let i = 0; i < 260; i++) {
    const x = Math.floor(jumble(i * 3 + 11) * w);
    const y = Math.floor(jumble(i * 3 + 12) * h * 0.78);
    const line = 104 - x * 0.24;
    if (Math.abs(y - line) > 26 && jumble(i * 3 + 13) > 0.45) continue;
    const bright = 0.04 + jumble(i * 7 + 5) ** 9 * 2.4;
    const warm = jumble(i * 11 + 9);
    const color: Rgb = warm > 0.8 ? [1, 0.82, 0.62] : warm < 0.3 ? [0.7, 0.8, 1] : [0.92, 0.92, 1];
    // Fainter the nearer the city's glow.
    add(x, y, color, bright * (1 - Math.exp(-(1 - y / h) * 5)));
  }

  // The moon: bright, a little warm, darker toward its edge, with seas on it.
  const { x: mx, y: my, r } = MOON;
  for (let y = my - r - 1; y <= my + r + 1; y++) {
    for (let x = mx - r - 1; x <= mx + r + 1; x++) {
      const d = Math.sqrt((x - mx) ** 2 + (y - my) ** 2);
      if (d > r) continue;
      const edge = Math.sqrt(1 - (d / r) ** 2);
      const seas = layered(x / 4, y / 4, 59, 3) > 0.56 ? 0.68 : 1;
      add(x, y, [1, 0.94, 0.8], 0.75 * (0.55 + 0.45 * edge) * seas);
    }
  }
  // Its glow, spilling into the sky round it.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = Math.sqrt((x - mx) ** 2 + (y - my) ** 2);
      if (d > r) add(x, y, [0.55, 0.55, 0.62], 0.035 / (1 + ((d - r) / 5) ** 2));
    }
  }
  return hdr;
}

/** Bloom: what's brighter than the screen can show spreads into what's round it. */
function bloom(hdr: Float32Array, w: number, h: number) {
  const over = new Float32Array(hdr.length);
  for (let i = 0; i < hdr.length; i++) over[i] = Math.max(0, hdr[i] - 0.9);
  const blur = (src: Float32Array, dx: number, dy: number) => {
    const out = new Float32Array(src.length);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        for (let c = 0; c < 3; c++) {
          let sum = 0;
          for (let k = -3; k <= 3; k++) {
            const [sx, sy] = [x + k * dx, y + k * dy];
            if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
            sum += src[(sy * w + sx) * 3 + c] * (4 - Math.abs(k));
          }
          out[(y * w + x) * 3 + c] = sum / 16;
        }
      }
    }
    return out;
  };
  const soft = blur(blur(over, 1, 0), 0, 1);
  for (let i = 0; i < hdr.length; i++) hdr[i] += soft[i] * 0.35;
}

/** The sky, tone-mapped and dithered into pixel-art steps, `w` by `h`. */
export function paintHdriSky(w: number, h: number): HTMLCanvasElement {
  const hdr = radiance(w, h);
  bloom(hdr, w, h);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(w, h);
  const EXPOSURE = 1.1;
  const STEPS = 48;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      const o = (y * w + x) * 4;
      const nudge = BAYER[(y & 3) * 4 + (x & 3)];
      for (let c = 0; c < 3; c++) {
        // Tone map, then into screen brightness, then into steps.
        const v = Math.pow(aces(hdr[i + c] * EXPOSURE), 1 / 2.2);
        image.data[o + c] = Math.max(0, Math.min(255, Math.round(Math.floor(v * STEPS + 0.5 + nudge) * (255 / STEPS))));
      }
      image.data[o + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
