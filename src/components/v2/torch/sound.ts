// Torch Run's beeps, made on the spot: no audio files to load.

const MUTE_KEY = "torch-run-muted";

export class TorchSound {
  private ctx: AudioContext | null = null;
  muted = false;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === "1";
    } catch {
      // Storage blocked: sound stays on.
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    try {
      localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
    } catch {}
  }

  /** Browsers only allow sound once the page has been pressed. */
  unlock() {
    try {
      this.ctx ??= new AudioContext();
      void this.ctx.resume();
    } catch {}
  }

  close() {
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }

  /** A square beep sliding between two pitches, `after` seconds from now. */
  private beep(from: number, to: number, seconds: number, volume = 0.04, after = 0) {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const at = this.ctx.currentTime + after;
    const tone = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    tone.type = "square";
    tone.frequency.setValueAtTime(from, at);
    tone.frequency.linearRampToValueAtTime(to, at + seconds);
    gain.gain.setValueAtTime(volume, at);
    gain.gain.linearRampToValueAtTime(0, at + seconds);
    tone.connect(gain).connect(this.ctx.destination);
    tone.start(at);
    tone.stop(at + seconds);
  }

  jump() {
    this.beep(260, 520, 0.1);
  }
  ember() {
    this.beep(660, 660, 0.06);
    this.beep(990, 990, 0.12, 0.04, 0.06);
  }
  star() {
    this.beep(880, 880, 0.05, 0.035);
    this.beep(1175, 1175, 0.05, 0.035, 0.05);
    this.beep(1760, 1760, 0.12, 0.035, 0.1);
  }
  boost() {
    this.beep(200, 900, 0.25, 0.05);
  }
  bump() {
    this.beep(150, 90, 0.08, 0.05);
  }
  lunge() {
    this.beep(500, 220, 0.14, 0.04);
  }
  mirror() {
    this.beep(400, 1200, 0.15, 0.04);
    this.beep(1200, 400, 0.15, 0.04, 0.15);
  }
  lowFlame() {
    this.beep(180, 170, 0.07, 0.03);
  }
  die() {
    this.beep(300, 60, 0.4, 0.06);
  }
}
