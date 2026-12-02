/* Page backdrops. Light pages get a slow mesh of brand colour over porcelain with fine grain;
   night bands get a perspective floor that runs toward the horizon. Motion stops for readers who
   prefer reduced motion; the colours stay. Text always sits on calmer surfaces above these. */
import clsx from "clsx";
import { Girih } from "../fx";

export function MeshBackdrop({ fixed, tone = "soft", className }: { fixed?: boolean; tone?: "soft" | "deep"; className?: string }) {
  return (
    <div
      className={clsx("mesh-backdrop pointer-events-none overflow-hidden", fixed ? "fixed inset-0 -z-10" : "absolute inset-0 -z-10", tone === "deep" && "mesh-deep", className)}
      aria-hidden
    >
      <span className="mesh-blob mesh-1" />
      <span className="mesh-blob mesh-2" />
      <span className="mesh-blob mesh-3" />
      <span className="mesh-blob mesh-4" />
      <Girih color="#1f3f8f" opacity={0.045} className="mesh-pattern" />
      <span className="grain" />
    </div>
  );
}

/** A grid floor in perspective, fading into the horizon, for night bands. */
export function NightFloor({ className }: { className?: string }) {
  return (
    <div className={clsx("pointer-events-none absolute inset-x-0 bottom-0 h-[78%] overflow-hidden [perspective:640px]", className)} aria-hidden>
      <div className="night-floor" />
    </div>
  );
}

/** Fine dots under a soft spotlight, for white sections. */
export function DotField({ className }: { className?: string }) {
  return <div className={clsx("dot-field pointer-events-none absolute inset-0 -z-10", className)} aria-hidden />;
}

export function Grain({ className }: { className?: string }) {
  return <span className={clsx("grain", className)} aria-hidden />;
}
