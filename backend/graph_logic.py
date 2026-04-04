import os
import time
import urllib3
from dotenv import load_dotenv

# Suppress insecure request warnings if you are testing TigerGraph with untrusted certs locally
urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

# Load env variables
load_dotenv()

TG_HOST = os.getenv("TG_HOST")
TG_USERNAME = os.getenv("TG_USERNAME", "tigergraph")
TG_PASSWORD = os.getenv("TG_PASSWORD")
TG_GRAPH_NAME = os.getenv("TG_GRAPH_NAME")
TG_SECRET = os.getenv("TG_SECRET")

# Import pyTigerGraph within try-catch so the code doesn't hard-crash if the pip install is pending
try:
    import pyTigerGraph as tg
    TG_AVAILABLE = True
except ImportError:
    TG_AVAILABLE = False
    print("Warning: pyTigerGraph not installed. Will use MOCK data.")

class NexusGraphClient:
    def __init__(self):
        self.conn = None
        self.connected = False
        
        if not TG_AVAILABLE or not TG_HOST:
            print("GRAPH: Operating in offline mock mode.")
            return

        try:
            print(f"GRAPH: Connecting to {TG_HOST}...")
            self.conn = tg.TigerGraphConnection(
                host=TG_HOST, 
                graphname=TG_GRAPH_NAME, 
                username=TG_USERNAME, 
                password=TG_PASSWORD,
                gsqlSecret=TG_SECRET
            )
            self.connected = True
            print("GRAPH: Successfully connected to TigerGraph instance.")
            self.conn.getToken(os.getenv("TG_SECRET"))
            # Explicitly authenticate the connection by loading the token via our provided secret
            
            print("GRAPH: Successfully connected to TigerGraph instance.")
            
        except Exception as e:
            print(f"GRAPH: Connection failed: {e}")
            self.connected = False
            
    def ingest_nodes_and_edges(self, nodes, edges):
        """
        In a real deployment, we would map the privacy-transformed 
        nodes and edges to our vertex/edge schema and upsert via self.conn.upsertVertex/upsertEdge.
        """
        if not self.connected:
            return True
            
        # Example pseudo-code for TG integration
        # for n in nodes: self.conn.upsertVertex(...)
        # for e in edges: self.conn.upsertEdge(...)
        return True
        
    def detect_fraud_loops(self) -> dict:
        """
        Queries TigerGraph for loops/communities. 
        Returns parsed nodes/edges Dictionary in schema shape.
        """
        if self.connected:
            try:
                # In real scenario: Run Louvain community detection or cyclical hop query
                # result = self.conn.runInstalledQuery("detect_multi_hop_laundering")
                # return self.__parse_tg_response(result)
                pass
            except Exception as e:
                print(f"GRAPH: Query failed, dropping to mock. Error: {e}")
                
        # --- MOCK FALLBACK --- 
        # Deterministic dummy data for the LLM and Frontend to process
        print("GRAPH: Simulating detection of multi-hop risk layering loop.")
        time.sleep(0.5) # Simulate processing time
        
        return {
            "nodes": [
                {"id": "TOK_A1B2C3D4E5", "label": "account", "metadata": {"risk_score": 95, "is_flagged": True, "associated_name": "MASKED_001"}},
                {"id": "TOK_F6G7H8I9J0", "label": "account", "metadata": {"risk_score": 88, "is_flagged": True, "associated_name": "MASKED_002"}},
                {"id": "TOK_X9Y8Z7W6V5", "label": "account", "metadata": {"risk_score": 91, "is_flagged": True, "associated_name": "MASKED_003"}},
                {"id": "TOK_DEVICE_99", "label": "device", "metadata": {"risk_score": 100, "is_flagged": True, "associated_name": "Unknown_Device"}},
                {"id": "TOK_IP_ABC123", "label": "ip", "metadata": {"risk_score": 98, "is_flagged": True, "associated_name": "VPN_Node"}},
                {"id": "B001", "label": "bank", "metadata": {"risk_score": 0, "is_flagged": False, "associated_name": "Global Central Bank"}},
            ],
            "links": [
                {"source": "TOK_DEVICE_99", "target": "TOK_A1B2C3D4E5", "metadata": {"amount": 0, "timestamp": "2026-04-03T09:59:00Z", "label": "logged_in_from"}},
                {"source": "TOK_DEVICE_99", "target": "TOK_F6G7H8I9J0", "metadata": {"amount": 0, "timestamp": "2026-04-03T10:01:00Z", "label": "logged_in_from"}},
                {"source": "TOK_IP_ABC123", "target": "TOK_DEVICE_99", "metadata": {"amount": 0, "timestamp": "2026-04-03T09:58:00Z", "label": "owned_by"}},
                {"source": "B001", "target": "TOK_A1B2C3D4E5", "metadata": {"amount": 55000, "timestamp": "2026-04-03T09:30:00Z", "label": "transfers_to"}},
                {"source": "TOK_A1B2C3D4E5", "target": "TOK_F6G7H8I9J0", "metadata": {"amount": 50000, "timestamp": "2026-04-03T10:05:00Z", "label": "transfers_to"}},
                {"source": "TOK_F6G7H8I9J0", "target": "TOK_X9Y8Z7W6V5", "metadata": {"amount": 49000, "timestamp": "2026-04-03T10:15:00Z", "label": "transfers_to"}}
            ]
        }
