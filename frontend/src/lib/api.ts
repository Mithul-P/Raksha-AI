/**
 * api.ts
 * ------
 * Typed client for the REAL Raksha AI backend (Python/FastAPI, running
 * the actual per-case knowledge graph pipeline). Every function here
 * hits `VITE_API_BASE` directly -- NOT the Express dev server on :3000,
 * which only handles auth (login/signup/profile) since the FastAPI
 * backend has no auth of its own.
 *
 * FastAPI already has CORS wide open (allow_origins=["*"]), so the
 * browser can call it directly with no proxy layer needed.
 */

export const API_BASE = (import.meta.env.VITE_API_BASE || "http://localhost:8000").replace(/\/$/, "");

/** Ledger blocks for every case, newest last. */
export const getFullLedger = () => request<{ total_blocks: number; blocks: LedgerBlock[] }>("/ledger");

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = body.detail || JSON.stringify(body);
    } catch {
      /* ignore */
    }
    throw new Error(`API ${path} failed (${res.status}): ${detail}`);
  }
  return res.json();
}

// ---------- Types (mirror models.py / demo_app.py response shapes) ----------

export interface CaseSummary {
  case_id: string;
  title: string;
  description: string;
  status: string;
  police_station: string;
  incident_type: string;
  created_at: string;
  source: "dataset_v2" | "manual";
  person_count: number;
  record_count: number;
  review_count: number;
}

export interface GlobalStats {
  total_investigations: number;
  total_people: number;
  total_evidence_records: number;
  flagged_for_review: number;
  cross_case_links: number;
}

export interface BackendStatus {
  backend: "neo4j" | "in_memory_fallback";
  neo4j_uri: string;
  neo4j_connected: boolean;
  neo4j_error: string | null;
}

export interface GraphNode {
  id: string;
  label: string;
  group: "person" | "case";
}
export interface GraphEdge {
  from: string;
  to: string;
  label: string;
  weight?: number;
}
export interface CaseGraph {
  case_id: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface CaseEntity {
  id: string;
  name: string;
  type: string;
  connections: number;
  records: number;
}

export interface CaseActor {
  id: string;
  name: string;
  type: string;
  priority: number;
  connections: number;
  prior_records: number;
  cross_case_links: number;
}

export interface CaseRecord {
  record_id: string;
  source_type: string;
  date: string;
  raw_text: string;
}

export interface CrossCaseLink {
  case_a: string;
  case_b: string;
  link_type: string;
  shared_value: string;
  person_ids: string[];
  evidence_records: string[];
  confidence: number;
  detected_at: string;
}

export interface KeyActor {
  id: string;
  name: string;
  type: string;
  degree: number;
  betweenness: number;
  pagerank: number;
  connections: number;
  priority: number;
}

export interface Community {
  id: string;
  size: number;
  person_count: number;
  members: string[];
  key_entity: string;
}

export interface AnalyticsPattern {
  id: string;
  type: string;
  severity: string;
  entities: string[];
  connections?: number;
  related_cases?: string[];
  observation: string;
  confidence: number;
}

export interface CaseAnalytics {
  case_id: string;
  key_actors: KeyActor[];
  communities: Community[];
  patterns: AnalyticsPattern[];
  network_stats: {
    total_nodes: number;
    total_edges: number;
    avg_degree: number;
    density: number;
    communities: number;
  };
}

export interface ReviewQueueItem {
  candidate_name: string;
  matched_person_id: string;
  matched_person_name: string;
  confidence: number;
  reasons: string[];
  source_record: string;
}

export interface EvidenceItem {
  source_type: string;
  text: string;
  mentioned_names: string[];
  mentioned_phones: string[];
  mentioned_vehicles: string[];
  _preprocessing_report: string[];
  record_id: string;
  date: string;
  sha256?: string;
  ledger_block_index?: number;
}

export interface LedgerBlock {
  index: number;
  evidence_id: string;
  case_id: string;
  source_type: string;
  action: string;
  content_hash: string;
  timestamp: string;
  previous_hash: string;
  block_hash: string;
}

export interface VerifyResult {
  evidence_id: string;
  status: 'VERIFIED' | 'MISMATCH' | 'NOT_FOUND';
  registered_hash?: string;
  current_hash?: string;
  message: string;
}

// ---------- Cases ----------

export const getCases = () => request<{ cases: CaseSummary[] }>("/cases").then(r => r.cases);

export const getCase = (caseId: string) =>
  request<{ case: CaseSummary; stats: any; cross_case_links: number }>(`/cases/${caseId}`);

export const createCase = (input: {
  title: string; description?: string; police_station?: string;
  incident_type?: string; status?: string;
}) => request<{ case: CaseSummary; stats: any }>("/cases", { method: "POST", body: JSON.stringify(input) });

export const rebuildCase = (caseId: string) =>
  request<{ message: string; stats: any }>(`/cases/${caseId}/rebuild`, { method: "POST" });

// ---------- Graph / entities / actors / records ----------

export const getCaseGraph = (caseId: string) => request<CaseGraph>(`/cases/${caseId}/graph`);

export const getCaseEntities = (caseId: string) =>
  request<{ case_id: string; entities: CaseEntity[] }>(`/cases/${caseId}/entities`).then(r => r.entities);

export const getCaseActors = (caseId: string) =>
  request<{ case_id: string; actors: CaseActor[] }>(`/cases/${caseId}/actors`).then(r => r.actors);

export const getCaseRecords = (caseId: string) =>
  request<{ case_id: string; records: CaseRecord[] }>(`/cases/${caseId}/records`).then(r => r.records);

export const getCasePersonDetail = (caseId: string, personId: string) =>
  request<any>(`/cases/${caseId}/persons/${personId}`);

// ---------- Evidence ----------

export const addEvidence = (caseId: string, evidence: {
  source_type: string; text: string; mentioned_names?: string[];
  mentioned_phones?: string[]; mentioned_vehicles?: string[];
  caller_number?: string; receiver_number?: string;
}) =>
  request<{ message: string; evidence: EvidenceItem; stats: any; new_cross_case_links: CrossCaseLink[] }>(
    `/cases/${caseId}/evidence`, { method: "POST", body: JSON.stringify(evidence) }
  );

export const uploadEvidenceFile = async (caseId: string, file: File, sourceType: string) => {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("source_type", sourceType);
  const res = await fetch(`${API_BASE}/cases/${caseId}/evidence/upload`, { method: "POST", body: formData });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Upload failed (${res.status})`);
  }
  return res.json() as Promise<{ message: string; evidence: EvidenceItem[]; stats: any; new_cross_case_links: CrossCaseLink[] }>;
};

export const getReviewQueue = (caseId: string) =>
  request<{ case_id: string; review_queue: ReviewQueueItem[] }>(`/cases/${caseId}/review-queue`).then(r => r.review_queue);

// ---------- Evidence integrity ledger (blockchain-style hash chain) ----------

export const verifyStoredEvidence = (caseId: string, evidenceId: string) =>
  request<VerifyResult>(`/cases/${caseId}/evidence/${evidenceId}/verify`, { method: "POST" });

export const getCaseLedger = (caseId: string) =>
  request<{ case_id: string; blocks: LedgerBlock[] }>(`/cases/${caseId}/ledger`).then(r => r.blocks);

export const verifyFullChain = () =>
  request<{ status: string; blocks_verified?: number; broken_at_index?: number; message?: string }>("/ledger/verify-chain");

// ---------- Cross-case links ----------

export const getAllCrossCaseLinks = () =>
  request<{ cross_case_links: CrossCaseLink[] }>("/cross-case-links").then(r => r.cross_case_links);

export const getCaseCrossCaseLinks = (caseId: string) =>
  request<{ case_id: string; cross_case_links: CrossCaseLink[] }>(`/cases/${caseId}/cross-case-links`).then(r => r.cross_case_links);

// ---------- Analytics / patterns ----------

export const getCaseAnalytics = (caseId: string) => request<CaseAnalytics>(`/cases/${caseId}/analytics`);

export const getCasePatterns = (caseId: string) =>
  request<{ case_id: string; patterns: AnalyticsPattern[] }>(`/cases/${caseId}/patterns`).then(r => r.patterns);

// ---------- Suspect lookup ----------

export const suspectLookup = (caseId: string, input: {
  case_id?: string; date: string; description: string; suspect_names: string[];
}) => request<{ case_id: string; suspects: any[] }>(`/cases/${caseId}/suspect-lookup`, {
  method: "POST", body: JSON.stringify(input),
});

// ---------- AI summary / copilot / report ----------

export const getAiSummary = (caseId: string) =>
  request<{ case_id: string; summary: string; engine: string }>(`/cases/${caseId}/ai-summary`);

export const askCopilot = (caseId: string, question: string) =>
  request<{ case_id: string; question: string; answer: string; engine: string }>(`/cases/${caseId}/copilot`, {
    method: "POST", body: JSON.stringify({ question }),
  });

export const getCaseReport = (caseId: string) => request<any>(`/cases/${caseId}/report`);

// ---------- System ----------

export const getGlobalStats = () => request<GlobalStats>("/stats");

export const getBackendStatus = () => request<BackendStatus>("/system/backend");

export const getSupportedFileTypes = () =>
  request<{ supported_extensions: string[] }>("/system/supported-file-types").then(r => r.supported_extensions);
