"""REST API (under /api/) for the dashboard and for Fair Tech integration."""

from __future__ import annotations

import json
import tempfile
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

from django.conf import settings as dj_settings
from django.db.models import Count, F, OuterRef, Q, Subquery
from django.http import FileResponse, Http404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from ziyrak.diff import check_notice, diff_versions
from ziyrak.directive import build_directive, law_ref_label
from ziyrak.ingest.fetch import fetch_text
from ziyrak.ingest.files import SUPPORTED, extract_text
from ziyrak.profiles import CATEGORY_LABELS, LAW_LABELS, list_profiles, load_profile

from . import library
from . import models as m
from . import services

DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
UPLOAD_DIR = dj_settings.ROOT_DIR / "data" / "uploads"


# ------------------------------------------------------------ serializers


class DocumentCreateSerializer(serializers.Serializer):
    company = serializers.CharField(max_length=200)
    title = serializers.CharField(max_length=300)
    profile = serializers.CharField()
    url = serializers.URLField(required=False, allow_blank=True)
    file = serializers.FileField(required=False)
    synthetic = serializers.BooleanField(required=False, default=False)
    effective_date = serializers.DateField(required=False, allow_null=True)
    collection = serializers.IntegerField(required=False, allow_null=True)

    def validate_collection(self, value):
        if value is not None and not m.Collection.objects.filter(id=value).exists():
            raise serializers.ValidationError("unknown collection")
        return value

    def validate_profile(self, value):
        if value not in list_profiles():
            raise serializers.ValidationError("unknown profile")
        return value


class VersionCreateSerializer(serializers.Serializer):
    text = serializers.CharField(trim_whitespace=False)
    effective_date = serializers.DateField(required=False, allow_null=True)


class ReviewSerializer(serializers.Serializer):
    decision = serializers.ChoiceField(choices=["pending", "confirmed", "rejected"])
    note = serializers.CharField(required=False, allow_blank=True, default="")


# ------------------------------------------------------------ helpers


def _titles(codes) -> dict[str, str]:
    return dict(m.LegalSource.objects.filter(code__in=set(codes)).values_list("code", "title"))


def _law_json(law_id: str, titles: dict[str, str] | None = None) -> dict:
    code = law_id.partition(":")[0]
    titles = titles if titles is not None else _titles([code])
    a = services.law_by_id(law_id)
    if a is None:
        return {"id": law_id, "label": law_ref_label(law_id, titles), "title": "", "source": "", "excerpt": ""}
    return {
        "id": a.id,
        "label": law_ref_label(a.id, titles),
        "law": a.law,
        "law_title": LAW_LABELS.get(a.law) or titles.get(a.law, a.law),
        "article": a.article,
        "title": a.title,
        "source": a.source,
        "act": a.act,
        "excerpt": a.text[:800],
    }


def _finding_json(f: m.Finding, titles: dict[str, str] | None = None) -> dict:
    c = f.clause
    return {
        "id": f.id,
        "version_id": f.version_id,
        "clause_id": f.clause_id,
        "clause": {"id": c.id, "number": c.number, "text": c.text, "position": c.position},
        "unfair": f.unfair,
        "category": f.category,
        "category_label": CATEGORY_LABELS.get(f.category or "", ""),
        "law_refs": f.law_refs,
        "laws": [_law_json(r, titles) for r in f.law_refs],
        "severity": f.severity,
        "rationale": f.rationale,
        "quote": f.quote,
        "model": f.model,
        "decision": f.decision,
        "note": f.note,
        "created_at": f.created_at,
        "reviewed_at": f.reviewed_at,
    }


def _version_json(v: m.Version, first_seen=None) -> dict:
    n_clauses = v.clauses.count()
    n_done = v.clauses.filter(analyzed=True).count()
    agg = v.findings.aggregate(
        n_unfair=Count("id", filter=Q(unfair=True)),
        n_high=Count("id", filter=Q(unfair=True, severity="high")),
        n_confirmed=Count("id", filter=Q(unfair=True, decision="confirmed")),
        n_rejected=Count("id", filter=Q(unfair=True, decision="rejected")),
    )
    counts = {k.removeprefix("n_"): val for k, val in agg.items()}
    seen = (first_seen or v.fetched_at).date()
    return {
        "id": v.id,
        "doc_id": v.document_id,
        "fetched_at": v.fetched_at,
        "effective_date": v.effective_date,
        "content_hash": v.content_hash[:12],
        "length": len(v.text),
        "run_status": "running" if services.is_running(v.id) else v.run_status,
        "run_info": v.run_info,
        "progress": {"clauses": n_clauses, "analyzed": n_done},
        "findings": counts,
        "notice": check_notice(seen, v.effective_date),
    }


def _document_json(d: m.Document) -> dict:
    latest = d.versions.order_by("-fetched_at", "-id").first()
    return {
        "id": d.id,
        "company": d.company,
        "title": d.title,
        "profile": d.profile,
        "profile_title": load_profile(d.profile).title if d.profile in list_profiles() else d.profile,
        "url": d.url,
        "synthetic": d.synthetic,
        "collection": {"id": d.collection_id, "name": d.collection.name} if d.collection_id else None,
        "created_at": d.created_at,
        "n_versions": d.versions.count(),
        "latest_version": _version_json(latest) if latest else None,
    }


def _get(model, pk):
    try:
        return model.objects.get(pk=pk)
    except model.DoesNotExist as e:
        raise Http404 from e


# ------------------------------------------------------------ views


class HealthView(APIView):
    def get(self, request):
        return Response({"status": "ok"})


class MetaView(APIView):
    def get(self, request):
        return Response(
            {
                "llm": services.llm_mode(),
                "categories": [{"code": k, "label": v} for k, v in CATEGORY_LABELS.items()],
                "laws": [{"code": k, "label": v} for k, v in LAW_LABELS.items()],
                "n_articles": (library.ensure_builtin(), m.SourceArticle.objects.count())[1],
            }
        )


class ProfilesView(APIView):
    def get(self, request):
        out = []
        for name in list_profiles():
            p = load_profile(name)
            out.append(
                {
                    "name": p.name,
                    "title": p.title,
                    "categories": [{"code": c, "label": CATEGORY_LABELS.get(c, c)} for c in p.categories],
                    "laws": p.laws,
                }
            )
        return Response(out)


class DocumentsView(APIView):
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        docs = m.Document.objects.all().order_by("-created_at")
        return Response([_document_json(d) for d in docs])

    @extend_schema(request=DocumentCreateSerializer)
    def post(self, request):
        s = DocumentCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        data = s.validated_data
        url, upload = data.get("url") or None, data.get("file")
        if bool(url) == bool(upload):
            return Response(
                {"detail": "URL yoki faylning faqat bittasini körsating."},
                status=status.HTTP_422_UNPROCESSABLE_ENTITY,
            )
        try:
            text = fetch_text(url) if url else _extract_upload(upload)
        except ValueError as e:
            return Response({"detail": str(e)}, status=status.HTTP_422_UNPROCESSABLE_ENTITY)
        except Exception as e:  # network or parser failure
            return Response({"detail": f"Matnni olib bölmadi: {e}"}, status=status.HTTP_502_BAD_GATEWAY)
        if len(text.strip()) < 20:
            return Response({"detail": "Hujjatdan matn topilmadi."}, status=status.HTTP_422_UNPROCESSABLE_ENTITY)
        store = services.get_store()
        doc_id = store.add_document(data["company"], data["title"], data["profile"], url, data["synthetic"])
        collection_id = data.get("collection") or library.default_collection().id
        m.Document.objects.filter(id=doc_id).update(collection_id=collection_id)
        vid, created = store.add_version(doc_id, text, datetime.now(timezone.utc), data.get("effective_date"))
        return Response({"doc_id": doc_id, "version_id": vid, "created": created}, status=status.HTTP_201_CREATED)


def _extract_upload(upload) -> str:
    ext = Path(upload.name).suffix.lower()
    if ext not in SUPPORTED:
        raise ValueError(f"Bu fayl turi qöllab-quvvatlanmaydi: {ext}")
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=UPLOAD_DIR, suffix=ext, delete=False) as tmp:
        for chunk in upload.chunks():
            tmp.write(chunk)
        path = Path(tmp.name)
    return extract_text(path)


class DocumentDetailView(APIView):
    def get(self, request, doc_id: int):
        return Response(_document_json(_get(m.Document, doc_id)))

    def delete(self, request, doc_id: int):
        _get(m.Document, doc_id).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class DocumentVersionsView(APIView):
    def get(self, request, doc_id: int):
        doc = _get(m.Document, doc_id)
        versions = list(doc.versions.order_by("fetched_at", "id"))
        return Response([_version_json(v) for v in versions])

    @extend_schema(request=VersionCreateSerializer)
    def post(self, request, doc_id: int):
        """Add a version from text (used by the watcher and by manual paste)."""
        _get(m.Document, doc_id)
        s = VersionCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        vid, created = services.get_store().add_version(
            doc_id, s.validated_data["text"], datetime.now(timezone.utc), s.validated_data.get("effective_date")
        )
        code = status.HTTP_201_CREATED if created else status.HTTP_200_OK
        return Response({"version_id": vid, "created": created}, status=code)


class DocumentRefreshView(APIView):
    def post(self, request, doc_id: int):
        doc = _get(m.Document, doc_id)
        if not doc.url:
            return Response({"detail": "Hujjatda URL yöq."}, status=status.HTTP_422_UNPROCESSABLE_ENTITY)
        try:
            text = fetch_text(doc.url)
        except Exception as e:
            return Response({"detail": f"Yuklab bölmadi: {e}"}, status=status.HTTP_502_BAD_GATEWAY)
        vid, created = services.get_store().add_version(doc.id, text, datetime.now(timezone.utc))
        return Response({"version_id": vid, "created": created})


class DiffView(APIView):
    @extend_schema(parameters=[OpenApiParameter("from_id", int), OpenApiParameter("to_id", int)])
    def get(self, request, doc_id: int):
        doc = _get(m.Document, doc_id)
        try:
            a = doc.versions.get(id=int(request.query_params["from_id"]))
            b = doc.versions.get(id=int(request.query_params["to_id"]))
        except (KeyError, ValueError, m.Version.DoesNotExist) as e:
            raise Http404 from e
        items = diff_versions(a.text, b.text)
        return Response(
            {
                "from": _version_json(a),
                "to": _version_json(b, first_seen=b.fetched_at),
                "items": items,
                "summary": dict(Counter(i["op"] for i in items)),
            }
        )


class VersionDetailView(APIView):
    def get(self, request, version_id: int):
        v = _get(m.Version, version_id)
        out = _version_json(v)
        d = v.document
        out["document"] = {
            "id": d.id,
            "company": d.company,
            "title": d.title,
            "profile": d.profile,
            "url": d.url,
            "collection": {"id": d.collection_id, "name": d.collection.name} if d.collection_id else None,
        }
        return Response(out)


class VersionTextView(APIView):
    def get(self, request, version_id: int):
        v = _get(m.Version, version_id)
        return Response({"id": v.id, "text": v.text})


class VersionClausesView(APIView):
    def get(self, request, version_id: int):
        v = _get(m.Version, version_id)
        return Response(
            [{"id": c.id, "number": c.number, "text": c.text, "analyzed": c.analyzed} for c in v.clauses.all()]
        )


class AnalyzeView(APIView):
    @extend_schema(parameters=[OpenApiParameter("sync", bool)])
    def post(self, request, version_id: int):
        v = _get(m.Version, version_id)
        profile = v.document.profile
        collection = v.document.collection or library.default_collection()
        if not collection.sources.exists():
            return Response(
                {"detail": "Kolleksiyada huquqiy manba yöq. Avval kolleksiyaga qonun qöşing."},
                status=status.HTTP_422_UNPROCESSABLE_ENTITY,
            )
        if request.query_params.get("sync") in ("1", "true"):
            services.run_analysis(v.id, profile, collection.id)
            v.refresh_from_db()
            findings = m.Finding.objects.filter(version=v).select_related("clause")
            return Response({"status": v.run_status, "findings": [_finding_json(f) for f in findings]})
        started = services.start_analysis(v.id, profile, collection.id)
        return Response({"status": "running", "started": started}, status=status.HTTP_202_ACCEPTED)


class FindingsView(APIView):
    def get(self, request, version_id: int):
        _get(m.Version, version_id)
        rows = m.Finding.objects.filter(version_id=version_id).select_related("clause")
        return Response([_finding_json(f) for f in rows])


class ReviewView(APIView):
    @extend_schema(request=ReviewSerializer)
    def post(self, request, finding_id: int):
        f = _get(m.Finding, finding_id)
        s = ReviewSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        services.get_store().review(f.id, s.validated_data["decision"], s.validated_data.get("note", ""))
        f.refresh_from_db()
        return Response(_finding_json(f))


class DirectiveView(APIView):
    def get(self, request, version_id: int):
        v = _get(m.Version, version_id)
        store = services.get_store()
        doc = {"company": v.document.company, "title": v.document.title, "url": v.document.url}
        out = Path(tempfile.mkdtemp()) / f"korsatma-{v.id}.docx"
        findings = store.findings(v.id)
        titles = _titles(r.partition(":")[0] for f in findings for r in f.law_refs)
        build_directive(doc, {"fetched_at": v.fetched_at}, findings, out, titles)
        return FileResponse(open(out, "rb"), as_attachment=True, filename=out.name, content_type=DOCX_TYPE)


class LawView(APIView):
    def get(self, request, law_id: str):
        library.ensure_builtin()
        a = services.law_by_id(law_id)
        if a is None:
            raise Http404
        out = _law_json(a.id)
        out["text"] = a.text
        return Response(out)


def _latest_version_ids() -> list[int]:
    """The newest version of every document, so a clause kept across edits is counted once."""
    latest = (
        m.Version.objects.filter(document=OuterRef("document"))
        .order_by("-fetched_at", "-id")
        .values("id")[:1]
    )
    return list(
        m.Version.objects.annotate(newest=Subquery(latest)).filter(id=F("newest")).values_list("id", flat=True)
    )


def _notice_violations() -> int:
    """Changed editions announced less than 15 days before they take effect.

    The first edition of a document is not a change, so it never counts.
    """
    count = 0
    seen: set[int] = set()
    rows = m.Version.objects.order_by("document_id", "fetched_at", "id").values_list(
        "document_id", "fetched_at", "effective_date"
    )
    for doc_id, fetched, eff in rows:
        first = doc_id not in seen
        seen.add(doc_id)
        if not first and eff is not None and check_notice(fetched.date(), eff)["ok"] is False:
            count += 1
    return count


class StatsView(APIView):
    def get(self, request):
        latest = _latest_version_ids()
        current = m.Finding.objects.filter(version_id__in=latest)
        unfair = current.filter(unfair=True).exclude(decision="rejected")
        by_cat = dict(unfair.values_list("category").annotate(n=Count("id")).values_list("category", "n"))
        by_company = dict(
            unfair.values_list("version__document__company").annotate(n=Count("id"))
            .values_list("version__document__company", "n")
        )
        by_sev = dict(unfair.values_list("severity").annotate(n=Count("id")).values_list("severity", "n"))
        by_dec = dict(
            current.filter(unfair=True).values_list("decision").annotate(n=Count("id"))
            .values_list("decision", "n")
        )
        bench_path = dj_settings.ROOT_DIR / "docs" / "benchmark.json"
        bench = json.loads(bench_path.read_text(encoding="utf-8")) if bench_path.exists() else None
        return Response(
            {
                "totals": {
                    "documents": m.Document.objects.count(),
                    "versions": m.Version.objects.count(),
                    "clauses": m.Clause.objects.filter(version_id__in=latest).count(),
                    "unfair": unfair.count(),
                    "notice_violations": _notice_violations(),
                },
                "by_category": by_cat,
                "by_company": by_company,
                "by_severity": by_sev,
                "by_decision": by_dec,
                "category_labels": CATEGORY_LABELS,
                "benchmark": bench,
            }
        )


# ------------------------------------------------------------ legal sources


def _source_json(src: m.LegalSource, n_articles: int | None = None) -> dict:
    return {
        "id": src.id,
        "code": src.code,
        "title": src.title,
        "act": src.act,
        "kind": src.kind,
        "url": src.url,
        "n_articles": n_articles if n_articles is not None else src.articles.count(),
        "n_collections": src.collections.count(),
        "created_at": src.created_at,
    }


class SourceCreateSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=300)
    code = serializers.CharField(max_length=40, required=False, allow_blank=True)
    url = serializers.URLField(required=False, allow_blank=True)
    file = serializers.FileField(required=False)
    text = serializers.CharField(required=False, allow_blank=True, trim_whitespace=False)


class SourcesView(APIView):
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        library.ensure_builtin()
        rows = m.LegalSource.objects.annotate(n=Count("articles"))
        return Response([_source_json(s, s.n) for s in rows])

    @extend_schema(request=SourceCreateSerializer)
    def post(self, request):
        ser = SourceCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data
        given = [k for k in ("url", "file", "text") if d.get(k)]
        if len(given) != 1:
            return Response(
                {"detail": "Havola, fayl yoki matndan faqat bittasini körsating."},
                status=status.HTTP_422_UNPROCESSABLE_ENTITY,
            )
        try:
            if d.get("file"):
                upload = d["file"]
                ext = Path(upload.name).suffix.lower()
                if ext not in SUPPORTED:
                    raise ValueError(f"Bu fayl turi qöllab-quvvatlanmaydi: {ext}")
                UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
                with tempfile.NamedTemporaryFile(dir=UPLOAD_DIR, suffix=ext, delete=False) as tmp:
                    for chunk in upload.chunks():
                        tmp.write(chunk)
                src, created = library.create_source(d["title"], path=Path(tmp.name), code=d.get("code") or None)
            else:
                src, created = library.create_source(
                    d["title"], url=d.get("url") or None, text=d.get("text") or None, code=d.get("code") or None
                )
        except ValueError as e:
            return Response({"detail": str(e)}, status=status.HTTP_422_UNPROCESSABLE_ENTITY)
        except Exception as e:  # network or parser failure
            return Response({"detail": f"Manbani yuklab bölmadi: {e}"}, status=status.HTTP_502_BAD_GATEWAY)
        return Response(_source_json(src), status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class SourceDetailView(APIView):
    def get(self, request, source_id: int):
        src = _get(m.LegalSource, source_id)
        out = _source_json(src)
        out["articles"] = [
            {"id": f"{src.code}:{a.article}", "article": a.article, "title": a.title, "excerpt": a.text[:400]}
            for a in src.articles.all()
        ]
        out["collections"] = [{"id": c.id, "name": c.name} for c in src.collections.all()]
        return Response(out)

    def delete(self, request, source_id: int):
        src = _get(m.LegalSource, source_id)
        if src.kind == "builtin":
            return Response({"detail": "Asosiy qonunni öçirib bölmaydi."}, status=status.HTTP_409_CONFLICT)
        src.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


# ------------------------------------------------------------ collections


class CollectionSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=200)
    description = serializers.CharField(required=False, allow_blank=True)
    color = serializers.CharField(required=False, max_length=20)
    source_ids = serializers.ListField(child=serializers.IntegerField(), required=False)

    def validate_source_ids(self, ids):
        found = set(m.LegalSource.objects.filter(id__in=ids).values_list("id", flat=True))
        missing = set(ids) - found
        if missing:
            raise serializers.ValidationError(f"unknown sources: {sorted(missing)}")
        return ids


def _collection_json(c: m.Collection, detail: bool = False) -> dict:
    sources = list(c.sources.annotate(n=Count("articles")))
    out = {
        "id": c.id,
        "name": c.name,
        "description": c.description,
        "color": c.color,
        "created_at": c.created_at,
        "updated_at": c.updated_at,
        "n_sources": len(sources),
        "n_articles": sum(s.n for s in sources),
        "n_documents": c.documents.count(),
        "sources": [_source_json(s, s.n) for s in sources],
    }
    if detail:
        out["documents"] = [_document_json(d) for d in c.documents.all().order_by("company")]
    return out


class CollectionsView(APIView):
    def get(self, request):
        library.default_collection()
        return Response([_collection_json(c) for c in m.Collection.objects.all()])

    @extend_schema(request=CollectionSerializer)
    def post(self, request):
        ser = CollectionSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data
        col = m.Collection.objects.create(name=d["name"], description=d.get("description", ""), color=d.get("color") or "cobalt")
        col.sources.set(d.get("source_ids", []))
        return Response(_collection_json(col, detail=True), status=status.HTTP_201_CREATED)


class CollectionDetailView(APIView):
    def get(self, request, collection_id: int):
        return Response(_collection_json(_get(m.Collection, collection_id), detail=True))

    @extend_schema(request=CollectionSerializer)
    def patch(self, request, collection_id: int):
        col = _get(m.Collection, collection_id)
        ser = CollectionSerializer(data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data
        for field in ("name", "description", "color"):
            if field in d:
                setattr(col, field, d[field])
        col.save()
        if "source_ids" in d:
            col.sources.set(d["source_ids"])
        return Response(_collection_json(col, detail=True))

    def delete(self, request, collection_id: int):
        _get(m.Collection, collection_id).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


# ------------------------------------------------------------ inspector desk


class LawRefsSerializer(serializers.Serializer):
    law_refs = serializers.ListField(child=serializers.CharField(max_length=80), allow_empty=True)


class FindingLawsView(APIView):
    """Replace the articles a finding cites (the inspector cuts or draws strings on the board)."""

    @extend_schema(request=LawRefsSerializer)
    def post(self, request, finding_id: int):
        f = _get(m.Finding, finding_id)
        ser = LawRefsSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        refs = list(dict.fromkeys(ser.validated_data["law_refs"]))
        library.ensure_builtin()
        unknown = [r for r in refs if library.article(r) is None]
        if unknown:
            return Response({"detail": f"Bunday modda yöq: {', '.join(unknown)}"}, status=status.HTTP_400_BAD_REQUEST)
        f.law_refs = refs
        f.save(update_fields=["law_refs"])
        f.refresh_from_db()
        return Response(_finding_json(f))


class CompanyGraphView(APIView):
    """A company's documents with the findings of their latest versions, for the company board."""

    def get(self, request, name: str):
        docs = list(m.Document.objects.filter(company=name).order_by("title"))
        if not docs:
            raise Http404
        out = []
        for d in docs:
            v = d.versions.order_by("-fetched_at", "-id").first()
            findings = (
                [_finding_json(f) for f in m.Finding.objects.filter(version=v).select_related("clause")] if v else []
            )
            out.append(
                {
                    "id": d.id,
                    "title": d.title,
                    "profile": d.profile,
                    "profile_title": load_profile(d.profile).title if d.profile in list_profiles() else d.profile,
                    "collection": {"id": d.collection_id, "name": d.collection.name} if d.collection_id else None,
                    "version_id": v.id if v else None,
                    "fetched_at": v.fetched_at if v else None,
                    "findings": findings,
                }
            )
        return Response({"company": name, "documents": out})
