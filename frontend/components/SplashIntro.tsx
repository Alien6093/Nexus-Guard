"use client";

import { useEffect, useRef, useState } from "react";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────
type Phase = 1 | 2 | 3;

interface SplashIntroProps {
  onComplete: () => void;
  isDataReady: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────
const TERMINAL_LINES = [
  "ESTABLISHING SECURE WEBSOCKET TUNNEL...",
  "MOUNTING VAULTLESS TOKENIZATION ENGINE...",
  "COMPILING DIRECTED GRAPH TOPOLOGY...",
  "AWAITING LIVE ML INFERENCE PAYLOAD...",
];

const PHASE1_NODE_COLORS = ["#0f172a", "#dc2626", "#1d4ed8", "#374151"];

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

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

/**
 * Aggressive visual decryption effect running locally on string updates.
 */
function useCipherScramble(finalText: string) {
  const [text, setText] = useState("");
  
  useEffect(() => {
    const chars = "&%#@!*?$+^=-_~<>[]{}";
    let iteration = 0;
    
    // Start aggressively scrambled instantly
    setText(finalText.split("").map(l => l === " " ? " " : chars[Math.floor(Math.random() * chars.length)]).join(""));
    
    const interval = setInterval(() => {
      setText(finalText.split("").map((letter, index) => {
        if (letter === " ") return " ";
        if (index < iteration) {
          return finalText[index];
        }
        return chars[Math.floor(Math.random() * chars.length)];
      }).join(""));
      
      if (iteration >= finalText.length) {
        clearInterval(interval);
      }
      iteration += 1/1.5; // Decryption speed
    }, 30);
    
    return () => clearInterval(interval);
  }, [finalText]);
  
  return text;
}

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────
export default function SplashIntro({ onComplete, isDataReady }: SplashIntroProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animRef = useRef<number>(0);
  const activeRef = useRef(true);

  const [phase, setPhase] = useState<Phase>(1);
  const [terminalLine, setTerminalLine] = useState(0);
  const [cursorVisible, setCursorVisible] = useState(true);
  const [glitchWhite, setGlitchWhite] = useState(false);

  // Derive the active string to display
  const activeText = terminalLine === -1 
    ? "ACCESS GRANTED. TOPOLOGY IMPORTED." 
    : TERMINAL_LINES[terminalLine];
    
  // Pass it through the aggressive Cipher hook
  const scrambledText = useCipherScramble(activeText);

  // ── PHASE ORCHESTRATION ────────────────────────────────────────────────────

  // Phase 1 -> Phase 2: hard cut at 2500 ms independently
  useEffect(() => {
    const t = setTimeout(() => {
      activeRef.current = false;
      setPhase(2);
    }, 2500);
    return () => clearTimeout(t);
  }, []);

  // Phase 2: Cipher loop -> Wait for Data -> Hard Cut Phase 3
  useEffect(() => {
    if (phase !== 2) return;
    
    if (isDataReady) {
      setTerminalLine(-1); // Switch to SUCCESS line
      const t = setTimeout(() => setPhase(3), 1200); // Give user 1.2s to read success
      return () => clearTimeout(t);
    }

    // Keep looping the loading terminals indefinitely every 1.5 seconds
    const id = setInterval(() => {
      setTerminalLine((v) => (v + 1) % TERMINAL_LINES.length);
    }, 1500);

    return () => clearInterval(id);
  }, [phase, isDataReady]);

  // Blinking cursor
  useEffect(() => {
    if (phase !== 2) return;
    const id = setInterval(() => setCursorVisible((v) => !v), 520);
    return () => clearInterval(id);
  }, [phase]);

  // Phase 3: rapid glitch flashes
  useEffect(() => {
    if (phase !== 3) return;
    const pattern = [true, false, true, false, true, false, true, false];
    let i = 0;
    const id = setInterval(() => {
      if (i < pattern.length) {
        setGlitchWhite(pattern[i++]);
      } else {
        clearInterval(id);
        onComplete();
      }
    }, 55);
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

    interface CNode { x: number; y: number; r: number; color: string }
    const TOTAL = 60;
    const nodes: CNode[] = Array.from({ length: TOTAL }, () => ({
      x: 72 + Math.random() * (W - 144),
      y: 72 + Math.random() * (H - 144),
      r: 2.5 + Math.random() * 3.5,
      color: PHASE1_NODE_COLORS[Math.floor(Math.random() * PHASE1_NODE_COLORS.length)],
    }));

    interface CEdge { from: CNode; to: CNode; color: string }
    const edges: CEdge[] = [];
    nodes.forEach((n, i) => {
      const linkCount = 1 + Math.floor(Math.random() * 3);
      for (let c = 0; c < linkCount; c++) {
        const j = Math.floor(Math.random() * TOTAL);
        if (j !== i) edges.push({ from: n, to: nodes[j], color: n.color });
      }
    });
    edges.sort(() => Math.random() - 0.5);

    const startTime = performance.now();
    const DRAW_DURATION = 2100;

    const frame = (now: number) => {
      if (!activeRef.current) return;
      const elapsed = now - startTime;

      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, W, H);

      const ratio = Math.min(1, elapsed / DRAW_DURATION);
      const revealed = Math.floor(ratio * edges.length);

      for (let i = 0; i < revealed; i++) {
        const e = edges[i];
        ctx.beginPath();
        ctx.moveTo(e.from.x, e.from.y);
        ctx.lineTo(e.to.x, e.to.y);
        ctx.strokeStyle = safeHexToRgba(e.color, 0.28);
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }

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
        ctx.beginPath();
        ctx.arc(tx, ty, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = cur.color;
        ctx.fill();
      }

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

  const bgColor =
    phase === 3
      ? glitchWhite
        ? "#ffffff"
        : "#000000"
      : phase === 2
      ? "#0f172a"
      : "#ffffff";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden"
      style={{ backgroundColor: bgColor }}
    >
      {/* ── Phase 1 ─────────────────────────────────── */}
      {phase === 1 && (
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
      )}

      {/* ── Phase 2 ─────────────────────────── */}
      {phase === 2 && (
        <div className="relative z-10 w-full max-w-[600px] px-6">
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                "repeating-linear-gradient(0deg,transparent,transparent 2px,rgba(255,255,255,0.02) 2px,rgba(255,255,255,0.02) 4px)",
            }}
          />

          <div className="border border-slate-700/50 bg-slate-950/90 rounded-sm shadow-[0_0_80px_rgba(59,130,246,0.1)]">
            <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-800">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500/70" />
              <span className="w-2.5 h-2.5 rounded-full bg-yellow-500/70" />
              <span className="w-2.5 h-2.5 rounded-full bg-green-500/70" />
              <span className="ml-2 font-mono text-[11px] text-slate-500 tracking-widest uppercase">
                {isDataReady ? "nexusguard — data loaded" : "nexusguard — blocking boot"}
              </span>
            </div>

            <div className="px-6 py-8 font-mono text-sm sm:text-base flex items-center min-h-[96px]">
              <span className="text-blue-500 select-none mr-2.5">$&nbsp;</span>
              <span
                className={
                  terminalLine === -1
                    ? "text-green-400 font-bold tracking-wide break-words max-w-[90%]"
                    : "text-slate-200 tracking-wide break-words max-w-[90%]"
                }
              >
                {scrambledText}
              </span>
              <span
                className="inline-block w-[10px] h-[1.2em] ml-1 bg-slate-300 align-middle"
                style={{ opacity: cursorVisible ? 1 : 0 }}
              />
            </div>
          </div>

          <div className="mt-3 flex justify-between tracking-widest font-mono text-[10px] text-slate-500 px-1 uppercase">
            <span>status_code: {isDataReady ? "200 OK" : "102 PROCESSING"}</span>
            <span className={isDataReady ? "text-green-500/70" : "text-yellow-500/70"}>
              {isDataReady ? "PIPELINE SYNCHED" : "AWAITING STREAM"}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
