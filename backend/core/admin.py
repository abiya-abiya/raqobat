from django.contrib import admin

from . import models as m

admin.site.site_header = "Market Pulse"
admin.site.site_title = "Market Pulse"


class VersionInline(admin.TabularInline):
    model = m.Version
    fields = ("fetched_at", "effective_date", "run_status")
    readonly_fields = ("fetched_at", "run_status")
    extra = 0
    show_change_link = True


@admin.register(m.Document)
class DocumentAdmin(admin.ModelAdmin):
    list_display = ("company", "title", "profile", "synthetic", "created_at")
    list_filter = ("profile", "synthetic")
    search_fields = ("company", "title", "url")
    inlines = [VersionInline]


@admin.register(m.Version)
class VersionAdmin(admin.ModelAdmin):
    list_display = ("document", "fetched_at", "effective_date", "run_status")
    list_filter = ("run_status",)
    readonly_fields = ("content_hash",)


@admin.register(m.Finding)
class FindingAdmin(admin.ModelAdmin):
    list_display = ("id", "version", "category", "severity", "unfair", "decision")
    list_filter = ("decision", "severity", "category", "unfair")
    search_fields = ("rationale", "quote")
