/* One market of the synthetic demo archive, opened from the wall in demo mode. */
import { ArrowLeft } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { MarketReplay } from "../components/replay/MarketReplay";

export function DemoReplayPage() {
  const { code = "" } = useParams();
  const [params] = useSearchParams();
  return (
    <div className="flex flex-col gap-4">
      <Link to="/radar/kuzatuv?demo=1" className="inline-flex items-center gap-2 text-[13.5px] font-medium text-ink-soft hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> Demo devorga qaytiş
      </Link>
      <MarketReplay code={code} kun={params.get("kun")} demo />
    </div>
  );
}
