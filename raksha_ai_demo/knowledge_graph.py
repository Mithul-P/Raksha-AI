"""
knowledge_graph.py
-------------------
This is the "spiderweb" — it stores people, cases (FIR/CDR/financial/...)
as NODES and their connections as EDGES, and lets us ask questions like
"what is this person connected to?"

THIS FILE NOW TALKS TO A REAL NEO4J DATABASE (as budgeted on the pitch
deck's business-model slide), via the official `neo4j` Python driver
and real Cypher queries — instead of the earlier `networkx` prototype.

Every OTHER file in this project (`case_store.py`, `suspect_lookup.py`,
`demo_app.py`) only ever calls the methods below — `add_person`,
`add_case`, `link_person_to_case`, `link_person_to_person`,
`get_person_history`, `get_direct_associates`, `get_cross_case_links`,
plus `get_graph_data`/`count_*` for the dashboard — so THIS is the one
file that had to change to make the swap real. That was the whole point
of wrapping it like this from the start.

SAFETY NET: if no Neo4j instance is reachable (wrong credentials, DB not
running, offline demo, judges' laptop with nothing installed...), this
module automatically falls back to an in-memory implementation with the
IDENTICAL method surface, so the app never breaks mid-demo. Which
backend is active is exposed via `KnowledgeGraph.backend` and the
`/system/backend` endpoint, so you always know which one you're on.

--------------------------------------------------------------------
ISOLATION MODEL (how "one graph per case" works inside ONE Neo4j DB)
--------------------------------------------------------------------
Neo4j Community Edition (and the AuraDB Free tier most hackathon teams
would actually use) only gives you ONE database, not one-database-per-
case. So instead of physically separate databases, every node and
relationship this file writes is tagged with the owning `case_id`, and
every node's uniqueness key is `f"{case_id}:{local_node_id}"` rather
than just `local_node_id`.

That means the SAME real person (say dataset Person_ID "P0009", who
legitimately appears in six different cases) gets SIX separate Person
nodes in the database — one per case — never one shared node. Every
query in this file is scoped with `WHERE n.case_id = $case_id`, so a
query against case C0003 physically cannot see or traverse into case
C0004's nodes. That is what "isolated per case" means at the Cypher
level; `case_store.py`'s cross-case-link detection is a deliberate,
separate, explicit step layered on top -- never a graph traversal that
crosses the case_id boundary.
"""

import os
from typing import Any, Dict, List, Optional

from models import Person, CrimeRecord

NEO4J_URI = os.environ.get("NEO4J_URI", "bolt://localhost:7687")
NEO4J_USER = os.environ.get("NEO4J_USER", "neo4j")
NEO4J_PASSWORD = os.environ.get("NEO4J_PASSWORD", "raksha123")

# One shared driver for the whole process (drivers are thread-safe and
# meant to be reused -- opening a new one per case would be wasteful).
_driver = None
_connectivity_checked = False
_connectivity_ok = False
_connectivity_error = ""


def _get_driver():
    """Lazily creates the Neo4j driver. Returns None if the `neo4j`
    package isn't installed at all (never raises)."""
    global _driver
    if _driver is not None:
        return _driver
    try:
        from neo4j import GraphDatabase
        _driver = GraphDatabase.driver(NEO4J_URI, auth=(NEO4J_USER, NEO4J_PASSWORD))
        return _driver
    except Exception:
        return None


def check_neo4j_connectivity(force: bool = False) -> Dict[str, Any]:
    """
    Verifies we can actually reach and authenticate against Neo4j.
    Cached after the first check (pass force=True to re-test, e.g. from
    a "retry connection" button) so we don't eat a network round-trip
    on every single case rebuild.
    """
    global _connectivity_checked, _connectivity_ok, _connectivity_error
    if _connectivity_checked and not force:
        return {"connected": _connectivity_ok, "uri": NEO4J_URI, "error": _connectivity_error}

    driver = _get_driver()
    if driver is None:
        _connectivity_ok = False
        _connectivity_error = "neo4j driver package not available or driver init failed"
    else:
        try:
            driver.verify_connectivity()
            _connectivity_ok = True
            _connectivity_error = ""
            _ensure_constraints(driver)
        except Exception as e:
            _connectivity_ok = False
            _connectivity_error = str(e)

    _connectivity_checked = True
    return {"connected": _connectivity_ok, "uri": NEO4J_URI, "error": _connectivity_error}


def _ensure_constraints(driver):
    """Uniqueness constraints so MERGE stays fast and safe as the graph grows.
    Community-Edition-safe: single-property constraints only, no APOC needed."""
    with driver.session() as session:
        session.run("CREATE CONSTRAINT person_key IF NOT EXISTS FOR (p:Person) REQUIRE p.key IS UNIQUE")
        session.run("CREATE CONSTRAINT case_key IF NOT EXISTS FOR (c:Case) REQUIRE c.key IS UNIQUE")


def get_backend_status() -> Dict[str, Any]:
    """Used by GET /system/backend so the dashboard can show which graph
    backend is actually serving requests right now."""
    status = check_neo4j_connectivity()
    return {
        "backend": "neo4j" if status["connected"] else "in_memory_fallback",
        "neo4j_uri": NEO4J_URI,
        "neo4j_connected": status["connected"],
        "neo4j_error": status["error"] or None,
    }


# =======================================================================
# NEO4J BACKEND — real Cypher, scoped to one case_id per instance
# =======================================================================

def _aggregate_edges(edges: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """
    Real evidence graphs commonly have MANY repeated raw connections
    between the same two nodes -- e.g. a CDR gives one "CALLED" edge per
    individual phone call, and two people can call each other dozens of
    times. Drawing every single one as its own overlapping arrow makes
    the graph unreadable (a wall of stacked "CALLED" labels).

    This groups edges by (from, to, label) and collapses each group into
    ONE edge, with the label annotated with a count ("CALLED (12x)") and
    a `weight` the frontend can use to draw thicker lines for more
    frequent connections -- turning call frequency into a visible signal
    instead of visual noise. Different relationship types between the
    same two nodes (e.g. "CALLED" vs "MENTIONED_IN") are kept as
    separate edges, since collapsing those together would lose meaning.
    """
    grouped: Dict[tuple, int] = {}
    for e in edges:
        key = (e["from"], e["to"], e.get("label", ""))
        grouped[key] = grouped.get(key, 0) + 1

    aggregated = []
    for (frm, to, label), count in grouped.items():
        aggregated.append({
            "from": frm,
            "to": to,
            "label": f"{label} ({count}x)" if count > 1 else label,
            "weight": count,
        })
    return aggregated


class _Neo4jCaseGraph:
    def __init__(self, case_id: str, driver):
        self.case_id = case_id
        self._driver = driver

    def _key(self, local_id: str) -> str:
        return f"{self.case_id}:{local_id}"

    # ---------- BUILDING THE GRAPH ----------

    def add_person(self, person: Person):
        node_id = f"PERSON_{person.person_id}"
        with self._driver.session() as session:
            session.run(
                """
                MERGE (p:Person {key: $key})
                SET p.case_id = $case_id, p.person_id = $person_id, p.name = $name,
                    p.aliases = $aliases, p.phone_numbers = $phone_numbers,
                    p.vehicle_plates = $vehicle_plates
                """,
                key=self._key(node_id), case_id=self.case_id, person_id=person.person_id,
                name=person.name, aliases=person.aliases,
                phone_numbers=person.phone_numbers, vehicle_plates=person.vehicle_plates,
            )
        return node_id

    def add_case(self, record: CrimeRecord):
        node_id = f"CASE_{record.record_id}"
        with self._driver.session() as session:
            session.run(
                """
                MERGE (c:Case {key: $key})
                SET c.case_id = $case_id, c.record_id = $record_id, c.source_type = $source_type,
                    c.date = $date, c.raw_text = $raw_text
                """,
                key=self._key(node_id), case_id=self.case_id, record_id=record.record_id,
                source_type=record.source_type, date=record.date, raw_text=record.raw_text,
            )
        return node_id

    def link_person_to_case(self, person_id: str, record_id: str, relationship: str = "MENTIONED_IN"):
        with self._driver.session() as session:
            session.run(
                """
                MATCH (p:Person {key: $pkey}), (c:Case {key: $ckey})
                MERGE (p)-[r:CONNECTED {rel_type: $relationship}]->(c)
                """,
                pkey=self._key(f"PERSON_{person_id}"), ckey=self._key(f"CASE_{record_id}"),
                relationship=relationship,
            )

    def link_person_to_person(self, person_a_id: str, person_b_id: str, relationship: str, evidence_record_id: str):
        with self._driver.session() as session:
            session.run(
                """
                MATCH (a:Person {key: $akey}), (b:Person {key: $bkey})
                MERGE (a)-[r:CONNECTED {rel_type: $relationship, evidence: $evidence}]->(b)
                """,
                akey=self._key(f"PERSON_{person_a_id}"), bkey=self._key(f"PERSON_{person_b_id}"),
                relationship=relationship, evidence=evidence_record_id,
            )

    # ---------- QUERYING THE GRAPH ----------

    def get_person_history(self, person_id: str) -> List[Dict[str, Any]]:
        with self._driver.session() as session:
            result = session.run(
                """
                MATCH (p:Person {key: $key})-[r:CONNECTED]->(c:Case)
                RETURN c.record_id AS case_id, c.source_type AS source_type,
                       c.date AS date, r.rel_type AS relationship
                """,
                key=self._key(f"PERSON_{person_id}"),
            )
            return [dict(row) for row in result]

    def get_direct_associates(self, person_id: str) -> List[Dict[str, Any]]:
        with self._driver.session() as session:
            result = session.run(
                """
                MATCH (p:Person {key: $key})-[r:CONNECTED]-(o:Person)
                RETURN o.person_id AS person_id, o.name AS name,
                       r.rel_type AS relationship, r.evidence AS evidence
                """,
                key=self._key(f"PERSON_{person_id}"),
            )
            return [dict(row) for row in result]

    def get_cross_case_links(self, person_id: str) -> List[Dict[str, Any]]:
        """
        The 2-hop "wow" query, done natively in Cypher: person -> associate
        -> a case the person ISN'T already directly linked to. Still fully
        scoped to this one case's tagged nodes -- this is intra-case
        "indirect connection" discovery, NOT the inter-case link detection
        that lives in case_store.py.
        """
        with self._driver.session() as session:
            result = session.run(
                """
                MATCH (p:Person {key: $key})-[:CONNECTED]-(assoc:Person)-[:CONNECTED]->(c2:Case)
                WHERE NOT (p)-[:CONNECTED]->(c2)
                RETURN DISTINCT c2.record_id AS case_id, c2.source_type AS source_type,
                       assoc.name AS linked_through, assoc.person_id AS linked_through_id
                """,
                key=self._key(f"PERSON_{person_id}"),
            )
            return [dict(row) for row in result]

    # ---------- DASHBOARD HELPERS ----------

    def get_graph_data(self) -> Dict[str, List[Dict[str, Any]]]:
        nodes, edges = [], []
        with self._driver.session() as session:
            people = session.run(
                "MATCH (p:Person {case_id: $cid}) RETURN p.key AS id, p.name AS name",
                cid=self.case_id,
            )
            for row in people:
                nodes.append({"id": row["id"], "label": row["name"], "group": "person"})

            case_nodes = session.run(
                "MATCH (c:Case {case_id: $cid}) RETURN c.key AS id, c.source_type AS source_type, c.record_id AS record_id",
                cid=self.case_id,
            )
            for row in case_nodes:
                nodes.append({"id": row["id"], "label": f"{row['source_type']}\n{row['record_id']}", "group": "case"})

            rels = session.run(
                """
                MATCH (a)-[r:CONNECTED]->(b)
                WHERE a.case_id = $cid AND b.case_id = $cid
                RETURN a.key AS from, b.key AS to, r.rel_type AS label
                """,
                cid=self.case_id,
            )
            for row in rels:
                edges.append({"from": row["from"], "to": row["to"], "label": row["label"]})

        return {"nodes": nodes, "edges": _aggregate_edges(edges)}

    def count_person_nodes(self) -> int:
        with self._driver.session() as session:
            return session.run(
                "MATCH (p:Person {case_id: $cid}) RETURN count(p) AS n", cid=self.case_id
            ).single()["n"]

    def count_case_nodes(self) -> int:
        with self._driver.session() as session:
            return session.run(
                "MATCH (c:Case {case_id: $cid}) RETURN count(c) AS n", cid=self.case_id
            ).single()["n"]

    def get_case_records(self) -> List[Dict[str, Any]]:
        with self._driver.session() as session:
            result = session.run(
                """
                MATCH (c:Case {case_id: $cid})
                RETURN c.record_id AS record_id, c.source_type AS source_type,
                       c.date AS date, c.raw_text AS raw_text
                """,
                cid=self.case_id,
            )
            return [dict(row) for row in result]

    def delete_case_subgraph(self):
        """Wipes just this case's tagged nodes/edges -- used before a full
        rebuild so re-running the pipeline doesn't accumulate stale data."""
        with self._driver.session() as session:
            session.run("MATCH (n {case_id: $cid}) DETACH DELETE n", cid=self.case_id)


# =======================================================================
# IN-MEMORY FALLBACK BACKEND — identical method surface, networkx-based.
# Used automatically whenever Neo4j isn't reachable, so the demo/app
# never breaks. Isolation here is trivial: each instance owns its own
# private nx.MultiDiGraph, so there is no shared state to leak across
# cases even in the worst case.
# =======================================================================

class _InMemoryCaseGraph:
    def __init__(self, case_id: str):
        import networkx as nx
        self.case_id = case_id
        self.graph = nx.MultiDiGraph()

    def add_person(self, person: Person):
        node_id = f"PERSON_{person.person_id}"
        self.graph.add_node(
            node_id, node_type="PERSON", name=person.name, aliases=person.aliases,
            phone_numbers=person.phone_numbers, vehicle_plates=person.vehicle_plates,
        )
        return node_id

    def add_case(self, record: CrimeRecord):
        node_id = f"CASE_{record.record_id}"
        self.graph.add_node(
            node_id, node_type="CASE", source_type=record.source_type,
            date=record.date, raw_text=record.raw_text,
        )
        return node_id

    def link_person_to_case(self, person_id: str, record_id: str, relationship: str = "MENTIONED_IN"):
        self.graph.add_edge(f"PERSON_{person_id}", f"CASE_{record_id}", relationship=relationship)

    def link_person_to_person(self, person_a_id: str, person_b_id: str, relationship: str, evidence_record_id: str):
        self.graph.add_edge(
            f"PERSON_{person_a_id}", f"PERSON_{person_b_id}",
            relationship=relationship, evidence=evidence_record_id,
        )

    def get_person_history(self, person_id: str) -> List[Dict[str, Any]]:
        node_id = f"PERSON_{person_id}"
        if node_id not in self.graph:
            return []
        history = []
        for _, case_node, data in self.graph.out_edges(node_id, data=True):
            case_data = self.graph.nodes[case_node]
            if case_data.get("node_type") == "CASE":
                history.append({
                    "case_id": case_node.replace("CASE_", ""),
                    "source_type": case_data.get("source_type"),
                    "date": case_data.get("date"),
                    "relationship": data.get("relationship"),
                })
        return history

    def get_direct_associates(self, person_id: str) -> List[Dict[str, Any]]:
        node_id = f"PERSON_{person_id}"
        if node_id not in self.graph:
            return []
        associates = []
        for _, other_node, data in self.graph.out_edges(node_id, data=True):
            if self.graph.nodes[other_node].get("node_type") == "PERSON":
                associates.append({
                    "person_id": other_node.replace("PERSON_", ""),
                    "name": self.graph.nodes[other_node].get("name"),
                    "relationship": data.get("relationship"),
                    "evidence": data.get("evidence"),
                })
        for other_node, _, data in self.graph.in_edges(node_id, data=True):
            if self.graph.nodes[other_node].get("node_type") == "PERSON":
                associates.append({
                    "person_id": other_node.replace("PERSON_", ""),
                    "name": self.graph.nodes[other_node].get("name"),
                    "relationship": data.get("relationship"),
                    "evidence": data.get("evidence"),
                })
        return associates

    def get_cross_case_links(self, person_id: str) -> List[Dict[str, Any]]:
        node_id = f"PERSON_{person_id}"
        if node_id not in self.graph:
            return []
        direct_cases = {h["case_id"] for h in self.get_person_history(person_id)}
        cross_links = []
        for associate in self.get_direct_associates(person_id):
            assoc_history = self.get_person_history(associate["person_id"])
            for case in assoc_history:
                if case["case_id"] not in direct_cases:
                    cross_links.append({
                        "case_id": case["case_id"],
                        "source_type": case["source_type"],
                        "linked_through": associate["name"],
                        "linked_through_id": associate["person_id"],
                    })
        return cross_links

    def get_graph_data(self) -> Dict[str, List[Dict[str, Any]]]:
        nodes, edges = [], []
        for node_id, data in self.graph.nodes(data=True):
            if data.get("node_type") == "PERSON":
                nodes.append({"id": node_id, "label": data.get("name"), "group": "person"})
            elif data.get("node_type") == "CASE":
                nodes.append({
                    "id": node_id,
                    "label": f"{data.get('source_type')}\n{node_id.split('CASE_', 1)[-1]}",
                    "group": "case",
                })
        for source, target, data in self.graph.edges(data=True):
            edges.append({"from": source, "to": target, "label": data.get("relationship", "")})
        return {"nodes": nodes, "edges": _aggregate_edges(edges)}

    def count_person_nodes(self) -> int:
        return sum(1 for _, d in self.graph.nodes(data=True) if d.get("node_type") == "PERSON")

    def count_case_nodes(self) -> int:
        return sum(1 for _, d in self.graph.nodes(data=True) if d.get("node_type") == "CASE")

    def get_case_records(self) -> List[Dict[str, Any]]:
        out = []
        for node_id, data in self.graph.nodes(data=True):
            if data.get("node_type") == "CASE":
                out.append({
                    "record_id": node_id.split("CASE_", 1)[-1],
                    "source_type": data.get("source_type"),
                    "date": data.get("date"),
                    "raw_text": data.get("raw_text"),
                })
        return out

    def delete_case_subgraph(self):
        self.graph.clear()


# =======================================================================
# PUBLIC FACADE — what every other file in the project actually imports
# =======================================================================

class KnowledgeGraph:
    """
    One instance = one case's isolated graph. Picks the Neo4j backend if
    reachable, otherwise transparently falls back to the in-memory one --
    every calling file just uses these methods and never has to know or
    care which backend is actually running underneath.
    """

    def __init__(self, case_id: str = "default"):
        self.case_id = case_id
        status = check_neo4j_connectivity()
        if status["connected"]:
            self.backend = "neo4j"
            self._impl = _Neo4jCaseGraph(case_id, _get_driver())
            self._impl.delete_case_subgraph()   # clean slate for this rebuild
        else:
            self.backend = "in_memory_fallback"
            self._impl = _InMemoryCaseGraph(case_id)

    # ---- building ----
    def add_person(self, person: Person):
        return self._impl.add_person(person)

    def add_case(self, record: CrimeRecord):
        return self._impl.add_case(record)

    def link_person_to_case(self, person_id: str, record_id: str, relationship: str = "MENTIONED_IN"):
        return self._impl.link_person_to_case(person_id, record_id, relationship)

    def link_person_to_person(self, person_a_id: str, person_b_id: str, relationship: str, evidence_record_id: str):
        return self._impl.link_person_to_person(person_a_id, person_b_id, relationship, evidence_record_id)

    # ---- querying ----
    def get_person_history(self, person_id: str) -> List[Dict[str, Any]]:
        return self._impl.get_person_history(person_id)

    def get_direct_associates(self, person_id: str) -> List[Dict[str, Any]]:
        return self._impl.get_direct_associates(person_id)

    def get_cross_case_links(self, person_id: str) -> List[Dict[str, Any]]:
        return self._impl.get_cross_case_links(person_id)

    # ---- dashboard helpers ----
    def get_graph_data(self) -> Dict[str, List[Dict[str, Any]]]:
        return self._impl.get_graph_data()

    def count_person_nodes(self) -> int:
        return self._impl.count_person_nodes()

    def count_case_nodes(self) -> int:
        return self._impl.count_case_nodes()

    def get_case_records(self) -> List[Dict[str, Any]]:
        return self._impl.get_case_records()
