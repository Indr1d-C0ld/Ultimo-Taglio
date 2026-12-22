import * as THREE from "three";
import { GLYPH } from "../segments";

const W = 1024;
const H = 400;

export function createLcd() {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { canvas, tex };
}

const INK = { arm: "#ffa51f", safe: "#c9ee7a", idle: "#b06f24", dead: "#2b1d12" } as const;

/** A LED module as it really looks: every segment is there, the unlit ones just barely. */
export function drawLcd(canvas: HTMLCanvasElement, digits: string, tone: "arm" | "safe" | "dead" | "idle") {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const ground = ctx.createLinearGradient(0, 0, 0, H);
  ground.addColorStop(0, "#0b0705");
  ground.addColorStop(1, "#140c07");
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, W, H);
  const lit = tone !== "dead";
  const chars = digits.padStart(4, "0").slice(-4).split("");
  ctx.save();
  // Figures lean, as on every clock ever bolted to a prop.
  ctx.transform(1, 0, -0.09, 1, 20, 0);
  chars.forEach((ch, i) => figure(ctx, lit ? (GLYPH[ch] ?? "g") : "", 92 + i * 206 + (i > 1 ? 52 : 0), 62, 146, 276, INK[tone]));
  for (const y of [152, 246]) {
    ctx.shadowBlur = lit ? 34 : 0;
    ctx.shadowColor = INK[tone];
    ctx.fillStyle = lit ? INK[tone] : "rgba(255,150,40,0.05)";
    ctx.beginPath();
    ctx.arc(503, y, 15, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Smoked window over it all.
  ctx.shadowBlur = 0;
  ctx.fillStyle = "rgba(0,0,0,0.16)";
  for (let y = 0; y < H; y += 5) ctx.fillRect(0, y, W, 1.6);
}

function figure(ctx: CanvasRenderingContext2D, on: string, x: number, y: number, w: number, h: number, ink: string) {
  const k = 25;
  const gap = 4;
  const m = h / 2;
  // Each segment is a bar with pointed ends, meeting its neighbours on the diagonal.
  const bar = (name: string, cx: number, cy: number, length: number, upright: boolean) => {
    const lit = on.includes(name);
    ctx.shadowBlur = lit ? 30 : 0;
    ctx.shadowColor = ink;
    ctx.fillStyle = lit ? ink : "rgba(255,150,40,0.045)";
    const a = length / 2 - gap;
    const b = k / 2;
    const pts = [[-a, 0], [-a + b, -b], [a - b, -b], [a, 0], [a - b, b], [-a + b, b]] as const;
    ctx.beginPath();
    pts.forEach(([px, py], i) => {
      const [sx, sy] = upright ? [cx + py, cy + px] : [cx + px, cy + py];
      if (i) ctx.lineTo(sx, sy);
      else ctx.moveTo(sx, sy);
    });
    ctx.closePath();
    ctx.fill();
  };
  bar("a", x + w / 2, y, w, false);
  bar("g", x + w / 2, y + m, w, false);
  bar("d", x + w / 2, y + h, w, false);
  bar("f", x, y + m / 2, m, true);
  bar("b", x + w, y + m / 2, m, true);
  bar("e", x, y + m * 1.5, m, true);
  bar("c", x + w, y + m * 1.5, m, true);
}
