"""Request bodies for the radar API; responses are plain dicts built in views.py."""

from rest_framework import serializers


class RadarReviewSerializer(serializers.Serializer):
    decision = serializers.ChoiceField(choices=["pending", "confirmed", "rejected"])
    note = serializers.CharField(required=False, allow_blank=True, default="", max_length=4000)


class RadarLawRefsSerializer(serializers.Serializer):
    law_refs = serializers.ListField(child=serializers.CharField(max_length=80), allow_empty=True)


class RadarSimulateSerializer(serializers.Serializer):
    market = serializers.CharField(max_length=120)
    members = serializers.IntegerField(required=False, default=4, min_value=3, max_value=8)
    jump = serializers.FloatField(required=False, default=0.14, min_value=0.05, max_value=0.5)
