/* The right pane: everything known about the selected card, each fact with where it comes from,
   the signs that need a look (with their article), and the ways to grow the board from here. */
import clsx from "clsx";
import { ExternalLink, GitBranchPlus, Loader2, MousePointerClick, Pin, PinOff, Scale, Spline, StickyNote, Trash2, TriangleAlert } from "lucide-react";
import { Link } from "react-router-dom";
import type { BoardNode, CustomType } from "../../lib/types";
import { Button, Spinner } from "../ui";
import { CUSTOM_HINT, CUSTOM_LABEL, KIND_LABEL } from "./labels";
import { isMissing, useEntity } from "./useEntity";

export function InspectorCard({
  node,
  busy,
  onExpand,
  onAddLaw,
  onRemove,
  onTogglePin,
}: {
  node: BoardNode;
  busy: string | null;
  onExpand: (rel: string) => void;
  onAddLaw: (lawRef: string) => void;
  onRemove: () => void;
  onTogglePin: () => void;
}) {
  const q = useEntity(node.kind, node.ref);
  if (q.isPending) return <Spinner className="m-6 size-5" />;
  if (q.isError)
    return (
      <div className="p-5">
        <p className="text-[14px] font-semibold">{isMissing(q.error) ? `${KIND_LABEL[node.kind]} topilmadi` : "Maʼlumot yuklanmadi"}</p>
        <p className="mt-1 text-[13px] text-ink-soft">
          {isMissing(q.error)
            ? "Bu yozuv bazada endi yöq, masalan simulyatsiya tozalangan. Kartani taxtadan olib taşlaş mumkin."
            : "Server javob bermadi. Birozdan keyin qayta urinib köring."}
        </p>
        <Button variant="danger" size="sm" className="mt-3" icon={<Trash2 className="size-4" aria-hidden />} onClick={onRemove}>
          Taxtadan olib taşlaş
        </Button>
      </div>
    );
  const e = q.data;
  return (
    <div className="flex flex-col gap-5 p-5">
      <header>
        <p className="text-[11.5px] font-semibold uppercase tracking-wide text-ink-faint">
          {KIND_LABEL[e.kind]}
          {e.synthetic && <span className="ml-2 rounded-full border border-rule px-1.5 normal-case tracking-normal">sintetik</span>}
        </p>
        <h2 className="mt-1 font-serif text-[21px] font-semibold leading-tight">{e.title}</h2>
        {e.subtitle && <p className="mt-0.5 text-[13px] text-ink-soft">{e.subtitle}</p>}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {e.link && (
            <Link to={e.link}>
              <Button size="sm" variant="outline" icon={<ExternalLink className="size-3.5" aria-hidden />}>
                Radarda oçiş
              </Button>
            </Link>
          )}
          <Button
            size="sm"
            variant="ghost"
            onClick={onTogglePin}
            icon={node.pinned ? <PinOff className="size-3.5" aria-hidden /> : <Pin className="size-3.5" aria-hidden />}
          >
            {node.pinned ? "Böşatiş" : "Qotiriş"}
          </Button>
          <Button size="sm" variant="ghost" onClick={onRemove} icon={<Trash2 className="size-3.5" aria-hidden />}>
            Olib taşlaş
          </Button>
        </div>
      </header>

      {e.flags.length > 0 && (
        <section aria-label="Belgilar" className="rounded-[10px] border border-carmine/25 bg-carmine-50/60 p-3">
          <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-carmine">
            <TriangleAlert className="size-4" aria-hidden />
            {e.kind === "signal" ? "Tegişli moddalar" : "Tekşiriş kerak bölgan belgilar"}
          </p>
          <ul className="mt-2 flex flex-col gap-2">
            {e.flags.map((f) => (
              <li key={f.label + f.law_ref} className="text-[13px] leading-snug">
                {e.kind !== "signal" && <span className="block font-medium text-ink">{f.label}</span>}
                <button
                  type="button"
                  onClick={() => onAddLaw(f.law_ref)}
                  className="mt-0.5 inline-flex items-center gap-1 text-left text-[12.5px] font-medium text-cobalt hover:underline"
                  title="Moddani taxtaga qöşiş"
                >
                  <Scale className="size-3.5 shrink-0" aria-hidden />
                  {e.kind === "signal" ? f.label : "Modda kartasini taxtaga qöşiş"}
                </button>
              </li>
            ))}
          </ul>
          {e.kind !== "signal" && (
            <p className="mt-2 text-[11.5px] text-ink-faint">Belgi buzilişni isbotlamaydi: bu tekşiriş uçun sabab.</p>
          )}
        </section>
      )}

      {e.expand.length > 0 && (
        <section aria-label="Kengaytiriş">
          <h3 className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-soft">
            <GitBranchPlus className="size-4" aria-hidden /> Taxtaga qöşiş
          </h3>
          <div className="mt-2 flex flex-col gap-1.5">
            {e.expand.map((x) => (
              <button
                key={x.rel}
                type="button"
                disabled={x.count === 0 || busy !== null}
                onClick={() => onExpand(x.rel)}
                className={clsx(
                  "flex h-9 items-center gap-2 rounded-[var(--radius-ctl)] border px-3 text-left text-[13.5px] font-medium transition-colors",
                  x.count === 0 ? "border-rule text-ink-faint" : "border-rule-strong hover:border-cobalt hover:bg-cobalt/5",
                )}
              >
                {busy === x.rel ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Spline className="size-3.5 text-cobalt" aria-hidden />}
                <span className="flex-1">{x.label}</span>
                <span className="rounded-full bg-porcelain px-2 text-[12px] font-semibold text-ink-soft tnum">{x.count}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section aria-label="Faktlar">
        <h3 className="text-[12.5px] font-semibold text-ink-soft">Faktlar</h3>
        <dl className="mt-2 divide-y divide-rule">
          {e.facts.map((f) => (
            <div key={f.label} className="py-2">
              <dt className="text-[12px] text-ink-faint">{f.label}</dt>
              <dd className={clsx("text-[14px] font-medium leading-snug", f.tone === "red" && "text-carmine")}>{f.value}</dd>
              {f.source && <dd className="mt-0.5 text-[11.5px] leading-snug text-ink-faint">Manba: {f.source}</dd>}
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}

export function InspectorHelp({ note }: { note?: boolean }) {
  const steps: [React.ReactNode, string][] = [
    [<MousePointerClick key="a" className="size-4" aria-hidden />, "Taxtadagi kartani bosing: uning faktlari va manbalari şu yerda çiqadi."],
    [<GitBranchPlus key="b" className="size-4" aria-hidden />, "«Taxtaga qöşiş» bilan bozordagi sotuvçilarni, sotuvçining boşqa bozorlarini, signallar va moddalarni oçing."],
    [<Spline key="c" className="size-4" aria-hidden />, "Kartaning sariq «+» nuqtasidan boşqa kartaga ip torting va ip nimani bildirişini yozing."],
    [<StickyNote key="d" className="size-4" aria-hidden />, "Şubhalaringizni izoh qöğoziga yozing. Hammasi öz-özidan saqlanadi."],
  ];
  return (
    <div className="p-5">
      <p className="text-[14px] font-semibold">{note ? "Izoh tanlangan" : "Karta tanlanmagan"}</p>
      <ol className="mt-3 flex flex-col gap-3">
        {steps.map(([icon, text], i) => (
          <li key={i} className="flex gap-2.5 text-[13px] leading-snug text-ink-soft">
            <span className="mt-0.5 text-cobalt">{icon}</span>
            {text}
          </li>
        ))}
      </ol>
      <p className="mt-4 text-[12.5px] text-ink-faint">
        Qidiruv: <kbd className="rounded border border-rule-strong px-1 font-sans text-[11.5px]">Ctrl</kbd> +{" "}
        <kbd className="rounded border border-rule-strong px-1 font-sans text-[11.5px]">K</kbd>
      </p>
    </div>
  );
}

/** The right pane for an own card: its type, name and text, written by the inspector. */
export function CustomEditor({
  node,
  onChange,
  onRemove,
  onTogglePin,
}: {
  node: BoardNode;
  onChange: (patch: Partial<{ title: string; text: string; ctype: CustomType }>) => void;
  onRemove: () => void;
  onTogglePin: () => void;
}) {
  const ctype = node.ctype ?? "fact";
  return (
    <div className="flex flex-col gap-4 p-5">
      <p className="text-[11.5px] font-semibold uppercase tracking-wide text-ink-faint">Öz kartam</p>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Karta turi">
        {(Object.keys(CUSTOM_LABEL) as CustomType[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => onChange({ ctype: t })}
            aria-pressed={t === ctype}
            className={clsx(
              "rounded-full border px-3 py-1 text-[13px] font-medium",
              t === ctype ? "border-cobalt bg-cobalt text-white" : "border-rule-strong hover:border-ink-faint",
            )}
          >
            {CUSTOM_LABEL[t]}
          </button>
        ))}
      </div>
      <label className="flex flex-col gap-1 text-[12.5px] font-semibold text-ink-soft">
        Nomi
        <input
          autoFocus={!node.title}
          value={node.title ?? ""}
          onChange={(e) => onChange({ title: e.target.value })}
          placeholder={`Masalan: ${CUSTOM_HINT[ctype]}`}
          className="h-10 rounded-[var(--radius-ctl)] border border-rule-strong bg-sheet px-3 text-[14.5px] font-medium text-ink outline-none focus:border-cobalt"
        />
      </label>
      <label className="flex flex-col gap-1 text-[12.5px] font-semibold text-ink-soft">
        Tafsilot
        <textarea
          value={node.text ?? ""}
          onChange={(e) => onChange({ text: e.target.value })}
          rows={5}
          placeholder="Nimani bildiradi, qayerdan maʼlum bölgan"
          className="resize-y rounded-[var(--radius-ctl)] border border-rule-strong bg-sheet px-3 py-2 text-[14px] text-ink outline-none focus:border-cobalt"
        />
      </label>
      <p className="text-[12px] text-ink-faint">Kartani boşqa kartalarga sariq «+» dan ip tortib ulang.</p>
      <div className="flex flex-wrap gap-1.5">
        <Button
          size="sm"
          variant="ghost"
          onClick={onTogglePin}
          icon={node.pinned ? <PinOff className="size-3.5" aria-hidden /> : <Pin className="size-3.5" aria-hidden />}
        >
          {node.pinned ? "Böşatiş" : "Qotiriş"}
        </Button>
        <Button size="sm" variant="ghost" onClick={onRemove} icon={<Trash2 className="size-3.5" aria-hidden />}>
          Olib taşlaş
        </Button>
      </div>
    </div>
  );
}
