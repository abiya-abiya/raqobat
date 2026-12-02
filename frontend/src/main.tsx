import "@fontsource-variable/onest";
import "@fontsource-variable/literata";
import "./index.css";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { Shell } from "./components/Shell";
import { SelectionProvider } from "./lib/selection";
import { LandingPage } from "./pages/LandingPage";
import { MarketPage } from "./pages/MarketPage";
import { RadarPage } from "./pages/RadarPage";
import { ReplayWallPage } from "./pages/ReplayWallPage";
import { WatchHistoryPage } from "./pages/WatchHistoryPage";
import { DemoReplayPage } from "./pages/DemoReplayPage";
import { SellerPage } from "./pages/SellerPage";
import { CasesPage } from "./pages/CasesPage";
import { StatsPage } from "./pages/StatsPage";
import { WorkbenchPage } from "./pages/WorkbenchPage";

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 5_000, retry: 1, refetchOnWindowFocus: false } },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <SelectionProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route
              element={
                <Shell>
                  <Outlet />
                </Shell>
              }
            >
              <Route path="/radar" element={<RadarPage />} />
              <Route path="/radar/kuzatuv" element={<ReplayWallPage />} />
              <Route path="/radar/kuzatuv/tarix" element={<WatchHistoryPage />} />
              <Route path="/radar/kuzatuv/demo/:code" element={<DemoReplayPage />} />
              <Route path="/radar/bozor/:code" element={<MarketPage />} />
              <Route path="/radar/sotuvchi/:id" element={<SellerPage />} />
              <Route path="/statistika" element={<StatsPage />} />
              <Route path="/tergov" element={<CasesPage />} />
            </Route>
            <Route
              path="/tergov/:id"
              element={
                <Shell full>
                  <WorkbenchPage />
                </Shell>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </SelectionProvider>
      <Toaster
        position="bottom-right"
        toastOptions={{
          style: {
            fontFamily: "var(--font-sans)",
            borderRadius: "var(--radius-panel)",
            border: "1px solid var(--color-rule)",
            color: "var(--color-ink)",
          },
        }}
      />
    </QueryClientProvider>
  </StrictMode>,
);
