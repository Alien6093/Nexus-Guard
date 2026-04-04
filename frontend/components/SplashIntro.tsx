"use client";

import { useEffect, useRef, useState } from "react";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────
type Phase = 1 | 2 | 3;

interface SplashIntroProps {
  onComplete: () => void;
}

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────
const TERMINAL_LINES = [
  "INITIALIZING NEXUSGUARD PROTOCOLS...",
  "MOUNTING VAULTLESS TOKENIZATION ENGINE...",
  "LOADING LOUVAIN COMMUNITY DETECTION...",
  "ACCESS GRANTED.",
];

// High-contrast on white background
const PHASE1_NODE_COLORS = ["#0f172a", "#dc2626", "#1d4ed8", "#374151"];

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Safely converts a 6- or 3-digit hex color string + an alpha value
 * into a well-formed rgba() string suitable for canvas gradient stops.
 */
function safeHexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  const r = parseInt(full.substring(0, 2), 16);
  const g = parseInt(full.substring(2, 4), 16);
  const b = parseInt(full.substring(4, 6), 16);
  if (isNaN(r) || isNaN(g) || isNaN(b)) return `rgba(120,120,120,${alpha})`;
  return `rgba(${r},${g},${b},${Math.min(1, Math.max(0, alpha))})`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────
export default function SplashIntro({ onComplete }: SplashIntroProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animRef = useRef<number>(0);
  // Allows the rAF loop to bail out the moment phase changes
  const activeRef = useRef(true);

  const [phase, setPhase] = useState<Phase>(1);
  const [terminalLine, setTerminalLine] = useState(0);
  const [cursorVisible, setCursorVisible] = useState(true);
  const [glitchWhite, setGlitchWhite] = useState(false);

  // ── PHASE ORCHESTRATION ────────────────────────────────────────────────────

  // Phase 1 → Phase 2: hard cut at 2500 ms
  useEffect(() => {
    const t = setTimeout(() => {
      activeRef.current = false;
      setPhase(2);
    }, 2500);
    return () => clearTimeout(t);
  }, []);

  // Phase 2: sequential terminal line replacement + hard cut to phase 3
  useEffect(() => {
    if (phase !== 2) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    // Each line replaces the previous; final "ACCESS GRANTED." stays longest
    [0, 550, 1150, 1900].forEach((delay, i) => {
      timers.push(setTimeout(() => setTerminalLine(i), delay));
    });
    // Hard cut to phase 3 after 2500 ms of phase 2
    timers.push(setTimeout(() => setPhase(3), 2500));
    return () => timers.forEach(clearTimeout);
  }, [phase]);

  // Blinking cursor — only active during phase 2
  useEffect(() => {
    if (phase !== 2) return;
    const id = setInterval(() => setCursorVisible((v) => !v), 520);
    return () => clearInterval(id);
  }, [phase]);

  // Phase 3: rapid glitch flashes → onComplete (hard dashboard reveal)
  useEffect(() => {
    if (phase !== 3) return;
    const pattern = [true, false, true, false, true, false];
    let i = 0;
    const id = setInterval(() => {
      if (i < pattern.length) {
        setGlitchWhite(pattern[i++]);
      } else {
        clearInterval(id);
        onComplete();
      }
    }, 65);
    return () => clearInterval(id);
  }, [phase, onComplete]);

  // ── PHASE 1: CANVAS TOPOLOGY ANIMATION ────────────────────────────────────
  useEffect(() => {
    if (phase !== 1) return;
    activeRef.current = true;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    const W = window.innerWidth;
    const H = window.innerHeight;
    canvas.width = W;
    canvas.height = H;

    // Pre-generate all nodes upfront — they appear immediately
    interface CNode { x: number; y: number; r: number; color: string }
    const TOTAL = 44;
    const nodes: CNode[] = Array.from({ length: TOTAL }, () => ({
      x: 72 + Math.random() * (W - 144),
      y: 72 + Math.random() * (H - 144),
      r: 2.5 + Math.random() * 3.5,
      color: PHASE1_NODE_COLORS[Math.floor(Math.random() * PHASE1_NODE_COLORS.length)],
    }));

    // Build all edges, then shuffle for a randomised drawing order
    interface CEdge { from: CNode; to: CNode; color: string }
    const edges: CEdge[] = [];
    nodes.forEach((n, i) => {
      const linkCount = 2 + Math.floor(Math.random() * 3);
      for (let c = 0; c < linkCount; c++) {
        const j = Math.floor(Math.random() * TOTAL);
        if (j !== i) edges.push({ from: n, to: nodes[j], color: n.color });
      }
    });
    edges.sort(() => Math.random() - 0.5);

    const startTime = performance.now();
    const DRAW_DURATION = 2100; // finish drawing all edges by 2100 ms

    const frame = (now: number) => {
      if (!activeRef.current) return;
      const elapsed = now - startTime;

      // White canvas
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, W, H);

      // How many edges are fully drawn
      const ratio = Math.min(1, elapsed / DRAW_DURATION);
      const revealed = Math.floor(ratio * edges.length);

      // Rendered (completed) edges
      for (let i = 0; i < revealed; i++) {
        const e = edges[i];
        ctx.beginPath();
        ctx.moveTo(e.from.x, e.from.y);
        ctx.lineTo(e.to.x, e.to.y);
        ctx.strokeStyle = safeHexToRgba(e.color, 0.28);
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }

      // Current in-progress edge — animated travelling line + spark tip
      if (revealed < edges.length && elapsed > 0) {
        const cur = edges[revealed];
        const msPerEdge = DRAW_DURATION / edges.length;
        const within = (elapsed % msPerEdge) / msPerEdge;
        const tx = cur.from.x + (cur.to.x - cur.from.x) * within;
        const ty = cur.from.y + (cur.to.y - cur.from.y) * within;
        ctx.beginPath();
        ctx.moveTo(cur.from.x, cur.from.y);
        ctx.lineTo(tx, ty);
        ctx.strokeStyle = safeHexToRgba(cur.color, 1);
        ctx.lineWidth = 1.6;
        ctx.stroke();
        // Spark
        ctx.beginPath();
        ctx.arc(tx, ty, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = cur.color;
        ctx.fill();
      }

      // Nodes on top (always fully visible)
      nodes.forEach((n) => {
        const grd = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r * 3);
        grd.addColorStop(0, safeHexToRgba(n.color, 0.22));
        grd.addColorStop(1, safeHexToRgba(n.color, 0));
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r * 3, 0, Math.PI * 2);
        ctx.fillStyle = grd;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fillStyle = n.color;
        ctx.fill();
      });

      // HUD — dark ink on white
      ctx.textAlign = "center";
      ctx.font = "bold 12px 'Courier New', monospace";
      ctx.fillStyle = "rgba(15,23,42,0.28)";
      ctx.fillText("NEXUSGUARD  //  THREAT INTELLIGENCE MATRIX", W / 2, 38);

      ctx.textAlign = "left";
      ctx.font = "bold 10px 'Courier New', monospace";
      ctx.fillStyle = "rgba(15,23,42,0.35)";
      ctx.fillText(
        `TOPOLOGY SCAN  —  ${revealed} / ${edges.length} LINKS MAPPED`,
        32,
        H - 32
      );

      animRef.current = requestAnimationFrame(frame);
    };

    animRef.current = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(animRef.current);
      activeRef.current = false;
    };
  }, [phase]);

  // ── BACKGROUND COLOR ───────────────────────────────────────────────────────
  const bgColor =
    phase === 3
      ? glitchWhite
        ? "#ffffff"
        : "#000000"
      : phase === 2
      ? "#0f172a"
      : "#ffffff";

  // ── RENDER ─────────────────────────────────────────────────────────────────
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden"
      style={{ backgroundColor: bgColor }}
    >
      {/* ── Phase 1: Canvas ─────────────────────────────────── */}
      {phase === 1 && (
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
      )}

      {/* ── Phase 2: Secure Terminal ─────────────────────────── */}
      {phase === 2 && (
        <div className="relative z-10 w-full max-w-xl px-6">
          {/* CRT scanline texture */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                "repeating-linear-gradient(0deg,transparent,transparent 2px,rgba(255,255,255,0.02) 2px,rgba(255,255,255,0.02) 4px)",
            }}
          />

          {/* Terminal window */}
          <div className="border border-slate-700/50 bg-slate-950/90 rounded-sm shadow-[0_0_80px_rgba(59,130,246,0.1)]">
            {/* macOS-style title bar */}
            <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-800">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500/70" />
              <span className="w-2.5 h-2.5 rounded-full bg-yellow-500/70" />
              <span className="w-2.5 h-2.5 rounded-full bg-green-500/70" />
              <span className="ml-2 font-mono text-[11px] text-slate-500 tracking-widest">
                nexusguard — secure boot
              </span>
            </div>

            {/* Single active line — replaced, never stacked */}
            <div className="px-6 py-8 font-mono text-sm flex items-center min-h-[88px]">
              <span className="text-blue-500 select-none mr-2.5">$&nbsp;</span>
              <span
                className={
                  terminalLine === TERMINAL_LINES.length - 1
                    ? "text-green-400 font-bold tracking-wide"
                    : "text-slate-200"
                }
              >
                {TERMINAL_LINES[terminalLine]}
              </span>
              {/* Block cursor */}
              <span
                className="inline-block w-[9px] h-[1.1em] ml-0.5 bg-slate-300 align-middle"
                style={{ opacity: cursorVisible ? 1 : 0 }}
              />
            </div>
          </div>

          {/* Footer status row */}
          <div className="mt-3 flex justify-between font-mono text-[10px] text-slate-600 px-1">
            <span>NEXUSGUARD SECURE BOOT v1.0.0</span>
            <span>ENCRYPTED CHANNEL ACTIVE</span>
          </div>
        </div>
      )}

      {/* Phase 3 renders only the glitching background — no children needed */}
    </div>
  );
}
