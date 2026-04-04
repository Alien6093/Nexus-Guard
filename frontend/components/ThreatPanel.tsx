"use client";

import { AlertTriangle, ShieldAlert, FileText, Activity } from "lucide-react";

interface ThreatReport {
  summary: string;
  severity: "Low" | "Medium" | "High" | "Critical";
  narrative: string;
}

interface ThreatPanelProps {
  report: ThreatReport;
}

export default function ThreatPanel({ report }: ThreatPanelProps) {
  const getSeverityStyles = (severity: string) => {
    switch (severity) {
      case "Critical":
        return "bg-red-500/20 text-red-400 border-red-500/50";
      case "High":
        return "bg-orange-500/20 text-orange-400 border-orange-500/50";
      case "Medium":
        return "bg-yellow-500/20 text-yellow-400 border-yellow-500/50";
      default:
        return "bg-green-500/20 text-green-400 border-green-500/50";
    }
  };

  const getSeverityIcon = (severity: string) => {
    switch (severity) {
      case "Critical":
        return <ShieldAlert className="w-5 h-5" />;
      case "High":
        return <AlertTriangle className="w-5 h-5" />;
      default:
        return <Activity className="w-5 h-5" />;
    }
  };

  return (
    <div className="w-96 flex-shrink-0 h-full bg-[#0a0a0a]/80 backdrop-blur-xl border-l border-white/10 flex flex-col items-start justify-start p-6 overflow-y-auto custom-scrollbar">
      <div className="flex items-center gap-3 mb-8 w-full border-b border-white/10 pb-6">
        <div className="p-3 bg-indigo-500/20 rounded-xl border border-indigo-500/30 shadow-[0_0_15px_rgba(99,102,241,0.2)]">
          <Activity className="text-indigo-400 w-6 h-6" />
        </div>
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white m-0">NexusGuard</h2>
          <p className="text-xs text-indigo-300/70 font-mono tracking-widest uppercase">System Active</p>
        </div>
      </div>

      <div className="w-full space-y-6">
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider flex items-center gap-2">
              <FileText className="w-4 h-4" />
              Threat Report
            </h3>
            <span className={`px-3 py-1 text-xs font-bold uppercase tracking-wider rounded-full border ${getSeverityStyles(report.severity)} flex items-center gap-1.5`}>
              {getSeverityIcon(report.severity)}
              {report.severity}
            </span>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-xl p-4 shadow-inner">
            <p className="text-sm text-zinc-300 font-medium leading-relaxed">
              {report.summary}
            </p>
          </div>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider mb-3">
            Suspicious Narrative
          </h3>
          <div className="p-4 rounded-xl bg-zinc-900 border border-red-500/20 shadow-[inset_0_0_20px_rgba(239,68,68,0.05)]">
            <p className="text-sm text-zinc-400 leading-relaxed font-mono">
              {report.narrative}
            </p>
          </div>
        </div>
        
        {/* Simple actions area */}
        <div className="pt-4 flex gap-3 w-full">
          <button className="flex-1 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 rounded-lg py-2.5 text-sm font-semibold transition-all shadow-[0_0_10px_rgba(239,68,68,0.1)] hover:shadow-[0_0_15px_rgba(239,68,68,0.2)]">
            Lock Accounts
          </button>
          <button className="flex-1 bg-white/5 hover:bg-white/10 text-zinc-300 border border-white/10 rounded-lg py-2.5 text-sm font-semibold transition-all">
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
}
