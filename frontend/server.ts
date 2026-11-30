import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import cors from "cors";
import multer from "multer";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

const upload = multer({ dest: 'uploads/' });
const JWT_SECRET = process.env.JWT_SECRET || 'prototype-secret-key-12345';
const MFA_SECRET = '123456'; // Simulated MFA code for prototype

// --- MOCK DATABASE ---
const defaultPasswordHash = bcrypt.hashSync("Secure@123", 10);
const demoPasswordHash = bcrypt.hashSync("demosecure@123", 10);

const users: any[] = [
  { id: 1, investigator_id: "INV-001", full_name: "John Investigator", display_name: "John Investigator", official_email: "john@police.gov", official_phone: "+91 9876543210", rank: "Inspector", department: "Cyber Crime", unit: "Cyber Crime Investigation Unit", service_number: "CC-4921", date_of_joining: "2015-06-15", state: "Tamil Nadu", district: "Chennai", city: "Chennai", commissionerate: "Chennai City", police_station: "Cyber Crime PS", office_address: "Police Commissioner Office, Vepery, Chennai", profile_photo: null, role: "Investigator", password_hash: defaultPasswordHash, is_active: true, mfa_enabled: true, failed_login_attempts: 0, locked_until: null, created_at: "2020-01-10T10:00:00Z" },
  { id: 2, investigator_id: "ANL-001", full_name: "Alice Analyst", display_name: "Alice Analyst", official_email: "alice@police.gov", official_phone: "+91 9876543211", rank: "Sub-Inspector", department: "Intelligence", unit: "Crime Branch", service_number: "CB-3210", date_of_joining: "2018-04-20", state: "Tamil Nadu", district: "Chennai", city: "Chennai", commissionerate: "Chennai City", police_station: "CB-CID Headquarters", office_address: "CB-CID, Chennai", profile_photo: null, role: "Analyst", password_hash: defaultPasswordHash, is_active: true, mfa_enabled: true, failed_login_attempts: 0, locked_until: null, created_at: "2021-03-15T10:00:00Z" },
  { id: 3, investigator_id: "AUD-001", full_name: "Bob Auditor", display_name: "Bob Auditor", official_email: "bob@police.gov", official_phone: "+91 9876543212", rank: "Deputy Superintendent", department: "Internal Affairs", unit: "Audit Bureau", service_number: "IA-8832", date_of_joining: "2010-09-01", state: "Tamil Nadu", district: "Chennai", city: "Chennai", commissionerate: "Chennai City", police_station: "DGP Office", office_address: "DGP Office, Mylapore, Chennai", profile_photo: null, role: "Auditor", password_hash: defaultPasswordHash, is_active: true, mfa_enabled: false, failed_login_attempts: 0, locked_until: null, created_at: "2019-11-20T10:00:00Z" },
  { id: 4, investigator_id: "ADM-001", full_name: "Eve Admin", display_name: "Eve Admin", official_email: "eve@police.gov", official_phone: "+91 9876543213", rank: "Superintendent", department: "IT Security", unit: "Technical Services", service_number: "IT-9911", date_of_joining: "2012-02-10", state: "Tamil Nadu", district: "Chennai", city: "Chennai", commissionerate: "Chennai City", police_station: "DGP Office", office_address: "DGP Office, Mylapore, Chennai", profile_photo: null, role: "Administrator", password_hash: defaultPasswordHash, is_active: true, mfa_enabled: true, failed_login_attempts: 0, locked_until: null, created_at: "2020-05-05T10:00:00Z" },
  { id: 5, investigator_id: "demo@example.com", full_name: "Demo Investigator", display_name: "Demo Investigator", official_email: "demo@example.com", official_phone: "+91 0000000000", rank: "Inspector", department: "Demo Access", unit: "Demo Unit", service_number: "DEMO-001", date_of_joining: "2026-01-01", state: "Tamil Nadu", district: "Chennai", city: "Chennai", commissionerate: "Chennai City", police_station: "Demo PS", office_address: "Demo Office", profile_photo: null, role: "Investigator", password_hash: demoPasswordHash, is_active: true, mfa_enabled: false, failed_login_attempts: 0, locked_until: null, created_at: "2026-08-01T10:00:00Z" }
];

const auditLogs: any[] = [];

function logAuditEvent(event_type: string, user_id: string | null, details: string) {
  const log = {
    timestamp: new Date().toISOString(),
    event_type,
    user_id,
    details
  };
  auditLogs.push(log);
  console.log(`[AUDIT] ${event_type} | User: ${user_id} | ${details}`);
}

// --- MIDDLEWARE ---
function authenticateToken(req: any, res: any, next: any) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.status(401).json({ error: "Unauthorized" });

  jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
    if (err) return res.status(403).json({ error: "Forbidden or expired token" });
    req.user = user;
    next();
  });
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(cors());
  app.use(express.json());

  // --- AUTHENTICATION ROUTES ---

  app.post("/api/auth/signup", (req, res) => {
    const { username, password, full_name, rank, department } = req.body;
    
    if (!username || !password || !full_name) {
      return res.status(400).json({ error: "Missing required fields." });
    }
    
    if (users.find(u => u.investigator_id === username)) {
      return res.status(400).json({ error: "Investigator ID or Email already exists." });
    }
    
    const newUser = {
      id: users.length + 1,
      investigator_id: username,
      full_name: full_name,
      display_name: full_name,
      official_email: username.includes('@') ? username : `${username}@police.gov`,
      official_phone: "+91 0000000000",
      rank: rank || "Investigator",
      department: department || "Police Department",
      unit: "Unassigned",
      service_number: `REQ-${Math.floor(Math.random() * 10000)}`,
      date_of_joining: new Date().toISOString().split('T')[0],
      state: "Pending",
      district: "Pending",
      city: "Pending",
      commissionerate: "Pending",
      police_station: "Pending",
      office_address: "Pending",
      profile_photo: null,
      role: "Investigator",
      password_hash: bcrypt.hashSync(password, 10),
      is_active: true,
      mfa_enabled: false,
      failed_login_attempts: 0,
      locked_until: null,
      created_at: new Date().toISOString()
    };
    
    users.push(newUser);
    logAuditEvent("ACCOUNT_CREATED", username, "New user account registered via signup form.");
    
    res.json({ success: true });
  });

  app.post("/api/auth/login", (req, res) => {
    const { username, password } = req.body;
    
    // Simulate delay for brute-force protection
    setTimeout(() => {
      const user = users.find(u => u.investigator_id === username);

      if (!user) {
        logAuditEvent("LOGIN_FAILURE", username, "Invalid Investigator ID or password.");
        return res.status(401).json({ error: "Invalid Investigator ID or password." });
      }

      if (!user.is_active) {
        logAuditEvent("LOGIN_FAILURE", username, "Account inactive.");
        return res.status(401).json({ error: "Account is inactive." });
      }

      if (user.locked_until && user.locked_until > Date.now()) {
        logAuditEvent("LOGIN_FAILURE", username, "Account locked.");
        return res.status(401).json({ error: "Too many unsuccessful attempts. Please try again later." });
      }

      const validPassword = bcrypt.compareSync(password, user.password_hash);
      
      if (!validPassword) {
        user.failed_login_attempts += 1;
        if (user.failed_login_attempts >= 5) {
          user.locked_until = Date.now() + 15 * 60 * 1000; // 15 mins lock
          logAuditEvent("ACCOUNT_LOCKED", username, "5 failed login attempts.");
        }
        logAuditEvent("LOGIN_FAILURE", username, "Invalid password.");
        return res.status(401).json({ error: "Invalid Investigator ID or password." });
      }

      // Reset lock on success
      user.failed_login_attempts = 0;
      user.locked_until = null;

      if (user.mfa_enabled) {
        // Issue temporary token for MFA step
        const mfaToken = jwt.sign({ investigator_id: user.investigator_id, mfa_pending: true }, JWT_SECRET, { expiresIn: '5m' });
        logAuditEvent("LOGIN_PARTIAL", username, "Password verified, pending MFA.");
        return res.json({ mfa_required: true, mfa_token: mfaToken });
      }

      // Direct Login (No MFA)
      const token = jwt.sign(
        { id: user.id, investigator_id: user.investigator_id, role: user.role, name: user.full_name, department: user.department },
        JWT_SECRET,
        { expiresIn: '8h' }
      );
      
      logAuditEvent("LOGIN_SUCCESS", username, "Successful login (No MFA).");
      res.json({ token, user: { id: user.id, investigator_id: user.investigator_id, role: user.role, name: user.full_name, department: user.department } });
    }, 500); // 500ms delay to thwart rapid brute-force
  });

  app.post("/api/auth/mfa/verify", (req, res) => {
    const { mfa_token, code } = req.body;
    
    if (!mfa_token || !code) return res.status(400).json({ error: "Missing token or code" });

    try {
      const decoded: any = jwt.verify(mfa_token, JWT_SECRET);
      if (!decoded.mfa_pending) return res.status(400).json({ error: "Invalid MFA session" });

      const user = users.find(u => u.investigator_id === decoded.investigator_id);
      if (!user) return res.status(400).json({ error: "User not found" });

      if (code !== MFA_SECRET) {
        logAuditEvent("MFA_FAILURE", user.investigator_id, "Invalid MFA code.");
        return res.status(401).json({ error: "Invalid verification code." });
      }

      const token = jwt.sign(
        { id: user.id, investigator_id: user.investigator_id, role: user.role, name: user.full_name, department: user.department },
        JWT_SECRET,
        { expiresIn: '8h' }
      );
      
      logAuditEvent("MFA_SUCCESS", user.investigator_id, "MFA verified successfully.");
      logAuditEvent("LOGIN_SUCCESS", user.investigator_id, "Successful login via MFA.");
      
      res.json({ token, user: { id: user.id, investigator_id: user.investigator_id, role: user.role, name: user.full_name, department: user.department } });
    } catch (e) {
      return res.status(401).json({ error: "MFA session expired or invalid." });
    }
  });

  app.post("/api/auth/logout", authenticateToken, (req: any, res) => {
    logAuditEvent("LOGOUT", req.user.investigator_id, "User logged out.");
    res.json({ success: true });
  });

  app.get("/api/auth/me", authenticateToken, (req: any, res) => {
    res.json({ user: req.user });
  });

  app.get("/api/audit/logs", authenticateToken, (req: any, res) => {
    if (req.user.role !== 'Auditor' && req.user.role !== 'Administrator') {
      return res.status(403).json({ error: "Unauthorized access to audit logs." });
    }
    res.json(auditLogs);
  });

  // --- PROTECTED API ROUTES ---
  
  app.get("/api/profile", authenticateToken, (req: any, res) => {
    const user = users.find(u => u.investigator_id === req.user.investigator_id);
    if (!user) return res.status(404).json({ error: "User not found" });
    const { password_hash, ...profileData } = user;
    res.json(profileData);
  });

  app.patch("/api/profile", authenticateToken, (req: any, res) => {
    const userIndex = users.findIndex(u => u.investigator_id === req.user.investigator_id);
    if (userIndex === -1) return res.status(404).json({ error: "User not found" });
    
    const allowedFields = ["full_name", "display_name", "official_email", "official_phone", "unit", "office_address", "rank", "department", "state", "district", "city", "police_station"];
    const changedFields: string[] = [];
    
    for (const field of allowedFields) {
      if (req.body[field] !== undefined && users[userIndex][field] !== req.body[field]) {
        users[userIndex][field] = req.body[field];
        changedFields.push(field);
      }
    }
    
    if (changedFields.length > 0) {
      logAuditEvent("PROFILE_UPDATED", req.user.investigator_id, `Profile updated. Changed fields: ${changedFields.join(', ')}`);
    }
    
    const { password_hash, ...profileData } = users[userIndex];
    res.json(profileData);
  });

  app.get("/api/profile/activity", authenticateToken, (req: any, res) => {
    const userLogs = auditLogs.filter(log => log.user_id === req.user.investigator_id);
    res.json(userLogs.reverse().slice(0, 50)); // Last 50 activities
  });

  app.post("/api/profile/change-password", authenticateToken, (req: any, res) => {
    const { currentPassword, newPassword } = req.body;
    const user = users.find(u => u.investigator_id === req.user.investigator_id);
    
    if (!user) return res.status(404).json({ error: "User not found" });
    
    if (!bcrypt.compareSync(currentPassword, user.password_hash)) {
      return res.status(400).json({ error: "Invalid current password" });
    }
    
    user.password_hash = bcrypt.hashSync(newPassword, 10);
    logAuditEvent("PASSWORD_CHANGED", req.user.investigator_id, "Password changed successfully.");
    res.json({ success: true });
  });

  app.post("/api/profile/photo", authenticateToken, upload.single("photo"), (req: any, res) => {
    const user = users.find(u => u.investigator_id === req.user.investigator_id);
    if (!user) return res.status(404).json({ error: "User not found" });
    
    if (!req.file) return res.status(400).json({ error: "No file uploaded" });

    // In a real application, you would move this file to a public/uploads directory or cloud storage.
    // For this prototype, we'll just simulate a successful upload by setting a placeholder or reading the file stream.
    // Assuming we want to simulate the URL:
    user.profile_photo = "https://i.pravatar.cc/150?u=" + user.investigator_id;
    
    logAuditEvent("PROFILE_PHOTO_UPDATED", req.user.investigator_id, "Profile photo updated.");
    const { password_hash, ...profileData } = user;
    res.json(profileData);
  });

  app.post("/api/profile/mfa", authenticateToken, (req: any, res) => {
    const { action, password } = req.body;
    const user = users.find(u => u.investigator_id === req.user.investigator_id);
    
    if (!user) return res.status(404).json({ error: "User not found" });
    
    if (!bcrypt.compareSync(password, user.password_hash)) {
      return res.status(400).json({ error: "Invalid password" });
    }

    if (action === "enable") {
      user.mfa_enabled = true;
      logAuditEvent("MFA_ENABLED", req.user.investigator_id, "MFA was enabled.");
    } else if (action === "disable") {
      user.mfa_enabled = false;
      logAuditEvent("MFA_DISABLED", req.user.investigator_id, "MFA was disabled.");
    }
    
    const { password_hash, ...profileData } = user;
    res.json({ success: true, profile: profileData });
  });

  // Dashboard stats
  app.get("/api/dashboard/stats", authenticateToken, (req, res) => {
    res.json({
      cases: 128,
      entities: 2453,
      links: 8742,
      keyActors: 37,
      suspiciousPatterns: 24,
      evidence: 1205
    });
  });

  // Upload dataset
  app.post("/api/datasets/upload", authenticateToken, upload.single("file"), (req, res) => {
    setTimeout(() => {
      res.json({
        success: true,
        message: "File processed successfully",
        extractedEntities: 12,
        extractedRelationships: 5,
        fileName: req.file?.originalname
      });
    }, 1500);
  });

  // Mock Graph Data
  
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

  app.get("/api/graph", authenticateToken, (req, res) => {
    res.json({
      nodes: [
        { data: { id: '1', label: 'Person A', type: 'Person', priority: 95, confidence: 97, status: 'Active' } },
        { data: { id: '2', label: 'Person B', type: 'Person', priority: 70, confidence: 94, status: 'Active' } },
        { data: { id: '3', label: 'Organization X', type: 'Organization', priority: 90, confidence: 91, status: 'Active' } },
        { data: { id: '4', label: 'TN01AB1234', type: 'Vehicle', priority: 40, confidence: 99, status: 'Active' } },
        { data: { id: '5', label: 'Shadow Corp', type: 'Organization', priority: 85, confidence: 81, status: 'Investigation' } },
        { data: { id: '6', label: 'John Doe', type: 'Person', priority: 65, confidence: 92, status: 'Active' } },
        { data: { id: '7', label: 'Jane Smith', type: 'Person', priority: 88, confidence: 86, status: 'Active' } },
        { data: { id: '8', label: 'Chennai Central', type: 'Location', priority: 60, confidence: 96, status: 'Active' } },
        { data: { id: '9', label: 'Person C', type: 'Person', priority: 92, confidence: 88, status: 'Active' } },
        { data: { id: '10', label: '9876543210', type: 'Phone', priority: 20, confidence: 98, status: 'Active' } },
        { data: { id: '11', label: '9876543211', type: 'Phone', priority: 25, confidence: 95, status: 'Active' } },
        { data: { id: '12', label: 'TN02XY9876', type: 'Vehicle', priority: 45, confidence: 85, status: 'Inactive' } },
        { data: { id: '13', label: 'CASE-101', type: 'Case', priority: 98, confidence: 100, status: 'Open' } },
        { data: { id: '14', label: 'Account A', type: 'Account', priority: 50, confidence: 90, status: 'Active' } },
        { data: { id: '15', label: 'Person D', type: 'Person', priority: 89, confidence: 85, status: 'Active' } },
        { data: { id: '16', label: 'Organization Y', type: 'Organization', priority: 91, confidence: 92, status: 'Active' } },
        { data: { id: '17', label: 'CASE-205', type: 'Case', priority: 99, confidence: 100, status: 'Closed' } }
      ],
      edges: [
        { data: { id: 'e1', source: '1', target: '5' } },
        { data: { id: 'e2', source: '1', target: '6' } },
        { data: { id: 'e3', source: '1', target: '13' } },
        { data: { id: 'e4', source: '1', target: '16' } },
        { data: { id: 'e5', source: '5', target: '4' } },
        { data: { id: 'e6', source: '4', target: '2' } },
        { data: { id: 'e7', source: '6', target: '7' } },
        { data: { id: 'e8', source: '6', target: '11' } },
        { data: { id: 'e9', source: '6', target: '10' } },
        { data: { id: 'e10', source: '13', target: '14' } },
        { data: { id: 'e11', source: '13', target: '12' } },
        { data: { id: 'e12', source: '14', target: '11' } },
        { data: { id: 'e13', source: '16', target: '15' } },
        { data: { id: 'e14', source: '15', target: '3' } },
        { data: { id: 'e15', source: '12', target: '3' } },
        { data: { id: 'e16', source: '11', target: '7' } },
        { data: { id: 'e17', source: '11', target: '9' } },
        { data: { id: 'e18', source: '11', target: '10' } },
        { data: { id: 'e19', source: '7', target: '2' } },
        { data: { id: 'e20', source: '10', target: '8' } },
        { data: { id: 'e21', source: '9', target: '8' } },
        { data: { id: 'e22', source: '3', target: '2' } },
        { data: { id: 'e23', source: '2', target: '17' } },
        { data: { id: 'e24', source: '8', target: '17' } }
      ]
    });
  });

  app.get("/api/patterns/detailed", authenticateToken, (req, res) => {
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
  });

  app.get("/api/entities", authenticateToken, (req, res) => {
    res.json([
      { id: "ent-001", name: "Person A", type: "PERSON", confidence: 97, cases: 3, connections: 18, status: "Active" },
      { id: "ent-002", name: "Person B", type: "PERSON", confidence: 94, cases: 2, connections: 11, status: "Active" },
      { id: "ent-003", name: "TN01AB1234", type: "VEHICLE", confidence: 99, cases: 2, connections: 7, status: "Active" },
      { id: "ent-004", name: "9876543210", type: "PHONE", confidence: 98, cases: 3, connections: 14, status: "Active" },
      { id: "ent-005", name: "Organization X", type: "ORGANIZATION", confidence: 91, cases: 2, connections: 9, status: "Active" },
      { id: "ent-006", name: "Chennai Central", type: "LOCATION", confidence: 96, cases: 4, connections: 21, status: "Active" }
    ]);
  });

  app.get("/api/actors", authenticateToken, (req, res) => {
    res.json([
      { id: "p1", name: "John Doe", type: "Person", priority: 92, connections: 14 },
      { id: "p2", name: "Jane Smith", type: "Person", priority: 86, connections: 9 },
      { id: "o1", name: "Shadow Corp", type: "Organization", priority: 81, connections: 7 }
    ]);
  });

  app.post("/api/copilot/query", authenticateToken, (req, res) => {
    const { query } = req.body;
    setTimeout(() => {
      res.json({
        answer: "Based on the evidence graph, John Doe (Priority 92) is connected to Jane Smith via 14 call records. They are both involved in CASE-2026-001.",
        confidence: 87,
        evidence: ["CDR-102", "SUR-204", "FIR-301"]
      });
    }, 1000);
  });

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

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }


  

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
