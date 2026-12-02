from django.urls import path

from . import views as v

urlpatterns = [
    path("health", v.HealthView.as_view()),
    path("meta", v.MetaView.as_view()),
    path("profiles", v.ProfilesView.as_view()),
    path("documents", v.DocumentsView.as_view()),
    path("documents/<int:doc_id>", v.DocumentDetailView.as_view()),
    path("documents/<int:doc_id>/versions", v.DocumentVersionsView.as_view()),
    path("documents/<int:doc_id>/refresh", v.DocumentRefreshView.as_view()),
    path("documents/<int:doc_id>/diff", v.DiffView.as_view()),
    path("versions/<int:version_id>", v.VersionDetailView.as_view()),
    path("versions/<int:version_id>/text", v.VersionTextView.as_view()),
    path("versions/<int:version_id>/clauses", v.VersionClausesView.as_view()),
    path("versions/<int:version_id>/analyze", v.AnalyzeView.as_view()),
    path("versions/<int:version_id>/findings", v.FindingsView.as_view()),
    path("versions/<int:version_id>/directive.docx", v.DirectiveView.as_view()),
    path("findings/<int:finding_id>/review", v.ReviewView.as_view()),
    path("findings/<int:finding_id>/laws", v.FindingLawsView.as_view()),
    path("companies/<path:name>", v.CompanyGraphView.as_view()),
    path("laws/<str:law_id>", v.LawView.as_view()),
    path("stats", v.StatsView.as_view()),
    path("sources", v.SourcesView.as_view()),
    path("sources/<int:source_id>", v.SourceDetailView.as_view()),
    path("collections", v.CollectionsView.as_view()),
    path("collections/<int:collection_id>", v.CollectionDetailView.as_view()),
]
