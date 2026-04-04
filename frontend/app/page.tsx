"use client";

import { useState, useCallback, useEffect } from "react";
import GraphCanvas from "@/components/GraphCanvas";
import ThreatPanel from "@/components/ThreatPanel";
import SplashIntro from "@/components/SplashIntro";

export default function Dashboard() {
  const [showSplash, setShowSplash] = useState(true);
  
  // Live State Containers
  const [graphData, setGraphData] = useState({ nodes: [], links: [] });
  // The initial state doesn't need to be visible because Splash covers the screen while loading
  const [threatReport, setThreatReport] = useState<{
    summary: string;
    severity: string;
    narrative: string;
  } | null>(null);

  const handleSplashComplete = useCallback(() => {
    setShowSplash(false);
  }, []);

  useEffect(() => {
    // Establish the WebSocket connection immediately on mount so the backend can work
    // its ml-generation logic while the user watches the cinematic sequence
    const ws = new WebSocket("ws://127.0.0.1:8000/ws/fraud-stream");

    ws.onopen = () => {
        console.log("WebSocket Connected!");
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
        setThreatReport({
            severity: "Critical",
            summary: "CONNECTION LOST",
            narrative: "The telemetry pipeline dropped the secure connection to the backend orchestrator. Attempting to re-establish secure socket layer..."
        });
    };

    // Cleanup hook
    return () => {
        ws.close();
    };
  }, []);

  // Determine if backend payload has fully populated the frontend state
  const isDataReady = graphData.nodes.length > 0 && threatReport !== null;

  return (
    <main className="flex h-screen w-full bg-black overflow-hidden font-sans">
      {showSplash ? (
        <SplashIntro onComplete={handleSplashComplete} isDataReady={isDataReady} />
      ) : (
        <div className="flex w-full h-full">
          <GraphCanvas data={graphData} />
          {threatReport && <ThreatPanel report={threatReport} />}
        </div>
      )}
    </main>
  );
}
