"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import GraphCanvas from "@/components/GraphCanvas";
import ThreatPanel, { AuditLogEntry } from "@/components/ThreatPanel";
import SplashIntro from "@/components/SplashIntro";

export default function Dashboard() {
  const [showSplash, setShowSplash] = useState(true);

  // Live graph topology state
  const [graphData, setGraphData] = useState<{ nodes: any[]; links: any[] }>({ nodes: [], links: [] });
  // Track whether the initial topology has been loaded.
  // After first load, only node metadata is updated — links are never replaced.
  const topologyLoadedRef = useRef(false);

  // Cumulative audit log — never overwritten, only prepended to
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>([]);
  const [latestSeverity, setLatestSeverity] = useState<AuditLogEntry["severity"]>("Low");

  // Selected node (for filtering the audit log)
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const handleSplashComplete = useCallback(() => {
    setShowSplash(false);
  }, []);

  const handleNodeClick = useCallback((node: any) => {
    setSelectedNodeId((prev) => (prev === node.id ? null : node.id));
  }, []);

  useEffect(() => {
    // Connect immediately on mount so the backend can work while splash plays
    const ws = new WebSocket("ws://127.0.0.1:8000/ws/fraud-stream");

    ws.onopen = () => {
      console.log("WebSocket Connected!");
    };

    ws.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);

        // ── Graph topology update ───────────────────────────────────────────────────
        if (payload.nodes && payload.links) {
          if (!topologyLoadedRef.current) {
            // FIRST LOAD: absorb everything including links
            setGraphData({ nodes: payload.nodes, links: payload.links });
            topologyLoadedRef.current = true;
          } else {
            // LIVE TICK: build a fast lookup from incoming node array,
            // then patch ONLY metadata on existing nodes — never touch links.
            const incomingMeta = new Map<string, any>();
            for (const n of payload.nodes) {
              incomingMeta.set(n.id, n.metadata);
            }
            setGraphData((prev) => ({
              links: prev.links,           // links are immutable after first load
              nodes: prev.nodes.map((n) => {
                const freshMeta = incomingMeta.get(n.id);
                if (!freshMeta) return n;  // node not in incoming payload — keep as-is
                return { ...n, metadata: freshMeta };
              }),
            }));
          }
        }

        // 2. Append to the cumulative audit log (prepend = latest at top, append = latest at bottom)
        if (payload.threat_report) {
          const report = payload.threat_report;
          const now = new Date();
          const ts = now.toLocaleTimeString("en-IN", { hour12: false });

          const entry: AuditLogEntry = {
            id: `entry-${Date.now()}`,
            timestamp: ts,
            summary: report.summary ?? "Analysis complete.",
            severity: report.severity ?? "Low",
            narrative: report.narrative ?? "",
          };

          setAuditLog((prev) => [...prev, entry]); // append so newest is at bottom
          setLatestSeverity(report.severity ?? "Low");
        }
      } catch (e) {
        console.error("Error parsing incoming telemetry payload:", e);
      }
    };

    ws.onerror = (error) => {
      console.error("WebSocket Error:", error);
    };

    ws.onclose = () => {
      console.log("WebSocket Disconnected.");
      const now = new Date();
      setAuditLog((prev) => [
        ...prev,
        {
          id: `entry-${Date.now()}`,
          timestamp: now.toLocaleTimeString("en-IN", { hour12: false }),
          summary: "CONNECTION LOST — stream disconnected.",
          severity: "Critical",
          narrative:
            "The telemetry pipeline dropped the secure connection to the backend orchestrator. Attempting to re-establish...",
        },
      ]);
      setLatestSeverity("Critical");
    };

    return () => {
      ws.close();
    };
  }, []);

  const isDataReady = graphData.nodes.length > 0 && auditLog.length > 0;

  return (
    <main className="flex h-screen w-full bg-black overflow-hidden font-sans">
      {showSplash ? (
        <SplashIntro onComplete={handleSplashComplete} isDataReady={isDataReady} />
      ) : (
        <div className="flex w-full h-full">
          <GraphCanvas
            data={graphData}
            selectedNodeId={selectedNodeId}
            onNodeClick={handleNodeClick}
          />
          <ThreatPanel
            auditLog={auditLog}
            latestSeverity={latestSeverity}
            selectedNodeId={selectedNodeId}
          />
        </div>
      )}
    </main>
  );
}
