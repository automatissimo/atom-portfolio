"use client";

import { useEffect, useRef, useState } from "react";
import { Strategy } from "../types";

interface Props {
  core: Strategy;
  satellites: Strategy[];
}

interface ElectronState {
  strategy: Strategy;
  angle: number;
  speed: number;
  direction: 1 | -1;
  radius: number;
  inclination: number;
  axisRotation: number;
  size: number;
  color: string;
  glowColor: string;
  _x?: number;
  _y?: number;
  _z?: number;
}

// Orbit planes distributed to look like a 3D atom
const ORBIT_CONFIGS = [
  { inclination: 1.15, axisRotation: 0.0 },
  { inclination: 1.15, axisRotation: 1.05 },
  { inclination: 1.15, axisRotation: 2.09 },
  { inclination: 0.0,  axisRotation: 0.0 },
  { inclination: 1.15, axisRotation: 3.14 },
  { inclination: 1.15, axisRotation: 4.19 },
  { inclination: 1.57, axisRotation: 0.0 },
  { inclination: 1.57, axisRotation: 1.57 },
];

// ── Colour system ─────────────────────────────────────────────
// Continuous diverging palette: the hue shifts with the *magnitude*
// of the return, so a +2% and a +18% are visibly different shades.
// Gains sweep teal → cyan → blue, losses sweep amber → orange → red.
function hslToHex(h: number, s: number, l: number): string {
  s /= 100;
  l /= 100;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

function returnColor(ret: number): { color: string; glow: string } {
  const m = Math.min(Math.abs(ret) / 25, 1); // 0 (flat) → 1 (extreme)
  const hue = ret >= 0 ? 165 + 40 * m : 45 - 45 * m;
  return {
    color: hslToHex(hue, 90, 56),
    glow: hslToHex(hue, 95, 46),
  };
}

function pseudoRand(seed: number, max = 1): number {
  const s = Math.sin(seed * 9301 + 49297) * 233280;
  return (s - Math.floor(s)) * max;
}

function formatReturn(ret: number): string {
  return (ret >= 0 ? "+" : "") + ret.toFixed(2) + "%";
}

// ── 3D orbit position ─────────────────────────────────────────
function orbitPos(
  cx: number, cy: number,
  R: number, incl: number, axisRot: number, theta: number
): { x: number; y: number; z: number } {
  const lx =  R * Math.cos(theta);
  const ly =  R * Math.sin(theta) * Math.cos(incl);
  const lz =  R * Math.sin(theta) * Math.sin(incl);

  return {
    x: cx + lx * Math.cos(axisRot) - ly * Math.sin(axisRot),
    y: cy + lx * Math.sin(axisRot) + ly * Math.cos(axisRot),
    z: lz,
  };
}

// ── Orbital ring (back or front half) ─────────────────────────
function drawRingHalf(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number,
  R: number, incl: number, axisRot: number,
  half: "back" | "front",
  color: string
) {
  const steps = 80;
  const isFront = half === "front";
  const startTheta = isFront ? 0       : Math.PI;
  const endTheta   = isFront ? Math.PI : Math.PI * 2;
  const alpha      = isFront ? 0.90    : 0.25;
  const width      = isFront ? 2.5     : 1.2;

  // Outer tube shadow (dark)
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const theta = startTheta + (i / steps) * (endTheta - startTheta);
    const pos = orbitPos(cx, cy, R, incl, axisRot, theta);
    i === 0 ? ctx.moveTo(pos.x, pos.y) : ctx.lineTo(pos.x, pos.y);
  }
  ctx.strokeStyle = `rgba(0,0,0,${alpha * 0.5})`;
  ctx.lineWidth = width + 3;
  ctx.stroke();

  // Main ring
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const theta = startTheta + (i / steps) * (endTheta - startTheta);
    const pos = orbitPos(cx, cy, R, incl, axisRot, theta);
    i === 0 ? ctx.moveTo(pos.x, pos.y) : ctx.lineTo(pos.x, pos.y);
  }
  ctx.strokeStyle = hex2rgba(color, alpha);
  ctx.lineWidth = width;
  ctx.stroke();

  // Highlight (bright center line)
  if (isFront) {
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const theta = startTheta + (i / steps) * (endTheta - startTheta);
      const pos = orbitPos(cx, cy, R, incl, axisRot, theta);
      i === 0 ? ctx.moveTo(pos.x, pos.y) : ctx.lineTo(pos.x, pos.y);
    }
    ctx.strokeStyle = `rgba(255,255,255,0.35)`;
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }
}

// ── Electron (glowing sphere) ─────────────────────────────────
function drawElectron(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, size: number,
  color: string, glowColor: string
) {
  // Glow halo
  const halo = ctx.createRadialGradient(x, y, 0, x, y, size * 3);
  halo.addColorStop(0, hex2rgba(glowColor, 0.5));
  halo.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, size * 3, 0, Math.PI * 2);
  ctx.fill();

  // Sphere body
  const sphere = ctx.createRadialGradient(x - size * 0.3, y - size * 0.35, size * 0.05, x, y, size);
  sphere.addColorStop(0, "#ffffff");
  sphere.addColorStop(0.25, lighten(color, 80));
  sphere.addColorStop(0.7, color);
  sphere.addColorStop(1, darken(color, 60));
  ctx.beginPath();
  ctx.arc(x, y, size, 0, Math.PI * 2);
  ctx.fillStyle = sphere;
  ctx.fill();
}

// ── Nucleus ───────────────────────────────────────────────────
// Nucleons packed in a 3D cluster (unit coords), tumbled in real time.
const NUCLEONS: { x: number; y: number; z: number; t: "p" | "n" }[] = [
  { x:  0.00, y:  0.00, z:  0.00, t: "p" },
  { x:  0.52, y:  0.10, z:  0.05, t: "n" },
  { x: -0.48, y: -0.08, z:  0.12, t: "n" },
  { x:  0.12, y:  0.50, z: -0.10, t: "p" },
  { x: -0.14, y: -0.52, z:  0.08, t: "p" },
  { x:  0.30, y: -0.30, z:  0.42, t: "n" },
  { x: -0.32, y:  0.30, z: -0.38, t: "n" },
  { x:  0.34, y:  0.34, z:  0.34, t: "p" },
  { x: -0.36, y: -0.34, z: -0.30, t: "p" },
  { x:  0.10, y: -0.20, z: -0.52, t: "n" },
  { x: -0.10, y:  0.22, z:  0.52, t: "n" },
  { x:  0.46, y: -0.42, z: -0.14, t: "p" },
  { x: -0.46, y:  0.42, z:  0.16, t: "p" },
  { x:  0.05, y:  0.06, z: -0.30, t: "n" },
];

// Rotate a point around the Y then X axis.
function rot3(
  p: { x: number; y: number; z: number },
  ay: number, ax: number
): { x: number; y: number; z: number } {
  const cay = Math.cos(ay), say = Math.sin(ay);
  const x1 =  p.x * cay + p.z * say;
  const z1 = -p.x * say + p.z * cay;
  const cax = Math.cos(ax), sax = Math.sin(ax);
  const y2 = p.y * cax - z1 * sax;
  const z2 = p.y * sax + z1 * cax;
  return { x: x1, y: y2, z: z2 };
}

// Multiply an #rrggbb colour by a brightness factor.
function shade(hex: string, f: number): string {
  const r = Math.round(Math.min(255, parseInt(hex.slice(1, 3), 16) * f));
  const g = Math.round(Math.min(255, parseInt(hex.slice(3, 5), 16) * f));
  const b = Math.round(Math.min(255, parseInt(hex.slice(5, 7), 16) * f));
  return `rgb(${r},${g},${b})`;
}

function drawNucleus(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number, r: number,
  time: number, name: string, ret: number
) {
  // Outer glow
  const glow = ctx.createRadialGradient(cx, cy, r * 0.3, cx, cy, r * 2.7);
  glow.addColorStop(0, "rgba(255,190,70,0.28)");
  glow.addColorStop(0.4, "rgba(210,90,25,0.13)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 2.7, 0, Math.PI * 2);
  ctx.fill();

  // Tumble the cluster in 3D, project orthographically, sort back → front.
  const ay = time * 0.0003;
  const ax = Math.sin(time * 0.00022) * 0.6;
  const spread = 1.4;

  const projected = NUCLEONS.map((nuc) => {
    const p = rot3(nuc, ay, ax);
    return {
      sx: cx + p.x * r * spread,
      sy: cy + p.y * r * spread,
      z: p.z,
      rad: r * 0.5 * (1 + p.z * 0.3), // perspective: closer = bigger
      type: nuc.t,
    };
  });
  projected.sort((a, b) => a.z - b.z);
  projected.forEach((n) => drawNucleon(ctx, n.sx, n.sy, n.rad, n.z, n.type));

  // Label
  const shortName = name.length > 18 ? name.slice(0, 16) + "…" : name;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.font = "bold 11px Inter,Arial,sans-serif";
  ctx.fillStyle = "rgba(0,0,0,0.7)";
  ctx.fillText(shortName, cx + 1, cy + r * 1.9 + 1);
  ctx.fillStyle = "#ffe8a0";
  ctx.fillText(shortName, cx, cy + r * 1.9);

  ctx.font = "10px Inter,Arial,sans-serif";
  const retColor = ret >= 0 ? "#6effb0" : "#ff8866";
  ctx.fillStyle = "rgba(0,0,0,0.7)";
  ctx.fillText(formatReturn(ret), cx + 1, cy + r * 1.9 + 15);
  ctx.fillStyle = retColor;
  ctx.fillText(formatReturn(ret), cx, cy + r * 1.9 + 14);
}

// A single glossy nucleon lit from the upper-left, depth-shaded.
function drawNucleon(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, rad: number,
  z: number, type: "p" | "n"
) {
  const depth = (z + 1) / 2;          // 0 = far, 1 = near
  const dim = 0.55 + 0.45 * depth;    // depth fog

  // Soft contact shadow to separate overlapping nucleons
  const sh = ctx.createRadialGradient(x, y + rad * 0.15, rad * 0.2, x, y + rad * 0.15, rad * 1.3);
  sh.addColorStop(0, "rgba(0,0,0,0.30)");
  sh.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.arc(x, y + rad * 0.1, rad * 1.3, 0, Math.PI * 2);
  ctx.fill();

  // Palette: protons warm red, neutrons cool pearly silver
  const pal =
    type === "p"
      ? { light: "#ff9c86", mid: "#f0463a", dark: "#6e0f0c", rim: "255,120,80" }
      : { light: "#f4f7ff", mid: "#b4c1e0", dark: "#33436a", rim: "130,195,255" };

  // Sphere body
  const g = ctx.createRadialGradient(x - rad * 0.35, y - rad * 0.4, rad * 0.05, x, y, rad);
  g.addColorStop(0, shade("#ffffff", dim));
  g.addColorStop(0.18, shade(pal.light, dim));
  g.addColorStop(0.62, shade(pal.mid, dim));
  g.addColorStop(1, shade(pal.dark, dim));
  ctx.beginPath();
  ctx.arc(x, y, rad, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();

  // Coloured fresnel rim (adds palette richness at the edges)
  ctx.beginPath();
  ctx.arc(x, y, rad * 0.97, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(${pal.rim},${0.4 * dim})`;
  ctx.lineWidth = rad * 0.12;
  ctx.stroke();

  // Primary specular highlight
  const sp = ctx.createRadialGradient(
    x - rad * 0.3, y - rad * 0.36, 0,
    x - rad * 0.3, y - rad * 0.36, rad * 0.5
  );
  sp.addColorStop(0, `rgba(255,255,255,${0.92 * dim})`);
  sp.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = sp;
  ctx.beginPath();
  ctx.arc(x - rad * 0.28, y - rad * 0.34, rad * 0.45, 0, Math.PI * 2);
  ctx.fill();

  // Neutrons get an extra glossy sparkle for a pearlescent finish
  if (type === "n") {
    ctx.fillStyle = `rgba(255,255,255,${0.55 * dim})`;
    ctx.beginPath();
    ctx.arc(x + rad * 0.26, y + rad * 0.3, rad * 0.11, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ── Background ────────────────────────────────────────────────
function drawBackground(
  ctx: CanvasRenderingContext2D,
  W: number, H: number, cx: number, cy: number,
  time: number
) {
  ctx.fillStyle = "#04061a";
  ctx.fillRect(0, 0, W, H);

  // Nebula glow at center
  const pulse = Math.sin(time * 0.0005) * 0.08 + 0.18;
  const nebula = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(W, H) * 0.45);
  nebula.addColorStop(0, `rgba(10,30,80,${pulse})`);
  nebula.addColorStop(0.5, `rgba(5,15,50,${pulse * 0.5})`);
  nebula.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = nebula;
  ctx.fillRect(0, 0, W, H);

  // Stars
  for (let i = 0; i < 160; i++) {
    const sx = pseudoRand(i * 4,     W);
    const sy = pseudoRand(i * 4 + 1, H);
    const br = pseudoRand(i * 4 + 2, 1.2) + 0.2;
    const tw = Math.sin(time * 0.0008 * (0.5 + pseudoRand(i * 4 + 3)) + i) * 0.3 + 0.7;
    ctx.beginPath();
    ctx.arc(sx, sy, br * tw, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(200,220,255,${tw * 0.8})`;
    ctx.fill();
  }
}

// ── Electron label ────────────────────────────────────────────
function drawElectronLabel(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, r: number, strategy: Strategy
) {
  const labelY = y + r + 6;
  const name = strategy.name.length > 14 ? strategy.name.slice(0, 13) + "…" : strategy.name;
  const fontSize = Math.max(8, Math.min(11, r * 1.5));

  ctx.font = `bold ${fontSize}px Inter,Arial,sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";

  ctx.fillStyle = "rgba(0,0,20,0.75)";
  ctx.fillText(name, x + 1, labelY + 1);
  ctx.fillStyle = "#e8f4ff";
  ctx.fillText(name, x, labelY);

  ctx.font = `${fontSize - 1}px Inter,Arial,sans-serif`;
  const retColor = strategy.return >= 0 ? "#5af0c0" : "#ff8855";
  ctx.fillStyle = "rgba(0,0,20,0.75)";
  ctx.fillText(formatReturn(strategy.return), x + 1, labelY + fontSize + 2);
  ctx.fillStyle = retColor;
  ctx.fillText(formatReturn(strategy.return), x, labelY + fontSize + 1);
}

// ── Helpers ───────────────────────────────────────────────────
function hex2rgba(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function lighten(hex: string, amount: number): string {
  const r = Math.min(255, parseInt(hex.slice(1, 3), 16) + amount);
  const g = Math.min(255, parseInt(hex.slice(3, 5), 16) + amount);
  const b = Math.min(255, parseInt(hex.slice(5, 7), 16) + amount);
  return `rgb(${r},${g},${b})`;
}

function darken(hex: string, amount: number): string {
  const r = Math.max(0, parseInt(hex.slice(1, 3), 16) - amount);
  const g = Math.max(0, parseInt(hex.slice(3, 5), 16) - amount);
  const b = Math.max(0, parseInt(hex.slice(5, 7), 16) - amount);
  return `rgb(${r},${g},${b})`;
}

// ── Main component ─────────────────────────────────────────────
export default function AtomSystem({ core, satellites }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animRef   = useRef<number>(0);
  const statesRef = useRef<ElectronState[]>([]);
  const [tooltip, setTooltip] = useState<{ x: number; y: number; s: Strategy } | null>(null);

  useEffect(() => {
    const maxWeight = Math.max(...satellites.map(s => s.weight), 1);

    statesRef.current = satellites.map((s, i) => {
      const cfg = ORBIT_CONFIGS[i % ORBIT_CONFIGS.length];
      const gain = s.return >= 0;
      const { color, glow } = returnColor(s.return);
      return {
        strategy:    s,
        angle:       (i / satellites.length) * Math.PI * 2,
        speed:       0.000225 + Math.min(Math.abs(s.return) / 20, 1) * 0.0006,
        direction:   gain ? 1 : -1,
        radius:      130 + (i % 3) * 30,
        inclination: cfg.inclination,
        axisRotation:cfg.axisRotation,
        size:        8 + (s.weight / maxWeight) * 16,
        color,
        glowColor:   glow,
      };
    });
  }, [satellites]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let lastTime = 0;

    function draw(ts: number) {
      const dt = Math.min(ts - lastTime, 50);
      lastTime = ts;

      // Backing store is sized in device pixels (HiDPI); draw in CSS pixels
      const dpr = window.devicePixelRatio || 1;
      const W  = canvas!.width / dpr;
      const H  = canvas!.height / dpr;
      const cx = W / 2;
      const cy = H / 2;

      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx!.clearRect(0, 0, W, H);
      drawBackground(ctx!, W, H, cx, cy, ts);

      // ── 1. Back halves of all rings ──────────────────────────
      statesRef.current.forEach(el => {
        drawRingHalf(ctx!, cx, cy, el.radius, el.inclination, el.axisRotation, "back", el.color);
      });

      // ── 2. Nucleus ──────────────────────────────────────────
      drawNucleus(ctx!, cx, cy, 32, ts, core.name, core.return);

      // ── 3. Front halves + electrons ─────────────────────────
      // Sort by z so closer electrons render on top
      const states = [...statesRef.current];
      states.sort((a, b) => (a._z ?? 0) - (b._z ?? 0));

      // Draw front rings in z-order
      states.forEach(el => {
        drawRingHalf(ctx!, cx, cy, el.radius, el.inclination, el.axisRotation, "front", el.color);
      });

      // Update + draw electrons
      statesRef.current.forEach(el => {
        el.angle += el.direction * el.speed * dt;
        const pos = orbitPos(cx, cy, el.radius, el.inclination, el.axisRotation, el.angle);
        el._x = pos.x;
        el._y = pos.y;
        el._z = pos.z;

        // Only draw electron if it's not behind the nucleus (z-culling is soft)
        const depthFade = Math.max(0.3, (pos.z / el.radius + 1) / 2);
        ctx!.globalAlpha = depthFade;
        drawElectron(ctx!, pos.x, pos.y, el.size, el.color, el.glowColor);
        ctx!.globalAlpha = 1;

        drawElectronLabel(ctx!, pos.x, pos.y, el.size, el.strategy);
      });

      animRef.current = requestAnimationFrame(draw);
    }

    animRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animRef.current);
  }, [core, satellites]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width  = Math.round(canvas.offsetWidth * dpr);
      canvas.height = Math.round(canvas.offsetHeight * dpr);
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  function handleMouseMove(e: React.MouseEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    for (const el of statesRef.current) {
      if (el._x === undefined) continue;
      const dx = mx - el._x;
      const dy = my - el._y!;
      if (Math.sqrt(dx * dx + dy * dy) < el.size + 10) {
        setTooltip({ x: e.clientX, y: e.clientY, s: el.strategy });
        return;
      }
    }
    setTooltip(null);
  }

  return (
    <div className="relative w-full h-full">
      <canvas
        ref={canvasRef}
        className="w-full h-full cursor-crosshair"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setTooltip(null)}
      />
      {tooltip && (
        <div
          className="fixed z-50 bg-gray-900/95 border border-cyan-800/60 rounded-xl p-4 pointer-events-none shadow-2xl min-w-[200px]"
          style={{ left: tooltip.x + 16, top: tooltip.y - 10 }}
        >
          <div className="font-bold text-white text-sm mb-2">{tooltip.s.name}</div>
          <div className="flex justify-between gap-4 text-xs">
            <span className="text-gray-400">Peso</span>
            <span className="text-white font-semibold">{tooltip.s.weight.toFixed(2)}%</span>
          </div>
          <div className="flex justify-between gap-4 text-xs mt-1">
            <span className="text-gray-400">Rendimento</span>
            <span className={`font-semibold ${tooltip.s.return >= 0 ? "text-cyan-400" : "text-orange-400"}`}>
              {formatReturn(tooltip.s.return)}
            </span>
          </div>
          <div className="flex justify-between gap-4 text-xs mt-1">
            <span className="text-gray-400">Orbita</span>
            <span className={tooltip.s.return >= 0 ? "text-cyan-400" : "text-orange-400"}>
              {tooltip.s.return >= 0 ? "⟳ orario" : "⟲ antiorario"}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
