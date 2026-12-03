import type {
  Cartel,
  RadarBackfill,
  Case,
  CasePatch,
  CaseSummary,
  Entity,
  EntityKind,
  Expansion,
  SearchResult,
  Clause,
  Collection,
  CompanyGraph,
  Decision,
  DiffResult,
  DocumentRow,
  Finding,
  Law,
  LegalSource,
  Meta,
  Profile,
  Harm,
  RadarAffiliation,
  RadarImhof,
  RadarMarketDetail,
  RadarOverview,
  RadarSellerDetail,
  MarketLeaders,
  RadarSignal,
  RadarStats,
  ReplayMarket,
  ReplayWall,
  Stats,
  Version,
  WatchSession,
  WatchSessionPatch,
} from "./types";

export const urls = {
  meta: () => "/api/meta",
  profiles: () => "/api/profiles",
  documents: () => "/api/documents",
  document: (id: number) => `/api/documents/${id}`,
  versions: (docId: number) => `/api/documents/${docId}/versions`,
  refresh: (docId: number) => `/api/documents/${docId}/refresh`,
  diff: (docId: number, fromId: number, toId: number) =>
    `/api/documents/${docId}/diff?from_id=${fromId}&to_id=${toId}`,
  version: (id: number) => `/api/versions/${id}`,
  clauses: (id: number) => `/api/versions/${id}/clauses`,
  analyze: (id: number) => `/api/versions/${id}/analyze`,
  findings: (id: number) => `/api/versions/${id}/findings`,
  directive: (id: number) => `/api/versions/${id}/directive.docx`,
  review: (findingId: number) => `/api/findings/${findingId}/review`,
  law: (id: string) => `/api/laws/${encodeURIComponent(id)}`,
  stats: () => "/api/stats",
  sources: () => "/api/sources",
  source: (id: number) => `/api/sources/${id}`,
  collections: () => "/api/collections",
  collection: (id: number) => `/api/collections/${id}`,
  radar: {
    overview: () => "/api/radar/overview",
    stats: () => "/api/radar/stats",
    scan: () => "/api/radar/scan",
    simulate: () => "/api/radar/simulate",
    market: (code: string, days?: number) => `/api/radar/markets/${encodeURIComponent(code)}${days ? `?days=${days}` : ""}`,
    affiliations: (code: string) => `/api/radar/markets/${encodeURIComponent(code)}/affiliations`,
    imhof: (code: string, days?: number) => `/api/radar/markets/${encodeURIComponent(code)}/imhof${days ? `?days=${days}` : ""}`,
    memo: (code: string) => `/api/radar/markets/${encodeURIComponent(code)}/memo.docx`,
    summary: (code: string) => `/api/radar/markets/${encodeURIComponent(code)}/summary`,
    leaders: (code: string, days?: number) => `/api/radar/markets/${encodeURIComponent(code)}/leaders${days ? `?days=${days}` : ""}`,
    seller: (id: number) => `/api/radar/sellers/${id}`,
    review: (id: number) => `/api/radar/signals/${id}/review`,
    laws: (id: number) => `/api/radar/signals/${id}/laws`,
    sessions: () => "/api/radar/sessions",
    session: (id: number) => `/api/radar/sessions/${id}`,
    cases: () => "/api/radar/cases",
    case: (id: number) => `/api/radar/cases/${id}`,
    caseMemo: (id: number) => `/api/radar/cases/${id}/memo.docx`,
    entity: (kind: EntityKind, ref: string) => `/api/radar/entities/${kind}/${encodeURIComponent(ref)}`,
    expand: (kind: EntityKind, ref: string, rel: string) =>
      `/api/radar/entities/${kind}/${encodeURIComponent(ref)}/expand/${rel}`,
    search: (q: string) => `/api/radar/search?q=${encodeURIComponent(q)}`,
    cartels: (market?: string, days?: number) => {
      const q = new URLSearchParams();
      if (market) q.set("market", market);
      if (days) q.set("days", String(days));
      return `/api/radar/cartels${q.size ? `?${q}` : ""}`;
    },
    replay: (code: string, days?: number) => `/api/radar/replay/${encodeURIComponent(code)}${days ? `?days=${days}` : ""}`,
    replayWall: (days?: number) => `/api/radar/replay${days ? `?days=${days}` : ""}`,
    replayDemo: (code: string, days?: number) => `/api/radar/replay/demo/${encodeURIComponent(code)}${days ? `?days=${days}` : ""}`,
    replayDemoWall: (days?: number) => `/api/radar/replay/demo${days ? `?days=${days}` : ""}`,
    backfill: () => "/api/radar/backfill",
    regulated: (code: string) => `/api/radar/markets/${encodeURIComponent(code)}/regulated`,
  },
};

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    let message = `Server xatosi (${res.status})`;
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") message = body.detail;
      else if (body && typeof body === "object") {
        const first = Object.entries(body)[0];
        if (first) message = `${first[0]}: ${Array.isArray(first[1]) ? first[1][0] : first[1]}`;
      }
    } catch {
      /* the body is not JSON */
    }
    throw new ApiError(message, res.status);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

const postJson = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const api = {
  meta: () => request<Meta>(urls.meta()),
  profiles: () => request<Profile[]>(urls.profiles()),
  documents: () => request<DocumentRow[]>(urls.documents()),
  document: (id: number) => request<DocumentRow>(urls.document(id)),
  deleteDocument: (id: number) => request<void>(urls.document(id), { method: "DELETE" }),
  createDocument: (form: FormData) =>
    request<{ doc_id: number; version_id: number; created: boolean }>(urls.documents(), {
      method: "POST",
      body: form,
    }),
  versions: (docId: number) => request<Version[]>(urls.versions(docId)),
  addVersion: (docId: number, text: string, effective_date: string | null) =>
    request<{ version_id: number; created: boolean }>(urls.versions(docId), postJson({ text, effective_date })),
  refresh: (docId: number) =>
    request<{ version_id: number; created: boolean }>(urls.refresh(docId), { method: "POST" }),
  diff: (docId: number, fromId: number, toId: number) => request<DiffResult>(urls.diff(docId, fromId, toId)),
  version: (id: number) => request<Version>(urls.version(id)),
  clauses: (id: number) => request<Clause[]>(urls.clauses(id)),
  analyze: (id: number) => request<{ status: string; started?: boolean }>(urls.analyze(id), { method: "POST" }),
  findings: (id: number) => request<Finding[]>(urls.findings(id)),
  review: (findingId: number, decision: Decision, note = "") =>
    request<Finding>(urls.review(findingId), postJson({ decision, note })),
  law: (id: string) => request<Law>(urls.law(id)),
  stats: () => request<Stats>(urls.stats()),
  sources: () => request<LegalSource[]>(urls.sources()),
  source: (id: number) => request<LegalSource>(urls.source(id)),
  createSource: (form: FormData) => request<LegalSource>(urls.sources(), { method: "POST", body: form }),
  deleteSource: (id: number) => request<void>(urls.source(id), { method: "DELETE" }),
  collections: () => request<Collection[]>(urls.collections()),
  collection: (id: number) => request<Collection>(urls.collection(id)),
  createCollection: (body: { name: string; description?: string; color?: string; source_ids: number[] }) =>
    request<Collection>(urls.collections(), postJson(body)),
  updateCollection: (id: number, body: { name?: string; description?: string; color?: string; source_ids?: number[] }) =>
    request<Collection>(urls.collection(id), { ...postJson(body), method: "PATCH" }),
  deleteCollection: (id: number) => request<void>(urls.collection(id), { method: "DELETE" }),
  setLawRefs: (findingId: number, law_refs: string[]) =>
    request<Finding>(`/api/findings/${findingId}/laws`, postJson({ law_refs })),
  company: (name: string) => request<CompanyGraph>(`/api/companies/${encodeURIComponent(name)}`),
  radar: {
    overview: () => request<RadarOverview>(urls.radar.overview()),
    stats: () => request<RadarStats>(urls.radar.stats()),
    /** `days`: the window in trading days, read from the local database (default 120) */
    market: (code: string, days?: number) => request<RadarMarketDetail>(urls.radar.market(code, days)),
    affiliations: (code: string) => request<RadarAffiliation[]>(urls.radar.affiliations(code)),
    /** the Imhof screens and the classifier's probability for the market's period */
    imhof: (code: string, days?: number) => request<RadarImhof>(urls.radar.imhof(code, days)),
    summary: (code: string) => request<{ summary: string; draft: boolean; signals: number[]; harm?: Harm | null }>(urls.radar.summary(code)),
    seller: (id: number) => request<RadarSellerDetail>(urls.radar.seller(id)),
    leaders: (code: string, days?: number) => request<MarketLeaders>(urls.radar.leaders(code, days)),
    review: (id: number, decision: Decision, note = "") =>
      request<RadarSignal>(urls.radar.review(id), postJson({ decision, note })),
    setLawRefs: (id: number, law_refs: string[]) => request<RadarSignal>(urls.radar.laws(id), postJson({ law_refs })),
    scan: () => request<{ started: boolean }>(urls.radar.scan(), { method: "POST" }),
    simulate: (market: string, members = 4, jump = 0.14) =>
      request<{ market: string; sellers: string[]; signals: number }>(urls.radar.simulate(), postJson({ market, members, jump })),
    clearSimulation: () => request<{ removed: number }>(urls.radar.simulate(), { method: "DELETE" }),
    sessions: () => request<WatchSession[]>(urls.radar.sessions()),
    createSession: (body: WatchSessionPatch & { scope: WatchSession["scope"]; market_code?: string; demo: boolean }) =>
      request<WatchSession>(urls.radar.sessions(), postJson(body)),
    /** `keepalive`: the request outlives the page, for the last position sent while it closes */
    patchSession: (id: number, body: WatchSessionPatch, keepalive = false) =>
      request<WatchSession>(urls.radar.session(id), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        keepalive,
      }),
    deleteSession: (id: number) => request<void>(urls.radar.session(id), { method: "DELETE" }),
    cases: () => request<CaseSummary[]>(urls.radar.cases()),
    /** `with`: relations of the first card to put on the board too, e.g. ["members", "market"] for a cartel */
    createCase: (first: { kind: EntityKind; ref: string; with?: string[] }) => request<Case>(urls.radar.cases(), postJson(first)),
    getCase: (id: number) => request<Case>(urls.radar.case(id)),
    /** Rejects with ApiError status 409 when `version` is no longer the stored one. */
    patchCase: (id: number, body: CasePatch) =>
      request<Case>(urls.radar.case(id), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    deleteCase: (id: number) => request<void>(urls.radar.case(id), { method: "DELETE" }),
    entity: (kind: EntityKind, ref: string) => request<Entity>(urls.radar.entity(kind, ref)),
    expand: (kind: EntityKind, ref: string, rel: string) => request<Expansion>(urls.radar.expand(kind, ref, rel)),
    search: (q: string) => request<SearchResult>(urls.radar.search(q)),
    cartels: (market?: string, days?: number) => request<{ items: Cartel[]; days: number }>(urls.radar.cartels(market, days)),
    replay: (code: string, days?: number) => request<ReplayMarket>(urls.radar.replay(code, days)),
    replayWall: (days?: number) => request<ReplayWall>(urls.radar.replayWall(days)),
    replayDemo: (code: string, days?: number) => request<ReplayMarket>(urls.radar.replayDemo(code, days)),
    replayDemoWall: (days?: number) => request<ReplayWall>(urls.radar.replayDemoWall(days)),
    backfill: () => request<RadarBackfill>(urls.radar.backfill()),
    setRegulated: (code: string, regulated: boolean, note = "") =>
      request<{ code: string; regulated: boolean; note: string }>(urls.radar.regulated(code), {
        ...postJson({ regulated, note }),
        method: "PATCH",
      }),
    /** Rejects with ApiError 409 while a load is running. */
    startBackfill: (pages: number) => request<{ started: boolean }>(urls.radar.backfill(), postJson({ pages })),
  },
};
