"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, useRef, useCallback } from "react";

// Disable SSR for react-force-graph-2d to prevent window is not defined errors
const ForceGraph2D = dynamic(() => import("react-force-graph-2d"), {
  ssr: false,
});

interface NodeData {
  id: string;
  label: string;
  metadata: {
    risk_score: number;
    is_flagged: boolean;
    associated_name: string;
  };
  x?: number;
  y?: number;
}

interface LinkData {
  source: string | NodeData;
  target: string | NodeData;
  metadata: {
    amount: number;
    timestamp: string;
    label: string;
  };
}

interface GraphData {
  nodes: NodeData[];
  links: LinkData[];
}

interface GraphCanvasProps {
  data: GraphData;
}

export default function GraphCanvas({ data }: GraphCanvasProps) {
  const fgRef = useRef<any>();
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Update dimensions on mount and resize
    const updateDimensions = () => {
      if (containerRef.current) {
        setDimensions({
          width: containerRef.current.clientWidth,
          height: containerRef.current.clientHeight,
        });
      }
    };

    window.addEventListener("resize", updateDimensions);
    updateDimensions();

    return () => window.removeEventListener("resize", updateDimensions);
  }, []);

  const getNodeColor = useCallback((node: NodeData) => {
    switch (node.label) {
      case "account":
        return "#60a5fa"; // blue-400
      case "device":
        return "#a78bfa"; // violet-400
      case "ip":
        return "#94a3b8"; // slate-400
      case "bank":
        return "#34d399"; // emerald-400
      default:
        return "#9ca3af";
    }
  }, []);

  const paintNode = useCallback(
    (node: NodeData, ctx: CanvasRenderingContext2D, globalScale: number) => {
      // Guard: physics engine hasn't placed the node yet — skip drawing
      if (typeof node.x !== "number" || typeof node.y !== "number" || !isFinite(node.x) || !isFinite(node.y)) return;

      const radius = node.label === "bank" ? 8 : 5;
      const baseColor = getNodeColor(node);
      const isFlagged = node.metadata.is_flagged;

      if (isFlagged) {
        // Draw red glowing aura
        const glowRadius = radius * 3;
        const gradient = ctx.createRadialGradient(
          node.x!,
          node.y!,
          radius,
          node.x!,
          node.y!,
          glowRadius
        );
        gradient.addColorStop(0, "rgba(239, 68, 68, 0.8)"); // Inner red
        gradient.addColorStop(1, "rgba(239, 68, 68, 0)"); // Outer fade
        ctx.beginPath();
        ctx.arc(node.x!, node.y!, glowRadius, 0, 2 * Math.PI, false);
        ctx.fillStyle = gradient;
        ctx.fill();
      }

      // Draw standard node
      ctx.beginPath();
      ctx.arc(node.x!, node.y!, radius, 0, 2 * Math.PI, false);
      ctx.fillStyle = isFlagged ? "#ef4444" : baseColor; // Solid bright red if flagged
      ctx.fill();

      // Ensure node visually pops from background
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Node text label on high zoom
      if (globalScale > 2) {
        const label = node.metadata.associated_name;
        const fontSize = 12 / globalScale;
        ctx.font = `${fontSize}px Inter, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = isFlagged ? "#fca5a5" : "#e2e8f0"; // Bright text
        ctx.fillText(label, node.x!, node.y! + radius + 4);
      }
    },
    [getNodeColor]
  );

  return (
    <div ref={containerRef} className="w-full h-full bg-[#050505] flex-1 relative outline-none">
      <div className="absolute top-6 left-6 z-10 pointer-events-none">
        <h1 className="text-2xl font-semibold text-white/80 tracking-widest font-mono uppercase bg-black/50 px-4 py-2 rounded border border-white/10 backdrop-blur-sm">
          Network Topology
        </h1>
        <p className="text-xs text-zinc-500 font-mono mt-2 ml-1">
          Tracking {data.nodes.length} Intersecting Entities
        </p>
      </div>

      <ForceGraph2D
        ref={fgRef}
        width={dimensions.width}
        height={dimensions.height}
        graphData={data}
        nodeLabel={(node: any) =>
          `${node.metadata.associated_name} (${node.label})\nRisk: ${node.metadata.risk_score}`
        }
        nodeCanvasObject={paintNode as any}
        linkColor={(link: any) =>
          link.metadata.amount > 0 ? "rgba(96, 165, 250, 0.4)" : "rgba(167, 139, 250, 0.2)"
        }
        linkWidth={(link: any) => (link.metadata.amount > 10000 ? 2.5 : 1)}
        linkDirectionalParticles={(link: any) => (link.metadata.amount > 0 ? 3 : 0)}
        linkDirectionalParticleSpeed={0.005}
        linkDirectionalParticleWidth={2}
        linkDirectionalParticleColor={() => "#60a5fa"}
        d3AlphaDecay={0.05}
        d3VelocityDecay={0.4}
        cooldownTicks={100}
        onEngineStop={() => fgRef.current?.zoomToFit(400, 50)}
      />
    </div>
  );
}
