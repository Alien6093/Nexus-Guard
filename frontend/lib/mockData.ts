export const mockGraphData = {
  nodes: [
    { id: "A001", label: "account", metadata: { risk_score: 15, is_flagged: false, associated_name: "Alice Cooper" } },
    { id: "A002", label: "account", metadata: { risk_score: 95, is_flagged: true, associated_name: "Bob Fraudster" } },
    { id: "A003", label: "account", metadata: { risk_score: 85, is_flagged: true, associated_name: "Charlie Shell" } },
    { id: "A004", label: "account", metadata: { risk_score: 10, is_flagged: false, associated_name: "David Smith" } },
    { id: "D001", label: "device", metadata: { risk_score: 100, is_flagged: true, associated_name: "Unknown Device X" } },
    { id: "D002", label: "device", metadata: { risk_score: 5, is_flagged: false, associated_name: "Alice's iPhone" } },
    { id: "IP01", label: "ip", metadata: { risk_score: 98, is_flagged: true, associated_name: "VPN Node 44" } },
    { id: "B001", label: "bank", metadata: { risk_score: 0, is_flagged: false, associated_name: "Global Central Bank" } },
    { id: "A005", label: "account", metadata: { risk_score: 40, is_flagged: false, associated_name: "Eve Dropper" } },
    { id: "A006", label: "account", metadata: { risk_score: 90, is_flagged: true, associated_name: "Frank Under" } },
    { id: "D003", label: "device", metadata: { risk_score: 60, is_flagged: false, associated_name: "Frank's PC" } },
    { id: "A007", label: "account", metadata: { risk_score: 20, is_flagged: false, associated_name: "Grace Hopper" } },
  ],
  links: [
    { source: "A002", target: "A003", metadata: { amount: 50000, timestamp: "2026-04-03T10:00:00Z", label: "transfers_to" } },
    { source: "A003", target: "A006", metadata: { amount: 49500, timestamp: "2026-04-03T10:05:00Z", label: "transfers_to" } },
    { source: "D001", target: "A002", metadata: { amount: 0, timestamp: "2026-04-03T09:59:00Z", label: "logged_in_from" } },
    { source: "D001", target: "A003", metadata: { amount: 0, timestamp: "2026-04-03T10:01:00Z", label: "logged_in_from" } },
    { source: "IP01", target: "D001", metadata: { amount: 0, timestamp: "2026-04-03T09:58:00Z", label: "owned_by" } },
    { source: "B001", target: "A001", metadata: { amount: 1500, timestamp: "2026-04-01T12:00:00Z", label: "transfers_to" } },
    { source: "B001", target: "A004", metadata: { amount: 3000, timestamp: "2026-04-02T14:30:00Z", label: "transfers_to" } },
    { source: "B001", target: "A007", metadata: { amount: 1200, timestamp: "2026-04-02T15:00:00Z", label: "transfers_to" } },
    { source: "D002", target: "A001", metadata: { amount: 0, timestamp: "2026-04-01T08:00:00Z", label: "logged_in_from" } },
    { source: "D003", target: "A006", metadata: { amount: 0, timestamp: "2026-04-03T09:00:00Z", label: "logged_in_from" } },
    { source: "A005", target: "A006", metadata: { amount: 200, timestamp: "2026-04-03T11:00:00Z", label: "transfers_to" } },
    { source: "A001", target: "A005", metadata: { amount: 50, timestamp: "2026-04-03T11:30:00Z", label: "transfers_to" } }
  ],
  threat_report: {
    summary: "High-velocity coordinated transfer anomaly detected.",
    severity: "Critical",
    narrative: "A potential multi-hop fraud ring was detected starting at 09:59Z on 2026-04-03. Two distinct accounts (Bob Fraudster and Charlie Shell) were accessed from the exact same unrecognized device (Unknown Device X), which was routed through an unverified VPN node (IP01). Following the rapid sequential logins, an immediate transfer of $50,000 occurred from Bob to Charlie, which was then layered 5 minutes later with a $49,500 transfer from Charlie to Frank Under. This sequential laundering pattern strongly indicates account takeover and subsequent asset layering activity. Immediate account freezes recommended."
  }
};
