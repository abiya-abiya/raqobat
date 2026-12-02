"""LLM layer: Claude triage + classify, a response recorder, and offline fakes.

ClaudeLLM
    triage   -> TRIAGE_MODEL (Haiku), 20 clauses per request, low effort
    classify -> ANALYZE_MODEL (Sonnet), one clause per request
Both use structured JSON output (output_config.format) and a cached system
prompt. Every response is saved by Recorder, so a run can be replayed with
ReplayLLM without API calls, and re-running the same request is free.
"""

from __future__ import annotations

import hashlib
import json
import logging
import re
import time
from pathlib import Path
from typing import Protocol

from .models import Clause, LawArticle, Profile
from .text.alifbo import to_new

log = logging.getLogger(__name__)

PROMPT_VERSION = "2026-11-25.2"
TRIAGE_BATCH = 20
LAW_EXCERPT = 1500

# USD per million tokens: input, output, cache read, cache write (5 min).
PRICES = {
    "claude-haiku-5-5": (0.10, 0.50, 0.01, 0.125),
    "claude-sonnet-5-5": (2.00, 10.00, 0.10, 2.50),
}


class LLMError(RuntimeError):
    """The LLM call failed (API error, refusal, missing replay record)."""


def _norm(text: str) -> str:
    return to_new(text).lower()


# ---------------------------------------------------------------- recorder


class Recorder:
    def __init__(self, run_dir: Path):
        self.run_dir = Path(run_dir)

    def _path(self, kind: str, key: str) -> Path:
        return self.run_dir / kind / f"{key}.json"

    def save(self, kind: str, key: str, request: dict, response: dict, usage: dict) -> None:
        p = self._path(kind, key)
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(
            json.dumps(
                {"request": request, "response": response, "usage": usage},
                ensure_ascii=False,
                indent=1,
            ),
            encoding="utf-8",
        )

    def load(self, kind: str, key: str) -> dict | None:
        p = self._path(kind, key)
        if not p.is_file():
            return None
        return json.loads(p.read_text(encoding="utf-8"))


# ---------------------------------------------------------------- prompts

ROLE = (
    "Siz Özbekiston Raqobatni rivojlantiriş va isteʼmolçilar huquqlarini himoya qiliş "
    "qömitasi inspektori uçun yordamçi huquqiy tahlilçisiz. Raqamli platformalar "
    "ofertalari va şartnomalarining bandlarini Özbekiston qonunlariga muvofiqligi "
    "böyiça tekşirasiz. Siz faqat taklif berasiz, yakuniy qarorni inspektor qabul qiladi."
)


def _taxonomy_block(profile: Profile) -> str:
    return (
        f"Hujjat turi: {profile.title} ({profile.name}).\n"
        "Adolatsiz band toifalari (faqat şu kodlardan foydalaning):\n"
        f"{profile.hints.strip()}"
    )


def triage_system(profile: Profile) -> str:
    return (
        f"{ROLE}\n\n{_taxonomy_block(profile)}\n\n"
        "Vazifa: har bir band uçun u yuqoridagi toifalardan biriga tuşişi mumkinmi, "
        "şuni tez baholang. Şubha bölsa suspicious=true qiling va eng yaqin toifani "
        "yozing (keyingi bosqiçda batafsil tekşiriladi). Oddiy texnik, maʼlumot beruvçi "
        "yoki isteʼmolçi foydasiga bölgan bandlar uçun suspicious=false, category=\"none\"."
    )


def classify_system(profile: Profile) -> str:
    return (
        f"{ROLE}\n\n{_taxonomy_block(profile)}\n\n"
        "Qoidalar:\n"
        "1. Bandni faqat foydalanuvçi xabarida berilgan qonun moddalari asosida baholang. "
        "law_refs ga faqat berilgan moddalar id larini yozing (masalan \"consumer:21\"). "
        "Mos modda bölmasa, law_refs böş qolsin.\n"
        "2. category faqat yuqoridagi kodlardan biri yoki \"none\". X_other_violation faqat band berilgan "
        "moddaga aniq zid bölsa va boşqa birorta toifaga tuşmasa tanlanadi.\n"
        "3. quote: band matnidan aynan köçirilgan, eng muhim qism (200 belgigaça). "
        "Matnni özgartirmang.\n"
        "4. severity: high - isteʼmolçi yoki sotuvçi huquqini bevosita buzadi yoki katta "
        "moliyaviy zarar keltiradi; medium - huquqni sezilarli çeklaydi; low - noaniq "
        "yoki kiçik kamçilik. unfair=false bölsa severity=\"none\".\n"
        "5. rationale: özbek tilida (lotin yozuvi), 2-4 gap: band nima uçun adolatsiz "
        "yoki nima uçun muammo yöq, qaysi moddaga zid.\n"
        "6. Band adolatli bölsa unfair=false, category=\"none\". Şubhali, lekin qonunga "
        "zid ekanini isbotlab bölmasa unfair=false deb belgilang."
    )


def triage_schema(profile: Profile) -> dict:
    return {
        "type": "object",
        "properties": {
            "results": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "id": {"type": "string"},
                        "suspicious": {"type": "boolean"},
                        "category": {"type": "string", "enum": [*profile.categories, "none"]},
                    },
                    "required": ["id", "suspicious", "category"],
                    "additionalProperties": False,
                },
            }
        },
        "required": ["results"],
        "additionalProperties": False,
    }


def classify_schema(profile: Profile) -> dict:
    return {
        "type": "object",
        "properties": {
            "unfair": {"type": "boolean"},
            "category": {"type": "string", "enum": [*profile.categories, "none"]},
            "law_refs": {"type": "array", "items": {"type": "string"}},
            "severity": {"type": "string", "enum": ["low", "medium", "high", "none"]},
            "rationale": {"type": "string"},
            "quote": {"type": "string"},
        },
        "required": ["unfair", "category", "law_refs", "severity", "rationale", "quote"],
        "additionalProperties": False,
    }


def triage_user(clauses: list[Clause]) -> str:
    items = [{"id": c.id, "text": c.text} for c in clauses]
    return "Bandlar (JSON):\n" + json.dumps(items, ensure_ascii=False)


def classify_user(clause: Clause, laws: list[LawArticle]) -> str:
    law_lines = []
    for a in laws:
        text = a.text if len(a.text) <= LAW_EXCERPT else a.text[:LAW_EXCERPT] + " …"
        law_lines.append(f"[{a.id}] {a.act} — {a.article}-modda. {a.title}\n{text}")
    return (
        "Qonun moddalari:\n\n" + "\n\n".join(law_lines) + "\n\n"
        f"Tekşiriladigan band ({clause.number or 'raqamsiz'}):\n<band>\n{clause.text}\n</band>"
    )


def _key(*parts: object) -> str:
    blob = json.dumps(parts, ensure_ascii=False, sort_keys=True, default=str)
    return hashlib.sha256(blob.encode("utf-8")).hexdigest()[:24]


def _clean_classify(raw: dict) -> dict:
    out = dict(raw)
    if out.get("category") == "none":
        out["category"] = None
    if out.get("severity") == "none":
        out["severity"] = None
    out.setdefault("law_refs", [])
    return out


# ---------------------------------------------------------------- market prose

PROSE_VERSION = "2026-12-02.1"
BANNED = ("kartel aniqlandi", "aybdor", "jinoyat")

PROSE_SYSTEM = (
    "Sen Raqobat qömitasi inspektori uçun bozor signalini tuşuntirasan. Özbek tilida, 2026-yilgi lotin "
    "alifbosida (Ö, Ğ, Ş, Ç, ʼ) yoz. Faqat berilgan sonlardan foydalan, yangi son yoki fakt qöşma. "
    "Neytral yoz: signal tekşiriş uçun işora, ayblov emas. \"aybdor\", \"jinoyat\", \"kartel aniqlandi\" "
    "kabi sözlarni işlatma. Qonun moddasini faqat berilgan röyxatdan esla."
)
EXPLAIN_SCHEMA = {
    "type": "object",
    "properties": {"text": {"type": "string"}},
    "required": ["text"],
    "additionalProperties": False,
}


def keep_names(text: str, names: list[str]) -> str:
    """Put registered names back the way they are written, after the alphabet conversion changed them."""
    for name in sorted(set(names), key=len, reverse=True):
        moved = to_new(name)
        if moved != name:
            text = text.replace(moved, name)
    return text


def safe_prose(text: str | None, template: str, max_words: int | None = None) -> str:
    """Model prose in the 2026 alphabet, or the template when it is empty, too long or accusatory."""
    out = to_new((text or "").strip())
    if not out:
        return template
    low = out.lower()
    if any(b in low for b in BANNED):
        log.warning("prose fell back to the template: banned wording")
        return template
    if max_words and len(out.split()) > max_words * 1.3:
        return template
    return out


def explain_user(evidence: dict, kind_label: str, laws: list[LawArticle], template: str) -> str:
    law_lines = "\n".join(f"- {a.id}: {a.title}" for a in laws) or "- (yöq)"
    return (
        f"Signal turi: {kind_label}\n"
        f"Dalillar (JSON): {json.dumps(evidence, ensure_ascii=False, sort_keys=True)}\n"
        f"Moddalar:\n{law_lines}\n"
        f"Shablon matn: {template}\n\n"
        "Inspektor uçun köpi bilan 3 gapdan iborat tuşuntiriş yoz: nima kuzatildi, qaysi sonlar, "
        "nimani tekşiriş kerak. JSON: {\"text\": \"...\"}."
    )


def summary_user(market_title: str, signals: list[dict]) -> str:
    rows = "\n".join(
        f"- {s.get('kind_label', s.get('kind'))} {s.get('start')}–{s.get('end')}, ball {s.get('score')}, "
        f"qaror {s.get('decision', 'pending')}: {s.get('explanation', '')}"
        for s in signals
    ) or "- signal yöq"
    return (
        f"Bozor: {market_title}\nSignallar:\n{rows}\n\n"
        "Bozor böyiça hisobot uçun 120 sözdan oşmaydigan xulosa yoz: asosiy belgilar, qaysilari tasdiqlangan, "
        "keyingi tekşiruv qadamlari. JSON: {\"text\": \"...\"}."
    )


def summary_template(market_title: str, signals: list[dict]) -> str:
    if not signals:
        return f"{market_title} bozorida tanlangan davrda signal yöq."
    confirmed = sum(1 for s in signals if s.get("decision") == "confirmed")
    kinds = ", ".join(sorted({str(s.get("kind_label", s.get("kind"))) for s in signals}))
    return (
        f"{market_title} bozorida {len(signals)} ta signal bor ({kinds}); {confirmed} tasi inspektor tomonidan "
        "tasdiqlangan. Har bir signal dalillari va moddalari quyida berilgan; ular tekşiriş uçun işora, ayblov emas."
    )


def case_user(title: str, cards: list[dict], strings: list[dict], notes: list[str]) -> str:
    card_lines = "\n".join(
        f"- {c['kind']}: {c['title']}. Faktlar: {'; '.join(c.get('facts', [])) or 'yöq'}. Belgilar: {'; '.join(c.get('flags', [])) or 'yöq'}"
        for c in cards
    ) or "- karta yöq"
    string_lines = "\n".join(f"- {s['a']} — {s['b']}: {s['label']}" for s in strings) or "- yöq"
    note_lines = "\n".join(f"- {n}" for n in notes) or "- yöq"
    return (
        f"Tergov işi: {title}\nTaxtadagi kartalar:\n{card_lines}\nInspektor tortgan iplar:\n{string_lines}\n"
        f"Inspektor izohlari:\n{note_lines}\n\n"
        "Rahbariyat uçun 150 sözdan oşmaydigan xulosa yoz: nima tekşirilmoqda, qaysi faktlar eng muhim, qaysi "
        "moddalar böyiça belgi bor, keyingi qadamlar. Faqat yuqoridagi faktlardan foydalan. JSON: {\"text\": \"...\"}."
    )


def case_summary_template(title: str, cards: list[dict], strings: list[dict], notes: list[str]) -> str:
    flagged = [c["title"] for c in cards if c.get("flags")]
    out = f"«{title}» işi böyiça taxtada {len(cards)} ta karta, {len(strings)} ta boğlaniş va {len(notes)} ta izoh bor."
    if flagged:
        out += f" Tekşiriş belgisi bor kartalar: {', '.join(flagged[:5])}."
    return out + " Faktlar va manbalar quyida berilgan; ular tekşiriş uçun işora, ayblov emas."


class LLM(Protocol):
    def triage(self, clauses: list[Clause], profile: Profile) -> dict[str, str | None]:
        ...

    def classify(self, clause: Clause, laws: list[LawArticle], profile: Profile) -> dict:
        ...

    def explain_signal(self, evidence: dict, kind_label: str, laws: list[LawArticle], template: str) -> str:
        ...

    def report_summary(self, market_title: str, signals: list[dict]) -> str:
        ...


class _TemplateProse:
    """Market prose for the offline LLMs: the templates, unchanged."""

    def explain_signal(self, evidence: dict, kind_label: str, laws: list[LawArticle], template: str) -> str:
        return template

    def report_summary(self, market_title: str, signals: list[dict]) -> str:
        return summary_template(market_title, signals)

    def case_summary(self, title: str, cards: list[dict], strings: list[dict], notes: list[str], keep: list[str] | None = None) -> str:
        return case_summary_template(title, cards, strings, notes)


# ---------------------------------------------------------------- base


class _PromptLLM:
    """Builds requests; subclasses decide how a request is answered."""

    def __init__(self, triage_model: str, analyze_model: str):
        self.triage_model = triage_model
        self.analyze_model = analyze_model
        self.usage: dict[str, dict[str, int]] = {}

    @property
    def name(self) -> str:
        return self.analyze_model

    def _call(self, kind: str, key: str, request: dict) -> dict:
        raise NotImplementedError

    def triage(self, clauses: list[Clause], profile: Profile) -> dict[str, str | None]:
        out: dict[str, str | None] = {}
        for i in range(0, len(clauses), TRIAGE_BATCH):
            batch = clauses[i : i + TRIAGE_BATCH]
            request = {
                "model": self.triage_model,
                "effort": "low",
                "system": triage_system(profile),
                "user": triage_user(batch),
                "schema": triage_schema(profile),
                "max_tokens": 4000,
            }
            resp = self._call("triage", _key(PROMPT_VERSION, request), request)
            by_id = {r["id"]: r for r in resp.get("results", [])}
            for c in batch:
                r = by_id.get(c.id)
                if r is None:
                    # A clause the model skipped is sent on to classify, to be safe.
                    out[c.id] = profile.categories[0]
                elif r["suspicious"]:
                    cat = r.get("category")
                    out[c.id] = cat if cat in profile.categories else profile.categories[0]
                else:
                    out[c.id] = None
        return out

    def classify(self, clause: Clause, laws: list[LawArticle], profile: Profile) -> dict:
        request = {
            "model": self.analyze_model,
            "effort": "medium",
            "system": classify_system(profile),
            "user": classify_user(clause, laws),
            "schema": classify_schema(profile),
            "max_tokens": 8000,
        }
        return _clean_classify(self._call("classify", _key(PROMPT_VERSION, request), request))

    def explain_signal(self, evidence: dict, kind_label: str, laws: list[LawArticle], template: str) -> str:
        request = {
            "model": self.analyze_model,
            "effort": "low",
            "system": PROSE_SYSTEM,
            "user": explain_user(evidence, kind_label, laws, template),
            "schema": EXPLAIN_SCHEMA,
            "max_tokens": 2000,
        }
        try:
            text = self._call("explain", _key(PROSE_VERSION, request), request).get("text")
        except LLMError as e:
            log.warning("signal prose fell back to the template: %s", e)
            return template
        return safe_prose(text, template)

    def report_summary(self, market_title: str, signals: list[dict]) -> str:
        template = summary_template(market_title, signals)
        request = {
            "model": self.analyze_model,
            "effort": "low",
            "system": PROSE_SYSTEM,
            "user": summary_user(market_title, signals),
            "schema": EXPLAIN_SCHEMA,
            "max_tokens": 3000,
        }
        try:
            text = self._call("summary", _key(PROSE_VERSION, request), request).get("text")
        except LLMError as e:
            log.warning("report summary fell back to the template: %s", e)
            return template
        return safe_prose(text, template, max_words=120)

    def case_summary(self, title: str, cards: list[dict], strings: list[dict], notes: list[str], keep: list[str] | None = None) -> str:
        """`keep`: proper names (companies) that must stay as registered, not moved to the 2026 alphabet."""
        template = case_summary_template(title, cards, strings, notes)
        request = {
            "model": self.analyze_model,
            "effort": "low",
            "system": PROSE_SYSTEM,
            "user": case_user(title, cards, strings, notes),
            "schema": EXPLAIN_SCHEMA,
            "max_tokens": 3000,
        }
        try:
            text = self._call("case", _key(PROSE_VERSION, request), request).get("text")
        except LLMError as e:
            log.warning("case summary fell back to the template: %s", e)
            return template
        return keep_names(safe_prose(text, template, max_words=150), keep or [])

    def stats(self) -> dict:
        total = 0.0
        for model, u in self.usage.items():
            p = PRICES.get(model)
            if not p:
                continue
            total += (
                u.get("input_tokens", 0) * p[0]
                + u.get("output_tokens", 0) * p[1]
                + u.get("cache_read_input_tokens", 0) * p[2]
                + u.get("cache_creation_input_tokens", 0) * p[3]
            ) / 1_000_000
        return {"usage": self.usage, "cost_usd": round(total, 6), "prompt_version": PROMPT_VERSION}

    def _add_usage(self, model: str, usage: dict) -> None:
        acc = self.usage.setdefault(model, {})
        for k, v in usage.items():
            if isinstance(v, int):
                acc[k] = acc.get(k, 0) + v


# ---------------------------------------------------------------- Claude


class ClaudeLLM(_PromptLLM):
    def __init__(self, settings, recorder: Recorder | None = None, client=None):
        super().__init__(settings.triage_model, settings.analyze_model)
        self.recorder = recorder
        self.use_fallback = True
        if client is None:
            import anthropic

            # max_retries=2: the SDK retries 429 / overload / 5xx with backoff, 3 tries total.
            client = anthropic.Anthropic(api_key=settings.anthropic_api_key, max_retries=2)
        self.client = client

    def _call(self, kind: str, key: str, request: dict) -> dict:
        if self.recorder:
            hit = self.recorder.load(kind, key)
            if hit is not None:
                return hit["response"]
        import anthropic

        params = dict(
            model=request["model"],
            max_tokens=request["max_tokens"],
            system=[
                {"type": "text", "text": request["system"], "cache_control": {"type": "ephemeral"}}
            ],
            messages=[{"role": "user", "content": request["user"]}],
            output_config={
                "effort": request["effort"],
                "format": {"type": "json_schema", "schema": request["schema"]},
            },
        )
        try:
            response = None
            if request["model"].startswith("claude-sonnet-5-5") and self.use_fallback:
                # Server-side fallback if a safety classifier declines the request.
                try:
                    response = self.client.beta.messages.create(
                        betas=["server-side-fallback-2026-07-01"], fallbacks="default", **params
                    )
                except anthropic.BadRequestError as e:
                    if "fallback" not in str(e).lower():
                        raise
                    log.warning("server-side fallback rejected, continuing without it: %s", e)
                    self.use_fallback = False
            if response is None:
                response = self.client.messages.create(**params)
        except anthropic.APIError as e:
            raise LLMError(f"{kind}: {type(e).__name__}: {e}") from e

        if response.stop_reason == "refusal":
            raise LLMError(f"{kind}: refused ({getattr(response, 'stop_details', None)})")
        if response.stop_reason == "max_tokens":
            raise LLMError(f"{kind}: output truncated at max_tokens")
        text = next((b.text for b in response.content if b.type == "text"), None)
        if text is None:
            raise LLMError(f"{kind}: no text block in response")
        try:
            data = json.loads(text)
        except json.JSONDecodeError as e:
            raise LLMError(f"{kind}: invalid JSON: {e}") from e

        usage = {
            k: getattr(response.usage, k, 0) or 0
            for k in (
                "input_tokens",
                "output_tokens",
                "cache_read_input_tokens",
                "cache_creation_input_tokens",
            )
        }
        self._add_usage(response.model or request["model"], usage)
        if self.recorder:
            self.recorder.save(kind, key, request, data, dict(usage, model=response.model))
        return data


class ReplayLLM(_PromptLLM):
    """Answers only from recorded responses; never calls the API."""

    def __init__(self, run_dir: Path, triage_model: str | None = None, analyze_model: str | None = None):
        from .config import ANALYZE_MODEL, TRIAGE_MODEL

        super().__init__(triage_model or TRIAGE_MODEL, analyze_model or ANALYZE_MODEL)
        self.recorder = Recorder(run_dir)

    def _call(self, kind: str, key: str, request: dict) -> dict:
        hit = self.recorder.load(kind, key)
        if hit is None:
            raise LLMError(f"no recorded {kind} response for key {key}")
        usage = hit.get("usage", {})
        self._add_usage(usage.get("model") or request.get("model", ""), usage)
        return hit["response"]


# ---------------------------------------------------------------- offline fakes


class FakeLLM(_TemplateProse):
    """Test double: rules map a substring of the clause to a classify result."""

    name = "fake"

    def __init__(self, rules: dict[str, dict], fail_on_classify_call: int | None = None):
        self.rules = {_norm(k): v for k, v in rules.items()}
        self.fail_on = fail_on_classify_call
        self.calls = 0

    def _match(self, text: str) -> dict | None:
        t = _norm(text)
        return next((r for k, r in self.rules.items() if k in t), None)

    def triage(self, clauses: list[Clause], profile: Profile) -> dict[str, str | None]:
        out = {}
        for c in clauses:
            r = self._match(c.text)
            out[c.id] = (r.get("category") or profile.categories[0]) if r else None
        return out

    def classify(self, clause: Clause, laws: list[LawArticle], profile: Profile) -> dict:
        self.calls += 1
        if self.fail_on is not None and self.calls == self.fail_on:
            raise LLMError("simulated rate limit")
        r = self._match(clause.text)
        if r is None:
            return {"unfair": False, "category": None, "law_refs": [], "severity": None,
                    "rationale": "", "quote": ""}
        return dict(r)

    def stats(self) -> dict:
        return {"usage": {}, "cost_usd": 0.0, "prompt_version": "fake"}


_SENTENCE = re.compile(r"[^.!?;\n]+[.!?;]?")


class KeywordLLM(_TemplateProse):
    """Rule-based stand-in used for the demo (no API key) and as the benchmark baseline.

    A clause is flagged when it contains one of the profile's keywords for a
    category; the law refs are the category's anchor articles.
    """

    name = "keyword-baseline"

    def _hit(self, text: str, profile: Profile) -> tuple[str, str] | None:
        t = _norm(text)
        for cat in profile.categories:
            for kw in profile.keywords.get(cat, []):
                if _norm(kw) in t:
                    return cat, kw
        return None

    def triage(self, clauses: list[Clause], profile: Profile) -> dict[str, str | None]:
        return {c.id: (h[0] if (h := self._hit(c.text, profile)) else None) for c in clauses}

    def classify(self, clause: Clause, laws: list[LawArticle], profile: Profile) -> dict:
        hit = self._hit(clause.text, profile)
        if hit is None:
            return {"unfair": False, "category": None, "law_refs": [], "severity": None,
                    "rationale": "", "quote": ""}
        cat, kw = hit
        quote = next(
            (s.strip() for s in _SENTENCE.findall(clause.text) if _norm(kw) in _norm(s)),
            clause.text[:200],
        )
        from .profiles import CATEGORY_LABELS

        allowed = {a.id for a in laws}
        refs = [r for r in profile.anchors.get(cat, []) if r in allowed][:2]
        return {
            "unfair": True,
            "category": cat,
            "law_refs": refs,
            "severity": "medium",
            "rationale": (
                f"Bandda «{kw}» iborasi bor. Bu «{CATEGORY_LABELS.get(cat, cat)}» toifasiga "
                "xos şart. Kalit söz qoidasi asosida topildi, inspektor tekşirişi kerak."
            ),
            "quote": quote[:300],
        }

    def stats(self) -> dict:
        return {"usage": {}, "cost_usd": 0.0, "prompt_version": "keywords"}


# ---------------------------------------------------------------- Gemini


KEY_REST_SECONDS = 60
BUSY_REST_SECONDS = 300  # a model answering 5xx ("high demand") is skipped longer than a key at its quota
REQUEST_TIMEOUT_MS = 20_000
# key fingerprint -> monotonic time until which a failed key is tried only after the others.
# Module level, because the app builds a new GeminiLLM for every request.
_key_cooldown: dict[str, float] = {}


def _fingerprint(key: str) -> str:
    return hashlib.sha256(key.encode()).hexdigest()[:12]


class GeminiLLM(_PromptLLM):
    """Same prompts and JSON schemas on Google's Gemini API (google-genai SDK, models.generate_content).

    With several keys (GEMINI_API_KEY, then GEMINI_API_KEY_ZAXIRA) a request that fails on one key, an HTTP 429
    included, is sent again with the next. When the model fails on every key (503 "high demand" is common), the
    same goes for the fallback models (gemini_fallback_models). A failed key and model pair rests for
    KEY_REST_SECONDS: until then the others go first, so a quota limit costs one wasted call, not one per request."""

    def __init__(self, settings, recorder: Recorder | None = None, client=None, clients: list | None = None):
        super().__init__(settings.gemini_model, settings.gemini_model)
        self.recorder = recorder
        self.fallback_models = tuple(getattr(settings, "gemini_fallback_models", ()) or ())
        keys = list(getattr(settings, "gemini_keys", ()) or [settings.gemini_api_key])
        if clients is None and client is not None:
            clients = [client]
        if clients is None:
            from google import genai

            clients = [genai.Client(api_key=k, http_options={"timeout": REQUEST_TIMEOUT_MS, "api_version": "v1beta"}) for k in keys]
        names = [_fingerprint(k) for k in keys] if len(keys) == len(clients) else [f"client-{id(c)}" for c in clients]
        self._slots = list(zip(names, clients))
        self.client = clients[0]

    def _generate(self, kind: str, request: dict, config: dict):
        """Try each model on each key, resting pairs last; the first answer wins. Returns (response, model)."""
        models = list(dict.fromkeys([request["model"], *self.fallback_models]))
        now = time.monotonic()
        pairs = [(m, i) for m in models for i in range(len(self._slots))]
        resting = [_key_cooldown.get(f"{self._slots[i][0]}:{m}", 0) > now for m, i in pairs]
        tries = [p for _, p in sorted(zip(resting, pairs), key=lambda t: t[0])]  # stable: order kept within each group
        last: Exception | None = None
        for n, (model, i) in enumerate(tries):
            name, client = self._slots[i]
            try:
                response = client.models.generate_content(model=model, contents=request["user"], config=config)
            except Exception as e:  # the SDK raises its own error tree; any failure moves on
                last = e
                code = getattr(e, "code", None) or getattr(e, "status_code", None)
                rest = BUSY_REST_SECONDS if isinstance(code, int) and code >= 500 else KEY_REST_SECONDS
                _key_cooldown[f"{name}:{model}"] = time.monotonic() + rest
                if n + 1 < len(tries):
                    log.warning("Gemini %s on key %d failed (%s %s), trying the next", model, i + 1, type(e).__name__, code or "")
                continue
            _key_cooldown.pop(f"{name}:{model}", None)
            return response, model
        raise LLMError(f"{kind}: {type(last).__name__}: {last}") from last

    def _call(self, kind: str, key: str, request: dict) -> dict:
        if self.recorder:
            hit = self.recorder.load(kind, key)
            if hit is not None:
                return hit["response"]
        config = {
            "system_instruction": request["system"],
            "response_mime_type": "application/json",
            "response_json_schema": request["schema"],
            "max_output_tokens": request["max_tokens"],
        }
        response, model = self._generate(kind, request, config)
        text = getattr(response, "text", None)
        if not text:
            raise LLMError(f"{kind}: empty Gemini response")
        try:
            data = json.loads(text)
        except json.JSONDecodeError as e:
            raise LLMError(f"{kind}: invalid JSON: {e}") from e
        meta = getattr(response, "usage_metadata", None)
        usage = {
            "input_tokens": getattr(meta, "prompt_token_count", 0) or 0,
            "output_tokens": (getattr(meta, "candidates_token_count", 0) or 0) + (getattr(meta, "thoughts_token_count", 0) or 0),
        }
        self._add_usage(model, usage)
        if self.recorder:
            self.recorder.save(kind, key, request, data, dict(usage, model=model))
        return data


def get_llm(settings, run_dir: Path | None = None):
    """The LLM for the app. ZIYRAK_LLM: auto (Claude, then Gemini, then rules), claude, gemini or keyword.
    Fake mode and a missing key always give the rule-based KeywordLLM."""
    mode = getattr(settings, "llm", "auto")
    cache = Recorder(run_dir or settings.path(settings.runs_dir) / "cache")
    if settings.fake_llm or mode == "keyword":
        return KeywordLLM()
    if mode in ("auto", "claude") and settings.anthropic_api_key:
        return ClaudeLLM(settings, cache)
    if mode in ("auto", "gemini") and getattr(settings, "gemini_keys", None):
        return GeminiLLM(settings, cache)
    return KeywordLLM()
