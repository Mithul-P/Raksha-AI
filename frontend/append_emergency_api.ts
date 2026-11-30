import fs from 'fs';

let content = fs.readFileSync('server.ts', 'utf8');

const emergencyApi = `
  app.get("/api/emergency/cases", authenticateToken, (req, res) => {
    res.json([
      {
        id: "EMG-2026-089",
        case_id: "MP-2026-0182",
        type: "Missing Child",
        victim: { name: "Aarav Sharma", age: 8, gender: "M" },
        status: "CRITICAL",
        score: 91,
        time_elapsed_hours: 19,
        time_remaining_hours: 5,
        reported_time: "2026-08-28T19:30:00Z",
        last_known_location: "Sector 14 Park, Near Blue Bell School",
        last_update: "New vehicle connection discovered.",
        reasons: [
          "Minor involved",
          "19 hours elapsed",
          "Possible abduction indicator detected",
          "Person of interest appears in a previous case",
          "Vehicle appears in two authorized records",
          "New location correlation detected"
        ],
        timeline: [
          { time: "00:00", event: "Case registered", description: "Mother reported child missing from park." },
          { time: "02:00", event: "Initial evidence processed", description: "CCTV from park gate analyzed." },
          { time: "06:00", event: "Related entity detected", description: "Phone number 9876543210 pinged near location." },
          { time: "14:00", event: "Previous case connection identified", description: "Vehicle TN01AB1234 linked to case 2025-0911." },
          { time: "18:00", event: "Risk increased", description: "Suspect identified leaving city limits." }
        ]
      },
      {
        id: "EMG-2026-090",
        case_id: "MW-2026-0211",
        type: "Missing Woman",
        victim: { name: "Priya Singh", age: 24, gender: "F" },
        status: "HIGH",
        score: 75,
        time_elapsed_hours: 12,
        time_remaining_hours: 12,
        reported_time: "2026-08-29T02:30:00Z",
        last_known_location: "Tech Park, Ring Road",
        last_update: "Phone active in new cell zone.",
        reasons: [
          "12 hours elapsed",
          "Vulnerable person",
          "Sudden loss of contact",
          "Phone traced to suspicious location"
        ],
        timeline: [
          { time: "00:00", event: "Case registered", description: "Colleague reported missing after shift." },
          { time: "04:00", event: "Initial evidence processed", description: "Last cab details extracted." },
          { time: "10:00", event: "Location connection detected", description: "Phone pinged at industrial estate." }
        ]
      }
    ]);
  });

  app.get("/api/emergency/alerts", authenticateToken, (req, res) => {
    res.json([
      {
        id: "ALT-991",
        case_id: "MP-2026-0182",
        level: "CRITICAL",
        timestamp: "2026-08-29T14:15:00Z",
        title: "Cross-Case Vehicle Connection",
        what_changed: "Vehicle TN01AB1234 spotted on CCTV near victim's last known location.",
        why_it_matters: "This vehicle is flagged in historical Case #2025-0911 (Suspected Trafficking).",
        evidence: [
          { doc_id: "DOC-04", type: "CCTV Report", description: "Sector 14 Exit Camera" },
          { doc_id: "CASE-2025-0911", type: "Historical Record", description: "FIR related to trafficking" }
        ],
        related_entities: ["Vehicle TN01AB1234", "Person of Interest (John Doe)"],
        confidence: 96,
        recommendation: "Verify the newly identified vehicle and dispatch nearest unit to last known trajectory."
      },
      {
        id: "ALT-990",
        case_id: "MW-2026-0211",
        level: "HIGH PRIORITY",
        timestamp: "2026-08-29T12:30:00Z",
        title: "Suspicious Location Ping",
        what_changed: "Victim's phone pinged at abandoned industrial estate.",
        why_it_matters: "Location contradicts intended travel route and is known for illicit activities.",
        evidence: [
          { doc_id: "CDR-882", type: "Telecom Data", description: "Cell tower ping at Industrial Area Phase 2" }
        ],
        related_entities: ["Phone 9876543222", "Industrial Area Phase 2"],
        confidence: 88,
        recommendation: "Request local patrol to scan the industrial estate immediately."
      }
    ]);
  });

  app.listen(PORT,`;

content = content.replace("  app.listen(PORT,", emergencyApi);

fs.writeFileSync('server.ts', content, 'utf8');
