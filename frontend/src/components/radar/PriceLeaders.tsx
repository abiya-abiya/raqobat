/* "Narx yetakçiligi": who moves its price first and who follows within a day or two, again and again.
   A directed graph (arrow from leader to follower, thickness by strength), the list of edges, and for the
   chosen edge a timeline of its event pairs with dates and lot ids. A sign, not proof: following a rival's
   price can be lawful parallel behaviour. No motion beyond a colour change, so reduced motion needs nothing. */
import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { useMemo, useState } from "react";
import { useStartCase } from "../tergov/useStartCase";
import { Button, ErrorNote, Spinner } from "../ui";
import { api } from "../../lib/api";
import { formatDate } from "../../lib/format";
import type { LeaderEdge, MarketLeaders } from "../../lib/types";
import { arrow, dayX, layout, strokeFor } from "./leadersGraph";
import { headPoints } from "../tergov/arrow";

const W = 640;
const H = 300;
const R = 15;
const LABEL_PAD = 100;

const short = (name: string) => (name.length > 22 ? `${name.slice(0, 21)}…` : name);
const key = (e: LeaderEdge) => `${e.leader}>${e.follower}`;

function Graph({ edges, picked, onPick, leader }: { edges: LeaderEdge[]; picked: string | null; onPick: (k: string) => void; leader: string | null }) {
  // room for a centred 22-character name under the outer columns
  const nodes = useMemo(() => layout(edges, W, H, LABEL_PAD), [edges]);
  const at = new Map(nodes.map((n) => [n.name, n]));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Narx yetakçiligi grafi: öq yetakçidan ergaşuvçiga qarab yönalgan" className="h-auto w-full">
      {edges.map((e) => {
        const a = at.get(e.leader)!;
        const b = at.get(e.follower)!;
        const ar = arrow(a, b, R, R);
        if (!ar) return null;
        const on = key(e) === picked;
        const color = on ? "#b8302b" : "#5b687f";
        return (
          <g key={key(e)} onClick={() => onPick(key(e))} className="cursor-pointer" opacity={picked && !on ? 0.35 : 1}>
            <line x1={ar.from.x} y1={ar.from.y} x2={ar.lineEnd.x} y2={ar.lineEnd.y} stroke="transparent" strokeWidth={16} />
            <line x1={ar.from.x} y1={ar.from.y} x2={ar.lineEnd.x} y2={ar.lineEnd.y} stroke={color} strokeWidth={strokeFor(e.strength)} strokeLinecap="round" />
            {ar.head && <polygon points={headPoints(ar.head)} fill={color} />}
          </g>
        );
      })}
      {nodes.map((n) => {
        const isLeader = n.name === leader;
        return (
          <g key={n.name}>
            <circle cx={n.x} cy={n.y} r={R} fill={isLeader ? "#ffd86b" : "#e8eefa"} stroke={isLeader ? "#a8620b" : "#1f3f8f"} strokeWidth={isLeader ? 3 : 1.5} />
            <text x={n.x} y={n.y + R + 15} textAnchor="middle" fontSize={13} fill="#16213b" fontWeight={isLeader ? 700 : 400}>
              {short(n.name)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Timeline({ edge, days }: { edge: LeaderEdge; days: string[] }) {
  const x0 = 14;
  const x1 = 626;
  return (
    <svg viewBox="0 0 640 96" role="img" aria-label="Hodisa juftlari: yuqorida yetakçi, pastda ergaşuvçi" className="h-auto w-full">
      <text x={x0} y={11} fontSize={11} fill="#46526b">{short(edge.leader)} (yetakçi)</text>
      <text x={x0} y={92} fontSize={11} fill="#46526b">{short(edge.follower)}</text>
      <line x1={x0} y1={22} x2={x1} y2={22} stroke="#d9dee7" />
      <line x1={x0} y1={74} x2={x1} y2={74} stroke="#d9dee7" />
      {edge.pairs.map((p, i) => {
        const a = dayX(days, p.leader_day, x0, x1);
        const b = dayX(days, p.follower_day, x0, x1);
        if (a < 0 || b < 0) return null;
        const c = p.direction === "up" ? "#b8302b" : "#0b7f7a";
        return (
          <g key={i}>
            <title>{`${formatDate(p.leader_day)} → ${formatDate(p.follower_day)}: ${p.lag} kun`}</title>
            <line x1={a} y1={22} x2={b} y2={74} stroke={c} strokeOpacity={0.55} strokeWidth={1.5} />
            <circle cx={a} cy={22} r={4.5} fill={c} />
            <rect x={b - 4} y={70} width={8} height={8} fill={c} />
          </g>
        );
      })}
    </svg>
  );
}

function Detail({ edge, days }: { edge: LeaderEdge; days: string[] }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[14px] leading-relaxed">{edge.text}</p>
      <p className="text-[12px] text-ink-faint">
        Qizil: narx ösdi, firuza: narx tuşdi. Doira: yetakçining özgarişi, kvadrat: ergaşuvçining özgarişi. Bir kunda bölgan özgariş ergaşiş hisoblanmaydi.
      </p>
      <Timeline edge={edge} days={days} />
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="text-left text-[12px] text-ink-faint">
              <th scope="col" className="py-1.5 pr-3 font-semibold">Yetakçi</th>
              <th scope="col" className="px-3 py-1.5 font-semibold">Ergaşuvçi</th>
              <th scope="col" className="px-3 py-1.5 font-semibold">Keçikiş</th>
              <th scope="col" className="py-1.5 pl-3 font-semibold">UZEX lotlari</th>
            </tr>
          </thead>
          <tbody>
            {edge.pairs.map((p, i) => (
              <tr key={i} className="border-t border-rule align-top">
                <td className="py-1.5 pr-3">{formatDate(p.leader_day)} ({p.leader_change > 0 ? "+" : "−"}{Math.abs(p.leader_change * 100).toFixed(1).replace(".", ",")}%)</td>
                <td className="px-3 py-1.5">{formatDate(p.follower_day)} ({p.follower_change > 0 ? "+" : "−"}{Math.abs(p.follower_change * 100).toFixed(1).replace(".", ",")}%)</td>
                <td className="px-3 py-1.5">{p.lag} kun</td>
                <td className="py-1.5 pl-3 text-ink-soft">
                  {[...p.leader_lots, ...p.follower_lots].map((l) => `#${l}`).join(" ") || "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function PriceLeaders({ code, span }: { code: string; span: number }) {
  const q = useQuery({ queryKey: ["radar", "leaders", code, span], queryFn: () => api.radar.leaders(code, span) });
  const startCase = useStartCase();
  const [picked, setPicked] = useState<string | null>(null);
  const data: MarketLeaders | undefined = q.data;
  const edges = data?.edges ?? [];
  const edge = edges.find((e) => key(e) === picked) ?? null;
  const top = data?.leaders[0] ?? null;
  return (
    <section className="rounded-[var(--radius-panel)] border border-rule bg-sheet p-5" aria-labelledby="leaders-h">
      <header className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="leaders-h" className="text-[15px] font-semibold">Narx yetakçiligi: kim kimga ergaşadi</h2>
          <p className="mt-0.5 max-w-[60ch] text-[13px] text-ink-soft">
            Bir sotuvçi narxni özgartirgaç, boşqalari bir-ikki kun içida xuddi şu tomonga özgartirsa va bu qayta-qayta takrorlansa, u yetakçi bölişi mumkin.
            Tasodifga qiyoslanadi; kurs taʼsiri çiqarilgan.
          </p>
        </div>
        {top?.id != null && (
          <Button variant="outline" size="sm" onClick={() => startCase.start("seller", String(top.id), ["followers"])}>
            Yetakçini tergov taxtasiga qöyiş
          </Button>
        )}
      </header>
      {q.isLoading && <Spinner className="size-5" />}
      <ErrorNote error={q.error} />
      {data && edges.length === 0 && (
        <p className="text-[14px] text-ink-soft">
          Bu davrda aniq narx yetakçiligi belgisi topilmadi: ergaşiş tasodifdan yetarliça köp emas yoki özgariş soni kam.
        </p>
      )}
      {data && edges.length > 0 && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-3">
            <Graph edges={edges} picked={picked} onPick={(k) => setPicked((p) => (p === k ? null : k))} leader={top?.seller ?? null} />
            <p className="text-[12px] text-ink-faint">Öq yetakçidan ergaşuvçiga yönalgan, qalinligi ergaşiş kuçiga boğliq. Sariq doira: eng köp ergaşuvçili sotuvçi.</p>
            <ul className="flex flex-col gap-1.5">
              {edges.map((e) => (
                <li key={key(e)}>
                  <button
                    type="button"
                    onClick={() => setPicked((p) => (p === key(e) ? null : key(e)))}
                    aria-pressed={key(e) === picked}
                    className={clsx(
                      "w-full rounded-[var(--radius-control)] border px-3 py-2 text-left text-[13px] transition-colors motion-reduce:transition-none",
                      key(e) === picked ? "border-carmine bg-carmine-50" : "border-rule hover:bg-porcelain",
                    )}
                  >
                    <span className="font-semibold">{short(e.leader)}</span> → <span className="font-semibold">{short(e.follower)}</span>
                    <span className="ml-2 text-ink-soft">{e.count} marta, ~{String(e.median_lag).replace(".", ",")} kun, tasodifan {e.expected.toFixed(1).replace(".", ",")}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className={clsx("min-w-0 rounded-[var(--radius-control)] border border-rule p-4", !edge && "grid place-items-center text-[13px] text-ink-faint")}>
            {edge ? <Detail edge={edge} days={data.days} /> : "Qirrani tanlang: hodisa juftlari va sanalari körinadi."}
          </div>
        </div>
      )}
      {data && <p className="mt-4 rounded-[var(--radius-control)] bg-amber-50 px-3 py-2 text-[13px] text-amber">{data.note}</p>}
    </section>
  );
}
