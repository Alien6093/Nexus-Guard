"use client";

import { useEffect, useRef, useCallback } from "react";
import { AlertTriangle, ShieldAlert, Activity, FileText, Radio } from "lucide-react";

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  summary: string;
  severity: "Low" | "Medium" | "High" | "Critical";
  narrative: string;
}

interface ThreatPanelProps {
  auditLog: AuditLogEntry[];
  latestSeverity: "Low" | "Medium" | "High" | "Critical";
  selectedNodeId?: string | null;
}

const SEVERITY_STYLES: Record<string, string> = {
  Critical: "text-red-400 border-red-500/50 bg-red-500/10",
  High:     "text-orange-400 border-orange-500/50 bg-orange-500/10",
  Medium:   "text-yellow-400 border-yellow-500/50 bg-yellow-500/10",
  Low:      "text-green-400 border-green-500/50 bg-green-500/10",
};

const SEVERITY_DOT: Record<string, string> = {
  Critical: "bg-red-500 shadow-[0_0_6px_#f87171]",
  High:     "bg-orange-500 shadow-[0_0_6px_#fb923c]",
  Medium:   "bg-yellow-400 shadow-[0_0_6px_#facc15]",
  Low:      "bg-green-500 shadow-[0_0_6px_#4ade80]",
};

// Left-border + background tint applied to each log card row
const ENTRY_ACCENT: Record<string, string> = {
  Critical: "border-l-2 border-l-red-500/70 bg-red-500/[0.04] pl-3 shadow-[inset_2px_0_8px_rgba(239,68,68,0.08)]",
  High:     "border-l-2 border-l-orange-500/70 bg-orange-500/[0.04] pl-3",
  Medium:   "border-l-2 border-l-yellow-400/70 bg-yellow-400/[0.04] pl-3 shadow-[inset_2px_0_8px_rgba(250,204,21,0.08)]",
  Low:      "border-l-2 border-l-green-500/40 bg-green-500/[0.03] pl-3",
};

function SeverityIcon({ severity }: { severity: string }) {
  if (severity === "Critical") return <ShieldAlert className="w-3.5 h-3.5 flex-shrink-0" />;
  if (severity === "High")     return <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />;
  if (severity === "Medium")   return <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />;
  return <Activity className="w-3.5 h-3.5 flex-shrink-0" />;
}

// ── Error sanitizer ─────────────────────────────────────────────────────────
// Catches raw JSON blobs, 429 quota errors, and SYSTEM ERROR strings that the
// backend may forward when Gemini fails, replacing them with a clean UI message.
const QUOTA_SENTINEL = "[SYSTEM] LLM Analysis paused: Quota limit reached. Awaiting API reset...";

function sanitizeNarrative(text: string): { content: string; isError: boolean } {
  if (!text) return { content: "", isError: false };

  const isQuotaError =
    text.includes("429") ||
    text.includes("RESOURCE_EXHAUSTED") ||
    text.includes("quota") ||
    text.includes("Quota");

  const isSystemError =
    text.startsWith("SYSTEM ERROR") ||
    text.startsWith("{\"error") ||
    (text.trimStart().startsWith("{") && text.trimEnd().endsWith("}"));

  if (isQuotaError || isSystemError) {
    return { content: QUOTA_SENTINEL, isError: true };
  }

  return { content: text, isError: false };
}

// TOK_N highlighter — splits on TOK_N\d+ and renders matches in neon cyan
const TOKEN_REGEX = /(TOK_N\d+)/g;

function HighlightedText({ text, className }: { text: string; className: string }) {
  const parts = text.split(TOKEN_REGEX);
  return (
    <span className={className}>
      {parts.map((part, i) =>
        TOKEN_REGEX.test(part) ? (
          <span
            key={i}
            className="text-cyan-400 font-bold bg-cyan-400/10 px-0.5 rounded"
            style={{ textShadow: "0 0 8px rgba(34,211,238,0.6)" }}
          >
            {part}
          </span>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </span>
  );
}

export default function ThreatPanel({ auditLog, latestSeverity, selectedNodeId }: ThreatPanelProps) {
  const logEndRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to the latest entry whenever a new one arrives
  useEffect(() => {
    if (logEndRef.current) {
      logEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [auditLog.length]);

  // If a node is selected, scroll to the first entry that mentions it
  useEffect(() => {
    if (!selectedNodeId || !scrollRef.current) return;
    const match = scrollRef.current.querySelector(`[data-node-id="${selectedNodeId}"]`);
    if (match) {
      match.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [selectedNodeId]);

  const latest = auditLog[auditLog.length - 1];

  return (
    <div className="w-[400px] flex-shrink-0 h-full bg-[#080808]/90 backdrop-blur-xl border-l border-white/[0.07] flex flex-col">

      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3 px-6 py-5 border-b border-white/[0.07]">
        <div className="p-2.5 bg-indigo-500/20 rounded-xl border border-indigo-500/30 shadow-[0_0_16px_rgba(99,102,241,0.2)]">
          <Activity className="text-indigo-400 w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-base font-bold tracking-tight text-white">NexusGuard</h2>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
            </span>
            <p className="text-[11px] text-indigo-300/70 font-mono tracking-widest uppercase">Live Stream Active</p>
          </div>
        </div>
        {/* Cycle count badge */}
        <div className="text-right">
          <div className="text-[10px] font-mono text-zinc-600 uppercase tracking-wider">cycles</div>
          <div className="text-sm font-bold font-mono text-zinc-300">{auditLog.length}</div>
        </div>
      </div>

      {/* ── Latest Alert Banner ─────────────────────────────────────────── */}
      {latest && (() => {
        const { content: bannerSummary, isError: bannerIsError } = sanitizeNarrative(latest.summary);
        return (
          <div className={`mx-4 mt-4 rounded-xl border px-4 py-3 ${
            bannerIsError ? "text-red-400 border-red-500/30 bg-red-500/8" : SEVERITY_STYLES[latestSeverity]
          }`}>
            <div className="flex items-center gap-2 mb-1">
              {bannerIsError
                ? <ShieldAlert className="w-3.5 h-3.5 flex-shrink-0" />
                : <SeverityIcon severity={latestSeverity} />}
              <span className="text-[11px] font-bold uppercase tracking-widest opacity-80">
                {bannerIsError ? "QUOTA" : latestSeverity}
              </span>
            </div>
            <p className="text-xs font-mono leading-relaxed opacity-90 line-clamp-3">{bannerSummary}</p>
          </div>
        );
      })()}

      {/* ── Audit Log Header ────────────────────────────────────────────── */}
      <div className="flex items-center gap-2 px-6 pt-5 pb-2">
        <Radio className="w-3.5 h-3.5 text-zinc-500" />
        <h3 className="text-[11px] font-bold text-zinc-500 uppercase tracking-widest">
          Forensic Audit Log
        </h3>
        {selectedNodeId && (
          <span className="ml-auto px-2 py-0.5 rounded bg-indigo-500/20 border border-indigo-500/30 text-[10px] font-mono text-indigo-400">
            Filter: {selectedNodeId}
          </span>
        )}
      </div>

      {/* ── Scrollable Log Feed ─────────────────────────────────────────── */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-4 pb-4 space-y-2 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-white/10"
        style={{ scrollbarWidth: "thin" }}
      >
        {auditLog.length === 0 && (
          <div className="flex items-center justify-center h-32 text-zinc-700 font-mono text-xs">
            Awaiting telemetry...
          </div>
        )}

        {auditLog.map((entry, idx) => {
          const isRelated = selectedNodeId
            ? entry.narrative.includes(selectedNodeId) || entry.summary.includes(selectedNodeId)
            : false;
          const isLatest  = idx === auditLog.length - 1;
          const accent    = ENTRY_ACCENT[entry.severity] ?? "";
          // Text colour used for error-fallback rendering — match entry tier
          const errSummaryClass  = entry.severity === "Medium"
            ? "font-mono text-[11px] text-yellow-400/80 leading-snug mb-1.5 line-clamp-2"
            : "font-mono text-[11px] text-red-400/80 leading-snug mb-1.5 line-clamp-2";
          const errNarrClass = entry.severity === "Medium"
            ? "font-mono text-[10px] text-yellow-400/60 animate-pulse leading-relaxed"
            : "font-mono text-[10px] text-red-400/60 animate-pulse leading-relaxed";

          return (
            <div
              key={`entry-${idx}-${entry.timestamp}`}
              data-node-id={selectedNodeId ?? ""}
              className={[
                "py-3 rounded-r-lg transition-all duration-300",
                // Left-border accent driven by severity
                isLatest || entry.severity === "Critical" || entry.severity === "Medium"
                  ? accent
                  : "",
                // Bottom divider between rows
                idx < auditLog.length - 1 ? "border-b border-white/[0.06]" : "",
                // Node-filter highlight
                isRelated ? "bg-indigo-500/5" : "",
              ].join(" ")}
            >
              {/* Timestamp + severity badge row */}
              <div className="flex items-center gap-2 mb-1.5">
                <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${SEVERITY_DOT[entry.severity] ?? "bg-zinc-500"}`} />
                <span className="font-mono text-[10px] text-zinc-600">[{entry.timestamp}]</span>
                <span className={`ml-auto text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border ${SEVERITY_STYLES[entry.severity] ?? "text-zinc-400 border-zinc-500/50"}`}>
                  {entry.severity}
                </span>
              </div>

              {/* Summary — TOK_N tokens rendered in neon cyan */}
              {(() => {
                const { content: safeSum, isError: sumErr } = sanitizeNarrative(entry.summary);
                return sumErr ? (
                  <p className={errSummaryClass}>{safeSum}</p>
                ) : (
                  <HighlightedText
                    text={safeSum}
                    className={[
                      "font-mono text-[11px] leading-snug mb-1.5 block",
                      isLatest ? "text-zinc-200" : "text-zinc-400 line-clamp-2",
                    ].join(" ")}
                  />
                );
              })()}

              {/* Narrative — collapsed for older entries, full for latest */}
              {(() => {
                const { content: safeNarr, isError: narrErr } = sanitizeNarrative(entry.narrative);
                return narrErr ? (
                  <p className={errNarrClass}>{safeNarr}</p>
                ) : (
                  <HighlightedText
                    text={safeNarr}
                    className={[
                      "font-mono text-[10px] leading-relaxed block",
                      isLatest ? "text-zinc-500" : "text-zinc-600 line-clamp-2",
                    ].join(" ")}
                  />
                );
              })()}
            </div>
          );
        })}


        {/* Scroll anchor */}
        <div ref={logEndRef} />
      </div>

      {/* ── Footer Action Row ───────────────────────────────────────────── */}
      <div className="px-4 py-4 border-t border-white/[0.07] flex gap-2.5">
        <button className="flex-1 bg-red-500/10 hover:bg-red-500/20 active:bg-red-500/30 text-red-400 border border-red-500/30 rounded-lg py-2 text-xs font-bold uppercase tracking-wider transition-all shadow-[0_0_10px_rgba(239,68,68,0.08)] hover:shadow-[0_0_16px_rgba(239,68,68,0.2)]">
          Lock Accounts
        </button>
        <button className="flex-1 bg-white/[0.04] hover:bg-white/[0.08] text-zinc-400 border border-white/[0.08] rounded-lg py-2 text-xs font-bold uppercase tracking-wider transition-all">
          Export Log
        </button>
      </div>
    </div>
  );
}
