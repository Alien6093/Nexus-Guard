"use client";

import { useState, useCallback, useEffect, useRef, useMemo } from "react";
import GraphCanvas from "@/components/GraphCanvas";
import ThreatPanel, { AuditLogEntry } from "@/components/ThreatPanel";
import SplashIntro from "@/components/SplashIntro";
import { Shield, Radio, AlertTriangle, Activity, Cpu } from "lucide-react";

// ── Type for a fully resolved selected node (includes Entity 360 fields) ──────
interface SelectedNode {
  id: string;
  label?: string;
  metadata?: Record<string, any>;
}

export default function Dashboard() {
  const [showSplash, setShowSplash] = useState(true);

  // ── Live graph topology state ─────────────────────────────────────────────
  const [graphData, setGraphData] = useState<{ nodes: any[]; links: any[] }>({ nodes: [], links: [] });
  // After first load links are never replaced — only node metadata is patched.
  const topologyLoadedRef = useRef(false);

  // ── Cumulative audit log ──────────────────────────────────────────────────
  const [auditLog, setAuditLog]           = useState<AuditLogEntry[]>([]);
  const [latestSeverity, setLatestSeverity] = useState<AuditLogEntry["severity"]>("Low");

  // ── Selected node — drives graph highlight + Entity 360 panel ───────────
  const [selectedNode, setSelectedNode]       = useState<SelectedNode | null>(null);
  const selectedNodeId = selectedNode?.id ?? null;

  // ── Selected alert in Threat Inbox (independent of graph click) ──────────
  const [selectedAlertNodeId, setSelectedAlertNodeId] = useState<string | null>(null);

  const handleSplashComplete = useCallback(() => {
    setShowSplash(false);
  }, []);

  // Clears Focus Mode, Entity 360 panel, and Inbox highlight simultaneously
  const handleDismiss = useCallback(() => {
    setSelectedNode(null);
    setSelectedAlertNodeId(null);
  }, []);

  const handleNodeClick = useCallback((node: any) => {
    setSelectedNode((prev) => {
      const isDeselecting = prev?.id === node.id;
      if (isDeselecting) {
        // Clicking the same node again deselects — clear inbox highlight too
        setSelectedAlertNodeId(null);
        return null;
      }
      return node;
    });
  }, []);

  // ── WebSocket pipeline — UNTOUCHED logic, preserved exactly ───────────────
  useEffect(() => {
    const ws = new WebSocket("ws://127.0.0.1:8000/ws/fraud-stream");

    ws.onopen = () => console.log("WebSocket Connected!");

    ws.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);

        // Graph topology update
        if (payload.nodes && payload.links) {
          if (!topologyLoadedRef.current) {
            setGraphData({ nodes: payload.nodes, links: payload.links });
            topologyLoadedRef.current = true;
          } else {
            const incomingMeta = new Map<string, any>();
            for (const n of payload.nodes) {
              incomingMeta.set(n.id, n.metadata);
            }
            setGraphData((prev) => ({
              links: prev.links,
              nodes: prev.nodes.map((n) => {
                const freshMeta = incomingMeta.get(n.id);
                if (!freshMeta) return n;
                return { ...n, metadata: freshMeta };
              }),
            }));
            // Keep the selected node's metadata in sync with live ticks
            setSelectedNode((prev) => {
              if (!prev) return null;
              const fresh = incomingMeta.get(prev.id);
              if (!fresh) return prev;
              return { ...prev, metadata: fresh };
            });
          }
        }

        // Audit log append
        if (payload.threat_report) {
          const report = payload.threat_report;
          const ts     = new Date().toLocaleTimeString("en-IN", { hour12: false });
          const entry: AuditLogEntry = {
            id:        `entry-${Date.now()}`,
            timestamp: ts,
            summary:   report.summary  ?? "Analysis complete.",
            severity:  report.severity ?? "Low",
            narrative: report.narrative ?? "",
          };
          setAuditLog((prev) => [...prev, entry]);
          setLatestSeverity(report.severity ?? "Low");
        }
      } catch (e) {
        console.error("Error parsing incoming telemetry payload:", e);
      }
    };

    ws.onerror = (error) => console.error("WebSocket Error:", error);

    ws.onclose = () => {
      const ts = new Date().toLocaleTimeString("en-IN", { hour12: false });
      setAuditLog((prev) => [
        ...prev,
        {
          id:        `entry-${Date.now()}`,
          timestamp: ts,
          summary:   "CONNECTION LOST — stream disconnected.",
          severity:  "Critical",
          narrative: "The telemetry pipeline dropped the secure connection to the backend orchestrator. Attempting to re-establish...",
        },
      ]);
      setLatestSeverity("Critical");
    };

    return () => ws.close();
  }, []);

  const isDataReady = graphData.nodes.length > 0 && auditLog.length > 0;

  // ── Live KPI metrics derived from graphData (memoized per tick) ───────────
  const kpiStats = useMemo(() => {
    const critical = graphData.nodes.filter((n) => n.metadata?.status === "CRITICAL").length;
    const warning  = graphData.nodes.filter((n) => n.metadata?.status === "WARNING").length;
    return {
      totalNodes   : graphData.nodes.length,
      criticalCount: critical,
      warningCount : warning,
      activeAlerts : critical + warning,
      cleanCount   : graphData.nodes.length - critical - warning,
    };
  }, [graphData.nodes]);

  const { totalNodes, criticalCount, warningCount, activeAlerts, cleanCount } = kpiStats;

  return (
    <main className="h-screen w-screen overflow-hidden bg-[#050507] text-white flex flex-col font-mono">
      {showSplash ? (
        <SplashIntro onComplete={handleSplashComplete} isDataReady={isDataReady} />
      ) : (
        <>
          {/* ── TOP BAR — KPI HUD ──────────────────────────────────────────── */}
          <header className="h-14 flex-shrink-0 flex items-center px-6 border-b border-white/[0.07] bg-black/60 backdrop-blur-xl z-20">

            {/* Logo */}
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-1.5 rounded-lg bg-indigo-500/20 border border-indigo-500/30 shadow-[0_0_12px_rgba(99,102,241,0.25)]">
                <Shield className="w-4 h-4 text-indigo-400" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-sm font-black tracking-[0.2em] text-white uppercase">
                  NexusGuard
                </span>
                <span className="text-white/20 text-xs">{"///"}</span>
                <span className="text-[10px] font-bold tracking-[0.25em] text-indigo-400/80 uppercase">
                  Command Center
                </span>
              </div>
            </div>

            {/* Live indicator */}
            <div className="flex items-center gap-2 mx-6">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
              </span>
              <span className="text-[10px] font-bold tracking-widest text-green-400/70 uppercase">
                Live Stream
              </span>
            </div>

            {/* KPI HUD — 4 metric cards */}
            <div className="ml-auto flex items-center gap-2">

              {/* Active Alerts */}
              <div className={`flex flex-col items-center px-4 py-1.5 rounded-lg border transition-all duration-500 ${
                activeAlerts > 0
                  ? "bg-orange-500/10 border-orange-500/30 shadow-[0_0_12px_rgba(249,115,22,0.12)]"
                  : "bg-white/[0.03] border-white/[0.06]"
              }`}>
                <span className="text-[8px] font-black uppercase tracking-[0.2em] text-zinc-500">Active Alerts</span>
                <span className={`text-xl font-black tabular-nums leading-tight ${
                  activeAlerts > 0 ? "text-orange-300" : "text-zinc-600"
                }`}>
                  {String(activeAlerts).padStart(2, "0")}
                </span>
              </div>

              {/* Critical Threats */}
              <div className={`flex flex-col items-center px-4 py-1.5 rounded-lg border transition-all duration-500 ${
                criticalCount > 0
                  ? "bg-red-500/10 border-red-500/30 shadow-[0_0_14px_rgba(239,68,68,0.15)]"
                  : "bg-white/[0.03] border-white/[0.06]"
              }`}>
                <span className="text-[8px] font-black uppercase tracking-[0.2em] text-zinc-500">Critical</span>
                <span className={`text-xl font-black tabular-nums leading-tight ${
                  criticalCount > 0 ? "text-red-300" : "text-zinc-600"
                }`}>
                  {String(criticalCount).padStart(2, "0")}
                </span>
              </div>

              {/* Divider */}
              <div className="w-px h-8 bg-white/[0.08] mx-1" />

              {/* Escrow — static operational metric */}
              <div className="flex flex-col items-center px-4 py-1.5 rounded-lg border bg-white/[0.03] border-white/[0.06]">
                <span className="text-[8px] font-black uppercase tracking-[0.2em] text-zinc-500">Flagged Escrow</span>
                <span className="text-xl font-black tabular-nums leading-tight text-emerald-300">
                  $1.4M
                </span>
              </div>

              {/* System Load */}
              <div className="flex flex-col items-center px-4 py-1.5 rounded-lg border bg-white/[0.03] border-white/[0.06]">
                <span className="text-[8px] font-black uppercase tracking-[0.2em] text-zinc-500">System Load</span>
                <div className="flex items-center gap-1.5">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-green-500" />
                  </span>
                  <span className="text-sm font-black tracking-widest text-green-300">STABLE</span>
                </div>
              </div>
            </div>
          </header>

          {/* ── 3-COLUMN WORKSPACE ─────────────────────────────────────────── */}
          <div className="flex-1 flex flex-row overflow-hidden">

            {/* ── LEFT SIDEBAR — THREAT INBOX ──────────────────────────────── */}
            <aside className="w-72 flex-shrink-0 flex flex-col border-r border-white/[0.06] bg-neutral-950/60 backdrop-blur-sm z-10">
              <div className="flex items-center gap-2 px-4 py-3.5 border-b border-white/[0.06]">
                <Radio className="w-3.5 h-3.5 text-zinc-500" />
                <h2 className="text-[10px] font-black tracking-[0.25em] text-zinc-500 uppercase">
                  Threat Inbox
                </h2>
                {activeAlerts > 0 && (
                  <span className="ml-auto text-[9px] font-bold px-1.5 py-0.5 rounded bg-red-500/20 border border-red-500/30 text-red-400">
                    {activeAlerts} ACTIVE
                  </span>
                )}
              </div>

              {/* Alert card list */}
              <div className="flex-1 overflow-y-auto py-2" style={{ scrollbarWidth: "thin" }}>
                {activeAlerts === 0 ? (
                  <div className="flex flex-col items-center justify-center h-32 gap-2 text-zinc-700">
                    <Shield className="w-5 h-5" />
                    <span className="text-[10px] font-mono uppercase tracking-wider">No active threats</span>
                  </div>
                ) : (
                  graphData.nodes
                    .filter((n) => n.metadata?.status === "CRITICAL" || n.metadata?.status === "WARNING")
                    // Sort: CRITICAL first, then by risk_score descending
                    .sort((a, b) => {
                      if (a.metadata?.status === b.metadata?.status) {
                        return (b.metadata?.risk_score ?? 0) - (a.metadata?.risk_score ?? 0);
                      }
                      return a.metadata?.status === "CRITICAL" ? -1 : 1;
                    })
                    .map((n) => {
                      const isCritical  = n.metadata?.status === "CRITICAL";
                      const isSelected  = selectedAlertNodeId === n.id;
                      const riskScore   = n.metadata?.risk_score ?? 0;
                      const kycStatus   = n.metadata?.kyc_status ?? "—";
                      const kycBad      = kycStatus === "Suspicious" || kycStatus === "Failed";

                      return (
                        <button
                          key={n.id}
                          onClick={() => {
                            setSelectedAlertNodeId((prev) => prev === n.id ? null : n.id);
                            handleNodeClick(n); // also opens Entity 360
                          }}
                          className={[
                            "w-full text-left px-4 py-3 border-b border-white/[0.04] transition-all duration-200",
                            isSelected
                              ? isCritical
                                ? "bg-red-500/10 border-l-2 border-l-red-500/60"
                                : "bg-yellow-400/10 border-l-2 border-l-yellow-400/60"
                              : "hover:bg-white/[0.03] border-l-2 border-l-transparent",
                          ].join(" ")}
                        >
                          {/* Status dot + badge */}
                          <div className="flex items-center gap-2 mb-1.5">
                            <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                              isCritical
                                ? "bg-red-500 shadow-[0_0_6px_#f87171]"
                                : "bg-yellow-400 shadow-[0_0_6px_#facc15]"
                            }`} />
                            <span className={`text-[9px] font-black uppercase tracking-widest ${
                              isCritical ? "text-red-400" : "text-yellow-400"
                            }`}>
                              {n.metadata?.status}
                            </span>
                            {/* Risk score pill */}
                            <span className={`ml-auto text-[9px] font-black px-1.5 py-0.5 rounded border tabular-nums ${
                              isCritical
                                ? "text-red-300 border-red-500/30 bg-red-500/10"
                                : "text-yellow-300 border-yellow-400/30 bg-yellow-400/10"
                            }`}>
                              {riskScore}%
                            </span>
                          </div>

                          {/* Node ID */}
                          <div className="text-[10px] font-mono text-zinc-300 truncate mb-0.5">
                            {n.id}
                          </div>

                          {/* Sub-row: account name + KYC badge */}
                          <div className="flex items-center gap-1.5">
                            <span className="text-[9px] text-zinc-600 truncate flex-1">
                              {n.metadata?.associated_name ?? ""}
                            </span>
                            {kycBad && (
                              <span className="text-[8px] font-bold px-1 rounded border text-red-400 border-red-500/30 bg-red-500/10 flex-shrink-0">
                                KYC: {kycStatus}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })
                )}
              </div>
            </aside>

            {/* ── CENTER STAGE — NEXUS CANVAS + ENTITY 360 ─────────────────── */}
            <div className="flex-1 flex flex-col relative overflow-hidden">

              {/* Graph Canvas — expands to fill all available space */}
              <div className="flex-1 relative overflow-hidden">
                <GraphCanvas
                  data={graphData}
                  selectedNodeId={selectedNodeId}
                  onNodeClick={handleNodeClick}
                />
              </div>

              {/* ── ENTITY 360 PANEL — visible only when a node is selected ── */}
              <div
                className={`flex-shrink-0 border-t border-white/[0.07] bg-black/80 backdrop-blur-xl transition-all duration-500 ease-in-out overflow-hidden ${
                  selectedNode ? "h-44" : "h-0"
                }`}
              >
                {selectedNode && (
                  <div className="h-full flex flex-col px-5 py-3">
                    {/* Panel header */}
                    <div className="flex items-center gap-2 mb-3 flex-shrink-0">
                      <div className="p-1 rounded bg-indigo-500/20 border border-indigo-500/30">
                        <Cpu className="w-3 h-3 text-indigo-400" />
                      </div>
                      <span className="text-[10px] font-black tracking-[0.2em] text-indigo-400 uppercase">
                        Entity 360 — Forensic Profile
                      </span>
                      <span className="text-[10px] font-mono text-zinc-500 ml-2">
                        {selectedNode.id}
                      </span>
                      <button
                        onClick={() => setSelectedNode(null)}
                        className="ml-auto text-[9px] text-zinc-600 hover:text-zinc-400 uppercase tracking-widest transition-colors"
                      >
                        ✕ Dismiss
                      </button>
                    </div>

                    {/* Metadata grid */}
                    <div className="flex-1 grid grid-cols-4 gap-3 overflow-hidden">
                      {[
                        {
                          label: "KYC Status",
                          value: selectedNode.metadata?.kyc_status ?? "—",
                          accent: selectedNode.metadata?.kyc_status === "Verified"
                            ? "text-green-400"
                            : selectedNode.metadata?.kyc_status === "Suspicious"
                            ? "text-red-400"
                            : "text-yellow-400",
                        },
                        {
                          label: "Account Created",
                          value: selectedNode.metadata?.account_creation ?? "—",
                          accent: "text-zinc-200",
                        },
                        {
                          label: "Device MAC",
                          value: selectedNode.metadata?.device_mac ?? "—",
                          accent: "text-cyan-400 font-mono text-[10px]",
                        },
                        {
                          label: "Total Volume",
                          value: selectedNode.metadata?.total_processed_volume != null
                            ? `$${Number(selectedNode.metadata.total_processed_volume).toLocaleString("en-US", {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}`
                            : "—",
                          accent: "text-zinc-200",
                        },
                        {
                          label: "Risk Score",
                          value: `${selectedNode.metadata?.risk_score ?? 0}%`,
                          accent: selectedNode.metadata?.status === "CRITICAL"
                            ? "text-red-400"
                            : selectedNode.metadata?.status === "WARNING"
                            ? "text-yellow-400"
                            : "text-blue-400",
                        },
                        {
                          label: "Status",
                          value: selectedNode.metadata?.status ?? "NORMAL",
                          accent: selectedNode.metadata?.status === "CRITICAL"
                            ? "text-red-400"
                            : selectedNode.metadata?.status === "WARNING"
                            ? "text-yellow-400"
                            : "text-blue-400",
                        },
                        {
                          label: "Flagged",
                          value: selectedNode.metadata?.is_flagged ? "YES" : "NO",
                          accent: selectedNode.metadata?.is_flagged ? "text-red-400" : "text-green-400",
                        },
                        {
                          label: "Account",
                          value: selectedNode.metadata?.associated_name ?? "—",
                          accent: "text-zinc-300",
                        },
                      ].map(({ label, value, accent }) => (
                        <div
                          key={label}
                          className="bg-white/[0.03] border border-white/[0.06] rounded-lg px-3 py-2 flex flex-col justify-center gap-0.5 min-w-0"
                        >
                          <span className="text-[9px] font-bold uppercase tracking-widest text-zinc-600 truncate">
                            {label}
                          </span>
                          <span className={`text-xs font-bold truncate ${accent}`}>
                            {value}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* ── RIGHT SIDEBAR — AI SENTINEL ──────────────────────────────── */}
            <aside className="flex-shrink-0 border-l border-white/[0.06]">
              <ThreatPanel
                auditLog={auditLog}
                latestSeverity={latestSeverity}
                selectedNodeId={selectedNodeId}
                onDismiss={handleDismiss}
              />
            </aside>
          </div>
        </>
      )}
    </main>
  );
}
