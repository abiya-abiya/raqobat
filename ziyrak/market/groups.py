"""Groups of persons (competition law, art. 10): sellers joined by a shared director, founder or address."""

from __future__ import annotations

from collections.abc import Iterable

from .schema import RegistryRow


def affiliation_groups(registry: Iterable[RegistryRow]) -> dict[str, str]:
    """Seller name -> group id, for sellers linked to at least one other seller; union-find over shared ids."""
    rows = list(registry)
    parent = {r.name: r.name for r in rows}

    def find(x: str) -> str:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    owner: dict[str, str] = {}
    for r in rows:
        keys = [f"d:{r.director_id}"] if r.director_id else []
        keys += [f"f:{f}" for f in r.founder_ids]
        keys += [f"a:{r.address_id}"] if r.address_id else []
        for k in keys:
            if k in owner:
                a, b = find(owner[k]), find(r.name)
                if a != b:
                    parent[b] = a
            else:
                owner[k] = r.name
    members: dict[str, list[str]] = {}
    for name in parent:
        members.setdefault(find(name), []).append(name)
    out: dict[str, str] = {}
    for n, (_, names) in enumerate(sorted((root, sorted(v)) for root, v in members.items() if len(v) >= 2), 1):
        for name in names:
            out[name] = f"g{n}"
    return out
