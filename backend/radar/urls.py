from django.urls import path, re_path

from . import cases, entities, imhof_view, leadership, sessions, views

# market codes may hold a colon (auto:...); suffix routes come before the bare code
urlpatterns = [
    path("overview", views.OverviewView.as_view()),
    path("cases", cases.CasesView.as_view()),
    path("cases/<int:case_id>", cases.CaseView.as_view()),
    path("cases/<int:case_id>/memo.docx", cases.CaseMemoView.as_view()),
    path("search", entities.SearchView.as_view()),
    path("cartels", entities.CartelsView.as_view()),
    path("backfill", views.BackfillView.as_view()),
    re_path(r"^entities/(?P<kind>[a-z]+)/(?P<ref>[^/]+)/expand/(?P<rel>[a-z]+)$", entities.ExpandView.as_view()),
    re_path(r"^entities/(?P<kind>[a-z]+)/(?P<ref>[^/]+)$", entities.EntityView.as_view()),
    path("sessions", sessions.WatchSessionsView.as_view()),
    path("sessions/<int:session_id>", sessions.WatchSessionView.as_view()),
    path("replay/demo", views.DemoReplayWallView.as_view()),
    re_path(r"^replay/demo/(?P<code>[^/]+)$", views.DemoMarketReplayView.as_view()),
    path("replay", views.ReplayWallView.as_view()),
    re_path(r"^replay/(?P<code>[^/]+)$", views.MarketReplayView.as_view()),
    path("stats",views.StatsView.as_view()),
    path("scan", views.ScanView.as_view()),
    path("simulate", views.SimulateView.as_view()),
    path("sellers/<int:seller_id>", views.SellerView.as_view()),
    path("signals/<int:signal_id>/review", views.SignalReviewView.as_view()),
    path("signals/<int:signal_id>/laws", views.SignalLawsView.as_view()),
    re_path(r"^markets/(?P<code>[^/]+)/imhof$", imhof_view.MarketImhofView.as_view()),
    re_path(r"^markets/(?P<code>[^/]+)/affiliations$", views.MarketAffiliationsView.as_view()),
    re_path(r"^markets/(?P<code>[^/]+)/leaders$", leadership.MarketLeadersView.as_view()),
    re_path(r"^markets/(?P<code>[^/]+)/memo\.docx$", views.MemoView.as_view()),
    re_path(r"^markets/(?P<code>[^/]+)/regulated$", views.MarketRegulatedView.as_view()),
    re_path(r"^markets/(?P<code>[^/]+)/summary$", views.MarketSummaryView.as_view()),
    re_path(r"^markets/(?P<code>[^/]+)$", views.MarketView.as_view()),
]
