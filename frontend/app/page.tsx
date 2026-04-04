"use client";

import { useState, useCallback, useEffect } from "react";
import GraphCanvas from "@/components/GraphCanvas";
import ThreatPanel from "@/components/ThreatPanel";
import SplashIntro from "@/components/SplashIntro";

export default function Dashboard() {
  const [showSplash, setShowSplash] = useState(true);
  
  // Live State Containers
  const [graphData, setGraphData] = useState({ nodes: [], links: [] });
  const [threatReport, setThreatReport] = useState({
    summary: "System Initializing. Awaiting live telemetry...",
    severity: "Low",
    narrative: "Connecting to the WebSocket stream at ws://127.0.0.1:8000/ws/fraud-stream to receive live graph structures."
  });

  const handleSplashComplete = useCallback(() => {
    setShowSplash(false);
  }, []);

  useEffect(() => {
    // Establish the WebSocket connection precisely as requested
    const ws = new WebSocket("ws://127.0.0.1:8000/ws/fraud-stream");

    ws.onopen = () => {
        console.log("WebSocket Connected!");
        setThreatReport({
            summary: "Secure Tunnel Established.",
            severity: "Low",
            narrative: "Connected to pipeline. Awaiting live TigerGraph sweeps and Gemini AI analysis..."
        });
    };

    ws.onmessage = (event) => {
        try {
            const payload = JSON.parse(event.data);
            
            // 1. Update Graph Canvas Layout Data
            if (payload.nodes && payload.links) {
                setGraphData({ nodes: payload.nodes, links: payload.links });
            }
            
            // 2. Update the Threat Panel Report
            if (payload.threat_report) {
                setThreatReport(payload.threat_report);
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
        setThreatReport(prev => ({
            ...prev,
            severity: "High",
            summary: "CONNECTION LOST",
            narrative: "The telemetry pipeline dropped the secure connection to the backend orchestrator."
        }));
    };

    // Cleanup hook
    return () => {
        ws.close();
    };
  }, []);

  return (
    <main className="flex h-screen w-full bg-black overflow-hidden font-sans">
      {showSplash ? (
        <SplashIntro onComplete={handleSplashComplete} />
      ) : (
        <div className="flex w-full h-full">
          <GraphCanvas data={graphData} />
          <ThreatPanel report={threatReport as any} />
        </div>
      )}
    </main>
  );
}
