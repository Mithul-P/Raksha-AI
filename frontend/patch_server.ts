import fs from 'fs';

let content = fs.readFileSync('server.ts', 'utf8');

const reportApi = `
  app.post("/api/report/generate", authenticateToken, (req, res) => {
    res.json({
        report_id: "RPT-" + Math.floor(Math.random() * 10000).toString().padStart(4, '0'),
        case_id: "CASE-2026-001",
        generated_on: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
        generated_by: "Investigator Admin",
        executive_summary: "The analyzed dataset contains 18 entities, 24 relationships, 3 network communities, 4 high-connectivity entities, 2 detected anomalous patterns, and 2 cross-case connections. Graph analysis identified several strongly connected entities requiring investigator review. The AI analysis identified potential relationships and network patterns based on the available data.",
        data_sources: [
            { id: "FIR-001", type: "FIR", records: 1, status: "Processed" },
            { id: "CDR-104", type: "CDR", records: 1284, status: "Processed" },
            { id: "FIN-203", type: "Financial", records: 532, status: "Processed" }
        ],
        entity_summary: {
            people: 8,
            organizations: 4,
            phones: 2,
            vehicles: 2,
            cases: 2
        },
        entities: [
            { id: "1", name: "Person A", type: "Person", confidence: 97, cases: 3, connections: 4 },
            { id: "3", name: "Organization X", type: "Organization", confidence: 91, cases: 2, connections: 3 },
            { id: "6", name: "John Doe", type: "Person", confidence: 92, cases: 2, connections: 5 }
        ],
        network_stats: {
            total_nodes: 18,
            total_edges: 24,
            avg_degree: 2.6,
            density: 0.15,
            communities: 3
        },
        key_actors: [
            { rank: 1, entity: "Person A", type: "Person", degree: 0.82, betweenness: 0.71, pagerank: 0.064, community: 1, connections: 4, priority: 95, reason: "High connectivity and acts as an intermediary between multiple network groups." },
            { rank: 2, entity: "Organization X", type: "Organization", degree: 0.75, betweenness: 0.65, pagerank: 0.051, community: 2, connections: 3, priority: 90, reason: "Central node for financial transactions across multiple entities." }
        ],
        gcn_analysis: {
            node_classification: { entity: "Person B", predicted_class: "High-priority network node", confidence: "88%" },
            link_prediction: { source: "Person A", target: "Person D", score: "87%", reason: "Shared network neighbors and common organizational connection." }
        },
        communities: [
            { id: "1", nodes: 6, relationships: 8, key_entity: "Person A" },
            { id: "2", nodes: 5, relationships: 7, key_entity: "Organization X" }
        ],
        relationships: {
            summary: { "CALLED": 5, "ASSOCIATED_WITH": 12, "OWNS": 2, "INVOLVED_IN": 5 },
            important: [
                { source: "Person A", type: "CALLED", target: "Person B", confidence: "94%", evidence: "CDR-104" },
                { source: "Organization X", type: "ASSOCIATED_WITH", target: "Person C", confidence: "89%", evidence: "FIR-001" }
            ]
        },
        patterns: [
            { id: "P-01", type: "Unusual Communication Cluster", entities: ["Person A", "Person B", "Phone 1"], score: 87, confidence: "91%", evidence: "CDR-104", observation: "Communication activity within this group differs from the baseline established by the analyzed dataset." }
        ],
        cross_case: [
            { case1: "CASE-101", case2: "CASE-205", shared: "Vehicle TN01AB1234", relationship: "OBSERVED_IN", evidence: "Surveillance-01", confidence: "94%" }
        ],
        timeline: [
            { date: "01 AUG", event: "FIR-001 registered" },
            { date: "08 AUG", event: "Communication relationship detected between Person A and Person B" },
            { date: "15 AUG", event: "Cross-case connection detected via Vehicle TN01AB1234" }
        ],
        evidence: [
            { id: "EVD-001", finding: "Potential relationship between Person A and Person B", source: "CDR-104", confidence: "89%" },
            { id: "EVD-002", finding: "Shared vehicle appears in records associated with two cases", source: "FIR-001", confidence: "94%" }
        ],
        integrity: [
            { id: "EVD-001", hash: "a8f5f167f44f4964e6c998dee827110c", status: "VERIFIED" },
            { id: "EVD-002", hash: "b9g6g278g55g5075f7d009eff938221d", status: "VERIFIED" }
        ],
        insights: [
            { title: "Insight 1", observation: "Person A is highly connected within Community 1 and acts as a bridge between two network groups.", evidence: ["EVD-001"], confidence: "92%" }
        ],
        priorities: [
            { entity: "Person A", score: 95, reasons: ["high centrality", "multiple case connections", "strong evidence coverage"] },
            { entity: "Potential Link A-D", score: 87, reasons: ["high link prediction score", "shared network neighborhood"] }
        ],
        limitations: [
            "incomplete source data",
            "unresolved entities",
            "low-confidence relationships in Community 2"
        ],
        conclusion: "The analyzed data indicates several interconnected entities and network clusters. Graph analysis identified Person A and Organization X as highly connected nodes and identified potential links requiring further investigator review. These results represent analytical findings from the available dataset and do not independently establish criminal liability."
    });
  });
`;

content = content.replace('app.get("/api/graph", authenticateToken, (req, res) => {', reportApi + '\n  app.get("/api/graph", authenticateToken, (req, res) => {');

fs.writeFileSync('server.ts', content);
console.log('Patched server.ts');
