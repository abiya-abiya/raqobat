"""Investigation cases: CRUD over a versioned board."""

from __future__ import annotations

from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from . import models as m
from .entities import EXPAND_CAP, RELATIONS, _edge, find, node_id

STATUSES = {k for k, _ in m.CASE_STATUSES}


def case_json(c: m.Case, board: bool = True) -> dict:
    out = {
        "id": c.id,
        "title": c.title,
        "status": c.status,
        "version": c.version,
        "synthetic": c.synthetic,
        "created_at": c.created_at,
        "updated_at": c.updated_at,
        "size": len((c.board or {}).get("nodes", [])),
    }
    if board:
        out["board"] = c.board
    return out


COLUMN = 380  # a seeded relation's cards stand in a column this far from the first card
ROW = 135


def seed_board(f, rels: list) -> dict:
    """The first card, and for each requested relation its cards in a column, tied by strings."""
    root = node_id(f.kind, f.ref)
    nodes = [{"id": root, "kind": f.kind, "ref": f.ref, "x": 0, "y": 0, "pinned": False}]
    strings, seen = [], {root}
    columns = [COLUMN, -COLUMN, 2 * COLUMN, -2 * COLUMN]
    for i, rel in enumerate(r for r in rels if r in RELATIONS[f.kind]):
        found = RELATIONS[f.kind][rel][1](f)[:EXPAND_CAP]
        x = columns[i % len(columns)]
        for j, row in enumerate(found):
            item = row[0]
            nid = node_id(item["kind"], item["ref"])
            if nid not in seen:
                seen.add(nid)
                nodes.append({"id": nid, "kind": item["kind"], "ref": item["ref"], "x": x, "y": round((j - (len(found) - 1) / 2) * ROW), "pinned": False})
            e = _edge(root, row)
            strings.append({"id": f"s:{e['a']}|{e['b']}|{e['label']}", **e})
    return {"nodes": nodes, "strings": strings, "notes": []}


def _valid_board(b) -> bool:
    return isinstance(b, dict) and all(isinstance(b.get(k, []), list) for k in ("nodes", "strings", "notes"))


class CasesView(APIView):
    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        return Response([case_json(c, board=False) for c in m.Case.objects.all()])

    @extend_schema(request=OpenApiTypes.OBJECT, responses=OpenApiTypes.OBJECT)
    def post(self, request):
        kind, ref = str(request.data.get("kind", "")), str(request.data.get("ref", ""))
        f = find(kind, ref)
        if f is None:
            return Response({"detail": "topilmadi"}, status=status.HTTP_404_NOT_FOUND)
        c = m.Case.objects.create(title=f.title[:300], board=seed_board(f, request.data.get("with") or []), synthetic=f.synthetic)
        return Response(case_json(c), status=status.HTTP_201_CREATED)


class CaseView(APIView):
    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request, case_id: int):
        return Response(case_json(get_object_or_404(m.Case, id=case_id)))

    @extend_schema(request=OpenApiTypes.OBJECT, responses=OpenApiTypes.OBJECT)
    def patch(self, request, case_id: int):
        c = get_object_or_404(m.Case, id=case_id)
        d = request.data
        if d.get("version") != c.version:
            return Response({"version": c.version}, status=status.HTTP_409_CONFLICT)
        if "status" in d and d["status"] not in STATUSES:
            return Response({"status": "nomaʼlum holat"}, status=status.HTTP_400_BAD_REQUEST)
        if "board" in d and not _valid_board(d["board"]):
            return Response({"board": "notöğri taxta"}, status=status.HTTP_400_BAD_REQUEST)
        if "title" in d:
            title = str(d["title"]).strip()[:300]
            if title:
                c.title = title
        if "status" in d:
            c.status = d["status"]
        if "board" in d:
            c.board = {k: d["board"].get(k, []) for k in ("nodes", "strings", "notes")}
        # compare-and-set so two tabs saving at once cannot both win
        updated = m.Case.objects.filter(id=c.id, version=c.version).update(
            title=c.title, status=c.status, board=c.board, version=c.version + 1, updated_at=timezone.now()
        )
        if not updated:
            return Response({"version": m.Case.objects.get(id=c.id).version}, status=status.HTTP_409_CONFLICT)
        c.refresh_from_db()
        return Response(case_json(c))

    def delete(self, request, case_id: int):
        get_object_or_404(m.Case, id=case_id).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


KIND_NAMES = {"market": "Bozor", "seller": "Sotuvçi", "signal": "Signal", "law": "Modda", "cartel": "Ehtimoliy kartel"}
OWN_NAMES = {"person": "Şaxs", "address": "Manzil", "document": "Hujjat", "fact": "Fakt"}


def case_memo_parts(c: m.Case) -> dict:
    """The board as the memo needs it: entity cards with facts and flags, strings by card title, own cards, notes."""
    from ziyrak.directive import law_ref_label

    from .entities import FACTS

    board = c.board or {}
    titles, cards, own, names = {}, [], [], []
    for n in board.get("nodes", []):
        if n.get("kind") == "custom":
            title = (n.get("title") or "").strip()
            own.append({"kind": OWN_NAMES.get(n.get("ctype"), "Fakt"), "title": title, "text": (n.get("text") or "").strip()})
            titles[n["id"]] = title or OWN_NAMES.get(n.get("ctype"), "Fakt")
            continue
        f = find(n.get("kind", ""), n.get("ref", ""))
        if f is None:
            titles[n["id"]] = f"{n.get('kind')}:{n.get('ref')} (topilmadi)"
            continue
        _, facts, flags = FACTS[f.kind](f)
        titles[n["id"]] = f.title
        if f.kind == "seller":
            names.append(f.title)
        elif f.kind == "cartel":
            names.extend(x["name"] for x in f.obj[1]["members"])
        cards.append(
            {
                "kind": KIND_NAMES.get(f.kind, f.kind),
                "title": f.title,
                "synthetic": f.synthetic,
                "facts": facts,
                "flags": [{"label": fl["label"], "law": law_ref_label(fl["law_ref"])} for fl in flags],
                "harm": (f.obj.evidence or {}).get("harm") if f.kind == "signal" else None,
            }
        )
    strings = [
        {"a": titles.get(s["a"], s["a"]), "b": titles.get(s["b"], s["b"]), "label": s.get("label", "")}
        for s in board.get("strings", [])
    ]
    notes = [t for t in ((x.get("text") or "").strip() for x in board.get("notes", [])) if t]
    return {"cards": cards, "strings": strings, "own": own, "notes": notes, "names": names}


DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


class CaseMemoView(APIView):
    """The case's memo as DOCX: board facts with sources, strings, the inspector's notes, a short summary."""

    @extend_schema(responses={(200, DOCX_TYPE): OpenApiTypes.BINARY})
    def get(self, request, case_id: int):
        import tempfile
        from pathlib import Path

        from django.http import FileResponse

        from core import services
        from ziyrak.market.case_memo import build_case_memo

        c = get_object_or_404(m.Case, id=case_id)
        parts = case_memo_parts(c)
        prose_cards = [
            {
                "kind": x["kind"],
                "title": x["title"],
                "facts": [f"{f['label']}: {f['value']}" for f in x["facts"][:6]],
                "flags": [f"{fl['label']} ({fl['law']})" for fl in x["flags"]],
            }
            for x in parts["cards"]
        ] + [{"kind": o["kind"], "title": o["title"], "facts": [o["text"]] if o["text"] else [], "flags": []} for o in parts["own"]]
        summary = services.get_llm().case_summary(c.title, prose_cards, parts["strings"], parts["notes"], keep=parts["names"])
        out = Path(tempfile.mkdtemp(prefix="case-")) / "case.docx"
        build_case_memo(
            {"id": c.id, "title": c.title, "status": c.status, "synthetic": c.synthetic},
            parts["cards"], parts["strings"], parts["own"], parts["notes"], summary, out,
        )
        return FileResponse(open(out, "rb"), as_attachment=True, filename=f"tergov-{c.id}.docx", content_type=DOCX_TYPE)
