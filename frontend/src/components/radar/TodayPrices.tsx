/* A market with one trading day has no time series yet: a chart would be a single dot. This shows
   what that day does say: each seller's starting price and share of the offered volume. */
import { Link } from "react-router-dom";
import { full } from "../charts/scale";
import { formatDate } from "../../lib/format";
import type { RadarMarketDetail } from "../../lib/types";

const last = (xs: (number | null)[] | undefined) => {
  for (let i = (xs?.length ?? 0) - 1; i >= 0; i--) if (xs![i] !== null) return xs![i];
  return null;
};

export function TodayPrices({ detail }: { detail: RadarMarketDetail }) {
  const index = last(detail.index);
  const rows = [...detail.sellers].sort((a, b) => b.share - a.share);
  const day = detail.days[detail.days.length - 1];
  return (
    <section className="rounded-[var(--radius-panel)] border border-rule bg-sheet">
      <header className="border-b border-rule px-5 py-4">
        <h2 className="text-[15px] font-semibold">Sotuvçilar narxi{day ? `, ${formatDate(day)}` : ""}</h2>
        <p className="mt-0.5 text-[13px] text-ink-soft">
          Birjadagi boşlanğiç narx, söm / {detail.market.unit || "birlik"}. Hozirça bitta savdo kuni bor: grafiklar ikkinçi kundan boşlab çiqadi.
        </p>
      </header>
      <table className="w-full border-collapse text-[14px]">
        <thead>
          <tr className="text-left text-[12px] text-ink-faint">
            <th scope="col" className="py-2.5 pl-5 pr-3 font-semibold">
              Sotuvçi
            </th>
            <th scope="col" className="px-3 py-2.5 text-right font-semibold">
              Narx
            </th>
            <th scope="col" className="py-2.5 pl-3 pr-5 text-right font-semibold">
              Taklif uluşi
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const price = last(detail.price[String(s.id)]);
            const vsIndex = price !== null && index ? price / index - 1 : null;
            return (
              <tr key={s.id} className="border-t border-rule/80">
                <td className="py-2.5 pl-5 pr-3">
                  <Link to={`/radar/sotuvchi/${s.id}`} className="font-medium text-ink hover:text-cobalt hover:underline">
                    {s.name}
                  </Link>
                </td>
                <td className="px-3 py-2.5 text-right tnum">
                  {price !== null && <span className="whitespace-nowrap font-semibold">{full(price)}</span>}
                  {vsIndex !== null && Math.abs(vsIndex) >= 0.005 && (
                    <span className="block whitespace-nowrap text-[12px] text-ink-faint sm:ml-2 sm:inline">
                      {vsIndex > 0 ? "+" : "−"}
                      {Math.abs(Math.round(vsIndex * 100))}% indeksdan
                    </span>
                  )}
                </td>
                <td className="py-2.5 pl-3 pr-5 text-right text-ink-soft tnum">{String(Math.round(s.share * 1000) / 10).replace(".", ",")}%</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {index !== null && (
        <p className="border-t border-rule px-5 py-3 text-[13px] text-ink-soft">
          Bozor indeksi (hajm böyiça örtaça): <span className="font-semibold text-ink tnum">{full(index)}</span> söm
        </p>
      )}
    </section>
  );
}
