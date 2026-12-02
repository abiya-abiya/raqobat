from django.conf import settings
from django.contrib import admin
from django.http import HttpResponse
from django.urls import include, path, re_path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView


def spa(request, *args, **kwargs):
    """Serve the built React app; client-side routes fall back to index.html."""
    index = settings.FRONTEND_DIST / "index.html"
    if not index.exists():
        return HttpResponse(
            "Frontend is not built. Run `npm run build` in frontend/, or use `npm run dev`.",
            content_type="text/plain",
            status=503,
        )
    return HttpResponse(index.read_text(encoding="utf-8"))


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema")),
    path("api/radar/", include("radar.urls")),
    path("api/", include("core.urls")),
    re_path(r"^(?!api/|admin/|static/|assets/).*$", spa),
]
