import os
import asyncio
import json
import uuid
from datetime import datetime
from dotenv import load_dotenv

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

# Our newly created modules
from privacy_engine import vaultless_tokenize, apply_differential_privacy
from graph_logic import NexusGraphClient

# Import the Google GenAI SDK
from google import genai

load_dotenv()

app = FastAPI(title="NexusGuard Graph API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Instantiate Database Client
graph_client = NexusGraphClient()

# Initialize Gemini Client if key exists
GEMINI_KEY = os.getenv("GEMINI_API_KEY")
gemini_client = None
if GEMINI_KEY:
    gemini_client = genai.Client(api_key=GEMINI_KEY)

# Single managed connection for a targeted architecture
active_connections: list[WebSocket] = []

@app.on_event("startup")
async def startup_event():
    print("NEXUSGUARD BACKEND: Pipeline initialized.")

def generate_threat_report(graph_data: dict) -> dict:
    """
    RAG-style inference using Gemini 2.5 to explain the deterministic topology.
    """
    if not gemini_client:
        return {
            "summary": "LLM OFFLINE: Suspicious layered transactions detected.",
            "severity": "High",
            "narrative": "Missing GEMINI_API_KEY. Default response: Graph pattern matches known layering topologies across multiple node hops originating from a common device."
        }
    
    prompt = f"""
    You are the NexusGuard Security Analysis LLM. 
    You have been provided with deterministic graph database edges outlining a specific transaction flow.
    Analyze the following JSON payload representing accounts, IPs, devices, and transaction chains.
    
    Data constraint: Strictly stick to the facts provided. Account numbers and IPs have been Vaultless Tokenized (starting with TOK_) and amounts have Edge Discretization applied for privacy.
    
    GRAPH PAYLOAD:
    {json.dumps(graph_data, indent=2)}
    
    Respond STRICTLY with a valid JSON document (do not wrap in markdown loops) containing three keys:
    1. "summary": A dense, 1-sentence technical alert regarding the anomaly.
    2. "severity": One of ["Low", "Medium", "High", "Critical"].
    3. "narrative": A clear, forensic English explanation of the network path and why it is suspicious (e.g. Device overlaps, rapid layering of funds). Max 3 sentences.
    """
    
    print("AI: Requesting Gemini GraphRAG analysis...")
    try:
        response = gemini_client.models.generate_content(
            model='gemini-2.5-flash',
            contents=prompt,
        )
        # Strip potential markdown formatting if returned
        clean_text = response.text.replace("```json", "").replace("```", "").strip()
        parsed = json.loads(clean_text)
        
        # Validate schema shape manually
        return {
            "summary": parsed.get("summary", "Fraud anomaly detected via topological analysis."),
            "severity": parsed.get("severity", "High"),
            "narrative": parsed.get("narrative", response.text)
        }
            
    except Exception as e:
        print(f"AI: Gemini API failure: {e}")
        return {
            "summary": "SYSTEM ERROR: Automatic analysis failed.",
            "severity": "Critical",
            "narrative": f"The LLM forensic generator encountered an error: {str(e)}"
        }

async def trigger_pipeline_and_broadcast(websocket: WebSocket):
    """
    Simulates raw ingestion being passed through privacy -> graph -> llm -> transmission.
    """
    # 1. Simulate Raw Ingestion (Here we just imagine we intercepted plain records)
    print("PIPELINE: Initiating Batch Ingestion.")
    
    # 2. Privacy Layer (We demonstrate transforming a single raw transaction before querying graph)
    # The actual mocked Graph DB payload already has this applied, this is just for architecture demonstration:
    raw_origin = "Alice Smith"
    raw_amount = 51230.50
    tok = vaultless_tokenize(raw_origin)
    dp_amt = apply_differential_privacy(raw_amount)
    print(f"PIPELINE: Privacy Masking -> Raw:{raw_amount} | Masked:{dp_amt}")
    
    # 3. TigerGraph Data Fetch
    print("PIPELINE: Scanning TigerGraph for loops...")
    graph_topology = graph_client.detect_fraud_loops()
    
    # 4. LLM Generation
    print("PIPELINE: Routing topology to LLM Brain...")
    threat_report = generate_threat_report(graph_topology)
    
    # 5. Assemble Schema Contract
    final_payload = {
        "nodes": graph_topology.get("nodes", []),
        "links": graph_topology.get("links", []),
        "threat_report": threat_report
    }
    
    print("PIPELINE: Broadcast Ready. Emitting to Dashboard.")
    try:
        await websocket.send_json(final_payload)
    except Exception as e:
        print(f"PIPELINE: Client disconnected before delivery: {e}")

@app.websocket("/ws/fraud-stream")
async def fraud_stream(websocket: WebSocket):
    await websocket.accept()
    active_connections.append(websocket)
    try:
        # Pushing a single orchestrated payload on connect to demonstrate the flow.
        # Inside a real system, there could be a while loop pushing Kafka streams.
        await trigger_pipeline_and_broadcast(websocket)
        
        # Keep connection alive
        while True:
            await websocket.receive_text()
            
    except WebSocketDisconnect:
        print("WS: Client Disconnected")
        active_connections.remove(websocket)
