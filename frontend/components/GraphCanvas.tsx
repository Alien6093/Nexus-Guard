"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, useRef, useCallback } from "react";
import { forceCenter, forceRadial } from "d3-force";

const ForceGraph2D = dynamic(() => import("react-force-graph-2d"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full bg-[#050505] flex items-center justify-center">
      <p className="text-zinc-600 font-mono text-xs tracking-widest animate-pulse">
        INITIALIZING TOPOLOGY ENGINE...
      </p>
    </div>
  ),
});

interface NodeMetadata {
  status?: "CRITICAL" | "WARNING" | "NORMAL";
  risk_score?: number;
  is_flagged?: boolean;
  associated_name?: string;
}

interface NodeData {
  id: string;
  label?: string;
  metadata?: NodeMetadata;
  // d3 injects these at runtime — we read but never pin them
  x?: number;
  y?: number;
  vx?: number;
  vy?: number;
}

interface LinkData {
  source: string | NodeData;
  target: string | NodeData;
  metadata?: {
    amount?: number;
    timestamp?: string;
    label?: string;
  };
}

interface GraphData {
  nodes: NodeData[];
  links: LinkData[];
}

interface GraphCanvasProps {
  data: GraphData;
  selectedNodeId?: string | null;
  onNodeClick?: (node: NodeData) => void;
}

// ── Pure module-scope helpers — never recreated, no stale closure risk ────────
// Checks status first (streaming backend), then falls back to is_flagged (static backend),
// then to risk_score as a last-resort signal. Handles both backend versions.
function resolveStatus(node: NodeData): "CRITICAL" | "WARNING" | "NORMAL" {
  const meta = node.metadata;
  // Primary: explicit status band from predict_proba pipeline
  if (meta?.status === "CRITICAL") return "CRITICAL";
  if (meta?.status === "WARNING")  return "WARNING";
  // Secondary: binary is_flagged from predict() pipeline (user's current backend)
  if (meta?.is_flagged === true)   return "CRITICAL";
  // Tertiary: risk_score bucket fallback
  if ((meta?.risk_score ?? 0) >= 40) return "WARNING";
  return "NORMAL";
}

function getStatusColor(status: "CRITICAL" | "WARNING" | "NORMAL"): string {
  if (status === "CRITICAL") return "#ff4444";
  if (status === "WARNING")  return "#ffcc00";
  return "#4A90E2";
}

function getGlowColor(status: "CRITICAL" | "WARNING" | "NORMAL"): string {
  if (status === "CRITICAL") return "rgba(255,68,68,";
  if (status === "WARNING")  return "rgba(255,204,0,";
  return "rgba(74,144,226,";
}

// Safely resolve a link endpoint to its string ID.
// react-force-graph resolves source/target from strings to node objects after
// first render — we handle both forms defensively.
function getNodeId(endpoint: string | NodeData): string {
  if (typeof endpoint === "string") return endpoint;
  return endpoint.id ?? "";
}

export default function GraphCanvas({ data, selectedNodeId, onNodeClick }: GraphCanvasProps) {
  const fgRef        = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });

  // ── THE STABLE REF ────────────────────────────────────────────────────────
  // react-force-graph-2d holds a reference to this object internally.
  // We MUTATE it in-place on every tick — we never replace it.
  // Because the reference identity is constant, D3 never restarts its simulation.
  const graphDataRef = useRef<GraphData>({ nodes: [], links: [] });

  // ── NODE INDEX ─────────────────────────────────────────────────────────────
  // O(1) lookup so we can patch metadata without scanning the whole array.
  const nodeIndexRef = useRef<Map<string, NodeData>>(new Map());

  // ── RENDER TRIGGER ─────────────────────────────────────────────────────────
  // Incrementing this forces React to re-render (and re-read metadata for colors)
  // WITHOUT touching the graphDataRef identity that D3 depends on.
  const [renderTick, setRenderTick] = useState(0);

  // ── Forces applied once after initial engine settlement ───────────────────
  const forcesApplied = useRef(false);
  const handleEngineStop = useCallback(() => {
    if (!fgRef.current || forcesApplied.current) return;
    forcesApplied.current = true;

    // Soft center gravity — nudges loose nodes toward the canvas origin
    fgRef.current.d3Force("center", forceCenter(0, 0));

    // Gentle radial bounding so disconnected nodes don't wander off-screen.
    // Strength 0.04 is intentionally weak — clusters still spread naturally.
    fgRef.current.d3Force("radial", forceRadial(220, 0, 0).strength(0.04));

    // Tune built-in repulsion: spread nodes but cap range so we don't blast them apart
    fgRef.current.d3Force("charge")?.strength(-55).distanceMax(240);

    fgRef.current.zoomToFit(600, 60);
  }, []);

  // ── RESIZE OBSERVER ────────────────────────────────────────────────────────
  useEffect(() => {
    const update = () => {
      if (containerRef.current) {
        setDimensions({
          width:  containerRef.current.clientWidth,
          height: containerRef.current.clientHeight,
        });
      }
    };
    const obs = new ResizeObserver(update);
    if (containerRef.current) obs.observe(containerRef.current);
    update();
    return () => obs.disconnect();
  }, []);

  // ── ANTI-EXPLOSION UPDATE LOGIC ────────────────────────────────────────────
  // page.tsx guarantees: first tick sets full topology (nodes + links),
  // subsequent ticks carry only patched node metadata with the same link array.
  //
  // Here we mirror that contract:
  //   • First call  → absorb both nodes AND links into the stable ref
  //   • Later calls → patch node metadata in-place only; links are untouched
  //     so D3's internal edge bindings are never invalidated.
  useEffect(() => {
    if (!data.nodes.length) return;

    const index  = nodeIndexRef.current;
    const stable = graphDataRef.current;

    if (stable.nodes.length === 0) {
      // ── INITIAL LOAD: absorb full topology ──────────────────────────────
      for (const incoming of data.nodes) {
        const newNode: NodeData = { ...incoming };
        stable.nodes.push(newNode);
        index.set(incoming.id, newNode);
      }
      // Links set once and never replaced — topology is static
      stable.links = data.links.map(l => ({ ...l }));
    } else {
      // ── LIVE TICK: patch metadata only, never touch links ───────────────
      for (const incoming of data.nodes) {
        if (index.has(incoming.id)) {
          const existing = index.get(incoming.id)!;
          // Only write metadata — x/y/vx/vy/fx/fy are owned by D3, hands off
          existing.metadata = incoming.metadata;
          existing.label    = incoming.label;
        }
        // Genuinely new nodes are ignored here because the backend topology
        // is static (200 fixed nodes). If future backends add nodes, re-enable:
        // else { const n = {...incoming}; stable.nodes.push(n); index.set(incoming.id, n); }
      }
      // links intentionally NOT updated here
    }

    // Bump renderTick → React repaints the canvas with updated metadata colors
    setRenderTick(t => t + 1);
  }, [data]);

  // ── CANVAS NODE PAINTER ────────────────────────────────────────────────────
  // renderTick is intentionally in the dep array so the canvas re-evaluates
  // node colors on every WebSocket tick while still receiving the same node refs.
  const paintNode = useCallback(
    (node: NodeData, ctx: CanvasRenderingContext2D, globalScale: number) => {
      if (
        typeof node.x !== "number" ||
        typeof node.y !== "number" ||
        !isFinite(node.x) ||
        !isFinite(node.y)
      ) return;

      const status    = resolveStatus(node);
      const baseColor = getStatusColor(status);
      const glowBase  = getGlowColor(status);
      const isSelected = node.id === selectedNodeId;
      // Focus Mode: dim non-selected nodes to near-invisible when anything is selected
      const isFocusDimmed = selectedNodeId !== null && !isSelected;
      const radius    = isSelected ? 7 : 4.5;

      if (isFocusDimmed) {
        // Ghost dot — barely visible, just enough to see the network shape
        ctx.beginPath();
        ctx.arc(node.x, node.y, radius * 0.85, 0, Math.PI * 2);
        ctx.fillStyle = `${glowBase}0.08)`;
        ctx.fill();
        return; // Skip glow, label, ring for dimmed nodes
      }

      // Glow aura for WARNING / CRITICAL / selected
      if (status !== "NORMAL" || isSelected) {
        const glowRadius = radius * (isSelected ? 5.5 : 3.5);
        const gradient = ctx.createRadialGradient(
          node.x, node.y, radius * 0.3,
          node.x, node.y, glowRadius
        );
        gradient.addColorStop(0, `${glowBase}0.75)`);
        gradient.addColorStop(1, `${glowBase}0)`);
        ctx.beginPath();
        ctx.arc(node.x, node.y, glowRadius, 0, Math.PI * 2);
        ctx.fillStyle = gradient;
        ctx.fill();
      }

      // Core circle
      ctx.beginPath();
      ctx.arc(node.x, node.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = baseColor;
      ctx.fill();

      // Selection ring — bright white halo
      if (isSelected) {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth   = 1.8 / globalScale;
        ctx.stroke();
      }

      // Risk % label at high zoom (only for non-dimmed nodes)
      if (globalScale > 2) {
        const score    = node.metadata?.risk_score ?? 0;
        const fontSize = Math.max(3.5, 9 / globalScale);
        ctx.font          = `bold ${fontSize}px 'Courier New', monospace`;
        ctx.textAlign     = "center";
        ctx.textBaseline  = "top";
        ctx.fillStyle     =
          status === "CRITICAL" ? "#fca5a5" :
          status === "WARNING"  ? "#fde68a" : "#bfdbfe";
        ctx.fillText(`${score}%`, node.x, node.y + radius + 1.5 / globalScale);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedNodeId, renderTick]
  );

  const handleNodeClick = useCallback(
    (node: any) => onNodeClick?.(node as NodeData),
    [onNodeClick]
  );

  // Stats for HUD (read from incoming data — fast path, no ref scan needed)
  const criticalCount = data.nodes.filter(n => resolveStatus(n) === "CRITICAL").length;
  const warningCount  = data.nodes.filter(n => resolveStatus(n) === "WARNING").length;

  return (
    <div ref={containerRef} className="w-full h-full bg-[#050505] flex-1 relative outline-none overflow-hidden">

      {/* HUD */}
      <div className="absolute top-5 left-5 z-10 pointer-events-none select-none">
        <div className="bg-black/60 backdrop-blur-md border border-white/[0.08] rounded-xl px-4 py-2.5">
          <p className="text-white/70 font-mono text-[13px] uppercase tracking-widest font-semibold">
            NEXUSGUARD · LIVE TOPOLOGY
          </p>
          <div className="flex gap-4 mt-1.5">
            <span className="font-mono text-[10px] text-zinc-500">{data.nodes.length} entities</span>
            <span className="font-mono text-[10px] text-red-400 font-bold">● {criticalCount} CRITICAL</span>
            <span className="font-mono text-[10px] text-yellow-400 font-bold">● {warningCount} WARNING</span>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="absolute bottom-5 left-5 z-10 pointer-events-none select-none space-y-1.5 font-mono text-[10px] text-zinc-500">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#ff4444] shadow-[0_0_5px_#ff4444]" />
          CRITICAL &gt;75%
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#ffcc00] shadow-[0_0_5px_#ffcc00]" />
          WARNING 40–75%
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#4A90E2] shadow-[0_0_5px_#4A90E2]" />
          NORMAL &lt;40%
        </div>
      </div>

      <ForceGraph2D
        ref={fgRef}
        width={dimensions.width}
        height={dimensions.height}
        // ── PASS THE STABLE REF, NOT THE INCOMING PROP ─────────────────────
        // This is why the graph never explodes. D3 sees the same object every
        // render. We mutated its contents above, so it picks up new links and
        // re-evaluates colors — but the simulation's internal node momentum is
        // preserved because the node object identities are also stable.
        graphData={graphDataRef.current}
        // Physics tuning — slow decay keeps nodes bouncy not frozen
        warmupTicks={0}
        cooldownTicks={80}
        d3AlphaDecay={0.015}
        d3VelocityDecay={0.25}
        onEngineStop={handleEngineStop}
        // Rendering
        nodeCanvasObject={paintNode as any}
        nodeLabel={(node: any) => {
          const n = node as NodeData;
          return `${n.id}\nStatus: ${resolveStatus(n)} | Risk: ${n.metadata?.risk_score ?? 0}%`;
        }}
        nodeColor={(node: any) => {
          const n = node as NodeData;
          if (selectedNodeId !== null && n.id !== selectedNodeId) {
            return "rgba(74,144,226,0.06)"; // deeply dimmed in focus mode
          }
          return getStatusColor(resolveStatus(n));
        }}
        // Live money particles
        linkDirectionalParticles={2}
        linkDirectionalParticleSpeed={0.01}
        linkDirectionalParticleWidth={(link: any) => {
          if (selectedNodeId === null) {
            return (link.metadata?.amount ?? 0) > 10000 ? 3 : 1.5;
          }
          const src = getNodeId(link.source);
          const tgt = getNodeId(link.target);
          return src === selectedNodeId || tgt === selectedNodeId ? 3 : 0;
        }}
        linkDirectionalParticleColor={(link: any) => {
          if (selectedNodeId !== null) {
            const src = getNodeId(link.source);
            const tgt = getNodeId(link.target);
            if (src !== selectedNodeId && tgt !== selectedNodeId) return "transparent";
          }
          return getStatusColor(resolveStatus(link.source as NodeData));
        }}
        linkColor={(link: any) => {
          // Focus Mode: only light up edges that touch the selected node
          if (selectedNodeId !== null) {
            const src = getNodeId(link.source);
            const tgt = getNodeId(link.target);
            if (src === selectedNodeId || tgt === selectedNodeId) {
              // Connected edge — full brightness
              const status = resolveStatus(link.source as NodeData);
              if (status === "CRITICAL") return "rgba(255,68,68,0.6)";
              if (status === "WARNING")  return "rgba(255,204,0,0.5)";
              return "rgba(74,144,226,0.5)";
            }
            return "rgba(74,144,226,0.025)"; // non-connected — near invisible
          }
          // Normal mode
          const status = resolveStatus(link.source as NodeData);
          if (status === "CRITICAL") return "rgba(255,68,68,0.3)";
          if (status === "WARNING")  return "rgba(255,204,0,0.2)";
          return "rgba(74,144,226,0.12)";
        }}
        linkWidth={(link: any) => ((link.metadata?.amount ?? 0) > 10000 ? 1.5 : 0.5)}
        // Interaction
        enableNodeDrag={true}
        onNodeClick={handleNodeClick}
        backgroundColor="#050505"
      />
    </div>
  );
}
