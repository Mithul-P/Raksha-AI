import fs from 'fs';

let content = fs.readFileSync('server.ts', 'utf8');

const newPatternsApi = `app.get("/api/patterns/detailed", authenticateToken, (req, res) => {
    res.json([
      { 
        id: "PATTERN-001", 
        type: "Unusual Communication Cluster", 
        severity: "high", 
        entities: ["Person A", "John Doe", "Jane Smith", "9876543210"],
        entityIds: ["1", "6", "7", "10"],
        connections: 21,
        related_cases: ["CASE-101"],
        detection_date: "30 Aug 2026",
        status: "Requires Review",
        observation: "Communication frequency increased by 400% significantly during the selected 48-hour period.",
        detection_explanation: "The pattern was detected because multiple entities formed a densely connected communication cluster within the analyzed time period. Number of entities: 4, Relationship frequency: High, Temporal concentration: 48 hours, Anomaly score: 91/100.",
        evidence: [
          { id: "CDR-104", type: "Call Detail Record", date: "03 Aug", entity: "John Doe", relationship: "CALLED", integrity: "VERIFIED" },
          { id: "SUR-009", type: "Surveillance Log", date: "05 Aug", entity: "Person A", relationship: "ASSOCIATED_WITH", integrity: "VERIFIED" }
        ],
        confidence: 91,
        score_breakdown: {
          centrality: 82,
          density: 76,
          anomaly: 91,
          frequency: 88,
          evidence: 84,
          overall: 85
        },
        timeline: [
          { date: "01 AUG", event: "Entity A identified" },
          { date: "03 AUG", event: "Entity A ↔ Entity B communication" },
          { date: "05 AUG", event: "Entity B ↔ Entity C communication" }
        ],
        gcn_context: {
          classification: "High-priority network node",
          confidence: "88%",
          potential_link: "Person A ↔ Person D",
          score: "87%"
        },
        community: {
          id: "COMMUNITY-02",
          size: 14,
          pattern_entities: 4,
          other_entities: 10
        },
        ai_analysis: {
          detected: "A highly centralized communication cluster emerging immediately before major case events.",
          interesting: "The density of connections (Graph Density: 0.85) between previously unassociated nodes indicates deliberate coordination.",
          position: "Central bridging cluster connecting two peripheral communities.",
          evidence: "CDR-104, SUR-009",
          investigation: "Are there additional undiscovered phones used by these individuals? Did a specific event trigger this communication burst?"
        },
        key_connections: [
          { source: "John Doe", relationship: "CALLED", target: "Jane Smith", distance: "1 Hop", evidence: "CDR-104", confidence: "95%" }
        ],
        bridge_analysis: {
          role: "John Doe connects multiple network communities.",
          betweenness: 0.85,
          degree: 0.91,
          pagerank: 0.78,
          community_count: 2
        }
      },
      { 
        id: "PATTERN-002", 
        type: "Cross-Case Entity Connection", 
        severity: "high", 
        entities: ["CASE-101", "TN01AB1234", "CASE-205"],
        entityIds: ["13", "4", "17"],
        connections: 12,
        related_cases: ["CASE-101", "CASE-205"],
        detection_date: "29 Aug 2026",
        status: "Requires Review",
        observation: "The same vehicle appears in two independent case datasets.",
        detection_explanation: "Detected via cross-reference queries identifying shared unique identifiers (License Plate) across multiple active case repositories.",
        evidence: [
          { id: "FIR-101", type: "First Information Report", date: "15 Jul", entity: "TN01AB1234", relationship: "ASSOCIATED_WITH", integrity: "VERIFIED" },
          { id: "SUR-204", type: "Surveillance Log", date: "22 Aug", entity: "TN01AB1234", relationship: "ASSOCIATED_WITH", integrity: "VERIFIED" }
        ],
        confidence: 96,
        score_breakdown: {
          centrality: 60,
          density: 40,
          anomaly: 85,
          frequency: 50,
          evidence: 99,
          overall: 80
        },
        timeline: [
          { date: "15 JUL", event: "Vehicle involved in CASE-101" },
          { date: "22 AUG", event: "Vehicle spotted at CASE-205 location" }
        ],
        gcn_context: {
          classification: "Logistics Hub",
          confidence: "92%",
          potential_link: "TN01AB1234 ↔ Person B",
          score: "89%"
        },
        community: {
          id: "COMMUNITY-01",
          size: 8,
          pattern_entities: 3,
          other_entities: 5
        },
        ai_analysis: {
          detected: "A shared vehicle across two previously unconnected cases.",
          interesting: "Bridges two independent investigations, suggesting a shared logistics network.",
          position: "Bridge entity.",
          evidence: "FIR-101, SUR-204",
          investigation: "Who is the registered owner of TN01AB1234? Are there other shared assets?"
        },
        key_connections: [
          { source: "CASE-101", relationship: "INVOLVES", target: "TN01AB1234", distance: "1 Hop", evidence: "FIR-101", confidence: "99%" }
        ],
        bridge_analysis: {
          role: "TN01AB1234 connects Case 101 and Case 205.",
          betweenness: 0.95,
          degree: 0.50,
          pagerank: 0.60,
          community_count: 2
        }
      }
    ]);
  });`;

content = content.replace(/app\.get\("\/api\/patterns\/detailed", authenticateToken, \(req, res\) => \{[\s\S]*?\}\);/, newPatternsApi);

fs.writeFileSync('server.ts', content, 'utf8');
