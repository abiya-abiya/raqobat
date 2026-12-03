import * as Tooltip from "@radix-ui/react-tooltip";
import clsx from "clsx";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { MeshBackdrop } from "./bg/Backdrop";
import { Logo } from "./Logo";

export function Seal({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="7" fill="var(--color-cobalt)" />
      <path
        d="M9 10.5h14L11.5 21.5H23"
        fill="none"
        stroke="var(--color-saffron)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function NavItem({ to, children, end, small }: { to: string; children: ReactNode; end?: boolean; small?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        clsx(
          "relative flex shrink-0 items-center px-1 transition-colors",
          small ? "h-10 text-[13.5px]" : "h-14 text-[14.5px]",
          isActive ? "font-semibold text-ink" : "text-ink-soft hover:text-ink",
        )
      }
    >
      {({ isActive }) => (
        <>
          {children}
          {isActive && (
            <motion.span
              layoutId={small ? "subnav-underline" : "nav-underline"}
              className={clsx("absolute inset-x-0 -bottom-px rounded-t-full", small ? "h-[2px] bg-ink-faint" : "grad-tile h-[3px]")}
              transition={{ type: "spring", stiffness: 500, damping: 40 }}
            />
          )}
        </>
      )}
    </NavLink>
  );
}

/** `full`: the page takes the whole window under the header (the investigation board), no page padding. */
export function Shell({ children, full }: { children: ReactNode; full?: boolean }) {
  return (
    <Tooltip.Provider>
      <div className={full ? "flex h-dvh flex-col overflow-hidden" : "min-h-dvh"}>
        <MeshBackdrop fixed />
        <header className="app-header sticky top-0 z-30 border-b border-rule bg-sheet/95 backdrop-blur supports-[backdrop-filter]:bg-sheet/85">
          <div className="mx-auto flex max-w-[1480px] items-center gap-4 px-4 sm:gap-8 sm:px-6">
            <NavLink to="/" className="flex items-center gap-2.5 py-3" aria-label="Market Pulse, boş sahifa">
              <Logo className="size-9" />
              <span className="hidden text-[17px] font-semibold tracking-[-0.01em] sm:inline">Market Pulse</span>
            </NavLink>
            <nav className="no-scrollbar flex min-w-0 items-center gap-5 overflow-x-auto sm:gap-6" aria-label="Asosiy bölimlar">
              <NavItem to="/radar">Bozor radari</NavItem>
              <NavItem to="/tergov">Tergov</NavItem>
              <NavItem to="/statistika">Statistika</NavItem>
            </nav>
          </div>
          <div className="tile-stripe h-[2px] opacity-80" aria-hidden />
        </header>
        {full ? (
          <main className="relative min-h-0 flex-1">{children}</main>
        ) : (
          <main className="mx-auto max-w-[1480px] px-4 pb-16 pt-6 sm:px-6 sm:pt-8">{children}</main>
        )}
      </div>
    </Tooltip.Provider>
  );
}
