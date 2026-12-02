from django.contrib import admin

from . import models as m


@admin.register(m.Market)
class MarketAdmin(admin.ModelAdmin):
    list_display = ("code", "title", "group", "unit", "auto", "fx_beta")
    list_filter = ("group", "auto")
    search_fields = ("code", "title")


@admin.register(m.Seller)
class SellerAdmin(admin.ModelAdmin):
    list_display = ("name", "region", "synthetic", "simulated")
    list_filter = ("synthetic", "simulated")
    search_fields = ("name",)


@admin.register(m.Signal)
class SignalAdmin(admin.ModelAdmin):
    list_display = ("market", "kind", "start", "end", "score", "severity", "decision", "synthetic")
    list_filter = ("kind", "severity", "decision", "synthetic")


@admin.register(m.CollectorStatus)
class CollectorStatusAdmin(admin.ModelAdmin):
    list_display = ("last_ok_at", "last_error_at", "lots_today", "deals_today")


admin.site.register(m.LotObs)
admin.site.register(m.DealRow)
admin.site.register(m.RetailObs)
admin.site.register(m.Affiliation)
admin.site.register(m.Snapshot)
