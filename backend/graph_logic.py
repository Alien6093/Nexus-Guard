import os
import time
import random
import urllib3
import networkx as nx
import pandas as pd
import numpy as np
import joblib
from datetime import datetime, timedelta
from dotenv import load_dotenv

urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)
load_dotenv()

TG_HOST      = os.getenv("TG_HOST")
TG_USERNAME  = os.getenv("TG_USERNAME", "tigergraph")
TG_PASSWORD  = os.getenv("TG_PASSWORD")
TG_GRAPH_NAME = os.getenv("TG_GRAPH_NAME")
TG_SECRET    = os.getenv("TG_SECRET")

try:
    import pyTigerGraph as tg
    TG_AVAILABLE = True
except ImportError:
    TG_AVAILABLE = False
    print("Warning: pyTigerGraph not installed. Will use MOCK data.")


def _build_base_graph() -> nx.DiGraph:
    """
    Builds a persistent ~200-node Barabasi-Albert graph representing the stable
    banking network. This is called once on startup — never regenerated.
    """
    G = nx.DiGraph()
    base = nx.barabasi_albert_graph(n=200, m=2)
    for u, v in base.edges():
        if np.random.random() > 0.5:
            G.add_edge(u, v)
        else:
            G.add_edge(v, u)

    for n in G.nodes():
        G.nodes[n]['status']     = 'NORMAL'
        G.nodes[n]['is_fraud']   = 0
        G.nodes[n]['risk_score'] = random.randint(1, 39)  # Clean blue start
        
        # ── Realistic Entity 360 Metadata ────────────────────────────────────
        base_date = datetime.now() - timedelta(days=random.randint(0, 5 * 365))
        G.nodes[n]['account_creation'] = base_date.strftime('%Y-%m-%d')
        
        G.nodes[n]['kyc_status'] = random.choices(
            ['Verified', 'Pending', 'Failed', 'Suspicious'], 
            weights=[0.8, 0.1, 0.05, 0.05]
        )[0]
        
        mac = "%02x:%02x:%02x:%02x:%02x:%02x" % tuple(random.randint(0, 255) for _ in range(6))
        G.nodes[n]['device_mac'] = mac.upper()
        
        G.nodes[n]['total_processed_volume'] = round(random.uniform(500.0, 2500000.0), 2)

    return G


class NexusGraphClient:
    def __init__(self):
        self.conn      = None
        self.connected = False

        # ── Persistent topology — built ONCE, never replaced ────────────────
        self.graph = _build_base_graph()

        # ── Alert tracker: node_id -> epoch when status was set CRITICAL ────
        # Used by the decay pass in tick_traffic() to reset nodes after 15s.
        self.active_alerts: dict[int, float] = {}

        # ── ML model — loaded once ───────────────────────────────────────────
        model_path = os.path.join(os.path.dirname(__file__), "fraud_model.pkl")
        try:
            self.clf = joblib.load(model_path)
            print("ENGINE: ML model loaded successfully.")
        except Exception as e:
            self.clf = None
            print(f"ENGINE: Could not load fraud_model.pkl — {e}")

        if not TG_AVAILABLE or not TG_HOST:
            print("GRAPH: Operating in offline Traffic-Sim mode.")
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
            print("GRAPH: Connected. Authenticating token...")
            self.conn.getToken(os.getenv("TG_SECRET"))
            print("GRAPH: TigerGraph token acquired.")
        except Exception as e:
            print(f"GRAPH: Connection failed: {e}")
            self.connected = False

    # ──────────────────────────────────────────────────────────────────────────
    def tick_traffic(self):
        """
        Pure status pulser — NEVER adds, removes, or modifies any graph edges.
        The base topology is 100% static. Only node metadata is mutated.
        
        Blue -> Yellow (15% chance): NORMAL node elevated to WARNING
        Yellow -> Red/Blue (after 10s): 50% chance to CRITICAL, 50% to NORMAL
        Red -> Blue (after 15s): CRITICAL node resets to NORMAL
        """
        current_time = time.time()
        all_nodes    = list(self.graph.nodes())

        # ── Phase 1: Process existing alerts (WARNING / CRITICAL decay) ──────
        t_keys = list(self.active_alerts.keys())
        for node_id in t_keys:
            if node_id not in self.graph.nodes:
                del self.active_alerts[node_id]
                continue

            status = self.graph.nodes[node_id].get('status', 'NORMAL')
            triggered_at = self.active_alerts[node_id]
            elapsed = current_time - triggered_at

            if status == 'WARNING' and elapsed > 10.0:
                # 50% chance to escalate, 50% chance to decay
                if np.random.random() < 0.50:
                    self.graph.nodes[node_id]['status']     = 'CRITICAL'
                    self.graph.nodes[node_id]['is_fraud']   = 1
                    self.graph.nodes[node_id]['risk_score'] = random.randint(76, 99)
                    self.active_alerts[node_id]             = current_time  # Reset clock
                    print(f"ESCALATE: Node {node_id} WARNING → CRITICAL (risk={self.graph.nodes[node_id]['risk_score']}).")
                else:
                    self.graph.nodes[node_id]['status']     = 'NORMAL'
                    self.graph.nodes[node_id]['is_fraud']   = 0
                    self.graph.nodes[node_id]['risk_score'] = random.randint(1, 39)
                    del self.active_alerts[node_id]
                    print(f"DECAY: Node {node_id} WARNING → NORMAL.")

            elif status == 'CRITICAL' and elapsed > 15.0:
                # Reset directly to normal after 15s
                self.graph.nodes[node_id]['status']     = 'NORMAL'
                self.graph.nodes[node_id]['is_fraud']   = 0
                self.graph.nodes[node_id]['risk_score'] = random.randint(1, 39)
                del self.active_alerts[node_id]
                print(f"DECAY: Node {node_id} CRITICAL → NORMAL after 15s.")

        # ── Phase 2: INJECT status flags (15% probability, no edge changes) ──
        if np.random.random() < 0.15:
            normal_nodes = [
                n for n in all_nodes
                if self.graph.nodes[n].get('status') == 'NORMAL'
            ]
            if not normal_nodes:
                return

            # Flag 1 or 2 nodes WARNING this tick
            num_targets = np.random.randint(1, 3)
            targets = np.random.choice(
                normal_nodes,
                size=min(num_targets, len(normal_nodes)),
                replace=False
            )
            for target in targets:
                target = int(target)
                self.graph.nodes[target]['status']     = 'WARNING'
                self.graph.nodes[target]['is_fraud']   = 0
                self.graph.nodes[target]['risk_score'] = random.randint(40, 75)
                self.active_alerts[target]             = current_time
                print(f"INJECT: Node {target} → WARNING (risk={self.graph.nodes[target]['risk_score']}).")

    # ──────────────────────────────────────────────────────────────────────────
    def detect_fraud_loops(self) -> dict:
        """
        Serialises the *current persistent graph state* into the schema contract.
        Uses ML inference if model is available; falls back to the status flag set
        by tick_traffic() if not.
        """
        G = self.graph

        # ── Feature extraction ────────────────────────────────────────────────
        in_degrees  = dict(G.in_degree())
        out_degrees = dict(G.out_degree())
        try:
            pageranks = nx.pagerank(G, alpha=0.85)
        except Exception:
            pageranks = {n: 0.0 for n in G.nodes()}
        clustering = nx.clustering(G)

        records    = []
        node_order = list(G.nodes())
        for node in node_order:
            records.append({
                'node_id'   : node,
                'in_degree' : in_degrees.get(node, 0),
                'out_degree': out_degrees.get(node, 0),
                'pagerank'  : pageranks.get(node, 0.0),
                'clustering': clustering.get(node, 0.0),
            })

        df = pd.DataFrame(records)

        # ── ML inference (if model loaded) ───────────────────────────────────
        if self.clf is not None:
            features    = df[['in_degree', 'out_degree', 'pagerank', 'clustering']]
            predictions = self.clf.predict(features)
        else:
            # Fall back to the status flag set by tick_traffic()
            predictions = np.array([
                G.nodes[n].get('is_fraud', 0) for n in node_order
            ])

        flagged_count = int(sum(predictions))
        print(f"GRAPH: Serialising topology — {flagged_count} ML-flagged nodes.")

        # ── Node serialization — merge ML prediction WITH live status ─────────
        compiled_nodes = []
        node_ids = df['node_id'].astype(int).tolist()

        for i, n_id in enumerate(node_ids):
            live_status = G.nodes[n_id].get('status', 'NORMAL')

            # Read the bounded integer risk_score set by tick_traffic() —
            # never recalculate from ML floats so the UI always sees clean ints
            # in the correct legend band (NORMAL <40, WARNING 40-75, CRITICAL 76+).
            risk_score = int(G.nodes[n_id].get('risk_score', random.randint(1, 39)))

            if live_status == 'CRITICAL':
                status     = 'CRITICAL'
                is_flagged = True
            elif live_status == 'WARNING':
                status     = 'WARNING'
                is_flagged = False
            else:
                status     = 'NORMAL'
                is_flagged = False

            compiled_nodes.append({
                "id"   : f"TOK_N{n_id}",
                "label": "account",
                "metadata": {
                    "status"          : status,
                    "risk_score"      : risk_score,
                    "is_flagged"      : is_flagged,
                    "associated_name" : f"User_{n_id}",
                    "account_creation": G.nodes[n_id].get('account_creation', "2024-01-01"),
                    "kyc_status"      : G.nodes[n_id].get('kyc_status', "Verified"),
                    "device_mac"      : G.nodes[n_id].get('device_mac', "00:00:00:00:00:00"),
                    "total_processed_volume": G.nodes[n_id].get('total_processed_volume', 0.0)
                }
            })

        # ── Edge serialization ────────────────────────────────────────────────
        compiled_edges = []
        for u, v in G.edges():
            compiled_edges.append({
                "source": f"TOK_N{int(u)}",
                "target": f"TOK_N{int(v)}",
                "metadata": {
                    "amount"   : round(np.random.uniform(50.0, 5000.0), 2),
                    "timestamp": "LIVE",
                    "label"    : "transfers_to"
                }
            })

        return {
            "nodes": compiled_nodes,
            "links": compiled_edges
        }