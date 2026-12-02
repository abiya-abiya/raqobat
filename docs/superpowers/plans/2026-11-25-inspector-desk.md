# Inspector's Desk: Interactive Graph Management Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the graphs into the inspector's working desk: drag nodes, cut and draw links (which edit a finding's cited articles), confirm or reject from the graph (green / red, pending unchanged), re-root, add notes, reset to the original layout; analysis as a radial tree document → collection laws → non-compliant clauses; a graph for each company.

**Architecture:** A shared `Desk` component (React Flow 13, controlled nodes and edges with local persistence) takes a computed default graph and adds the interactions; actions reach the API through a React context. Layout is a radial tree (`radialTree`) with sectors sized by leaf count; re-rooting re-runs it from any node over the current edges.

**Tech Stack:** as before (Django + DRF, React 19, `@xyflow/react` 13, Motion).

**Spec:** the user's request of 2026-11-25 (chat): "graphlarni boşqarişni ham qiling: nodelarni boşqariş, siljitiş, connectionni uziş, yangi root yaratiş, asl holga qaytariş, linklarni uziş, tasdiqlaş; tasdiqlangani yaşil, rejectlari qizil, hali decide qilinmaganlari öz holiça; tahlilda root hujjat, undan tarqagan nodelar kolleksiyadagi qonun hujjatlari, ulardan tarqalganlar şu qonunga mos bölmagan bandlar; har bir kompaniyaning hujjatlari ham graph körinişida; backgroundlarni çiroyli qiling."

## Research summary

- Radial trees: root in the centre, one ring per depth; collapse what is not being read; animate reflows instead of re-rendering; keep selection and collapse state across data refreshes; spotlight the lineage of a clicked node back to the root; re-root with a smooth transition (ApexTree docs; Pavlo and Homan, parent-centred radial layouts).
- React Flow: `NodeToolbar` for per-node actions, `onConnect` for new links, edge deletion from a selected edge, save/restore of nodes, edges and viewport.
- Neo4j Bloom: a scene shows only the part of the graph under investigation; filters dim the rest.
- Background: grain and vignette only on the canvas, never on components; keep them light.

## Design decisions

- Analysis tree: root = document; ring 1 = every source of the document's collection (violated laws bright with a count, clean laws dim); ring 2 = unfair clauses in the sector of the law they break, edge label = article numbers; a clause citing two laws gets a dashed secondary string; clauses with no cited article hang on a "Moddasiz" node.
- Decision colours: confirmed = green card and green string, rejected = red card, red dashed string and a stamp, pending = unchanged (severity stripe).
- Cutting a clause→law string removes that law's articles from the finding (`law_refs`), with an undo toast; drawing a string from a clause to a law opens an article picker and adds the chosen article. Strings to inspector notes are local.
- Desk tools (top-left panel): reset layout, new note, filter (all / pending / confirmed / rejected), focus mode (full screen), legend. Node toolbar: confirm, reject, back to pending, make root, collapse/expand (laws), open text.
- Layout state (positions, notes, note strings, collapsed laws, chosen root) is stored per board in `localStorage`; reset clears it.
- Canvas background: night gradient, faint girih pattern, orbit rings drawn at the ring radii around the root (they move with the graph), light grain and vignette.
- Company graph (`/kompaniya/:name`): company → its documents → violated laws → clauses, same desk tools.

## Review Focus

1. Cutting the last string of a clause: the finding keeps its decision and moves to "Moddasiz". Test: `test_set_law_refs_can_empty_list`.
2. A law ref that is not in the database: the API answers 400 and keeps the old refs. Test: `test_set_law_refs_rejects_unknown_article`.
3. Stored positions for nodes that no longer exist (re-analysis): ignored, new nodes get layout positions. Test (vitest): `mergePositions ignores unknown ids`.
4. Re-root on a disconnected node (a note without strings): the desk refuses with a toast instead of an empty layout. Test (vitest): `radialFrom returns only the reachable component`.
5. A company name with spaces or Cyrillic letters in the URL: the company endpoint finds it. Test: `test_company_graph_handles_spaces`.

---

### Task 1: API for citations and company graphs
**Files:** `backend/core/views.py`, `backend/core/urls.py`, `tests/test_desk_api.py`.
- `POST /api/findings/{id}/laws` `{law_refs: string[]}` → finding JSON; 400 for an unknown article id.
- `GET /api/companies/{name}` → `{company, documents: [{id, title, profile_title, collection, version_id, findings}]}` (latest version of each document).
- `GET /api/versions/{id}` adds `document.collection {id, name}`.
- [ ] Tests: `test_set_law_refs_replaces_list`, `test_set_law_refs_can_empty_list`, `test_set_law_refs_rejects_unknown_article`, `test_company_graph_lists_documents_and_findings`, `test_company_graph_handles_spaces`, `test_version_detail_has_collection`. Run: FAIL → implement → PASS. Commit.

### Task 2: Radial tree engine
**Files:** `frontend/src/components/desk/tree.ts`, `tree.test.ts`.
- `radialTree(root: TreeNode, radii: number[]) -> Record<id, {x, y, depth, angle}>` (sectors by leaf count, root at 0,0).
- `radialFrom(rootId, edges) -> TreeNode` (BFS spanning tree of the reachable component), `lineage(rootId, edges, id) -> Set<edgeId>`, `mergePositions(base, stored)`.
- [ ] Vitest: root at origin; depth-1 nodes on the first ring; a leaf-heavy branch gets a wider sector; `radialFrom` keeps only the reachable component; `lineage` returns the path edges; `mergePositions` ignores unknown ids. Commit with Task 3.

### Task 3: Desk component and nodes
**Files:** `frontend/src/components/desk/{Desk.tsx,context.ts,nodes.tsx}`, `frontend/src/index.css` (canvas background).
- Controlled nodes/edges, drag with persistence, NodeToolbar actions, edge cut button, notes, filter, focus mode, legend, reset, lineage spotlight, orbit rings.
- Decision colours as in Design decisions.

### Task 4: Analysis as radial tree, citation editing, company graph page
**Files:** `frontend/src/pages/AnalysisPage.tsx`, `frontend/src/pages/CompanyPage.tsx`, `main.tsx`, links from Documents and Analysis.
- [ ] Playwright walk: drag, cut (undo), connect (picker), confirm (green), reject (red), re-root, reset, note, focus mode; console clean. Commit.
