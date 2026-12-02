"""Plain records shared by the market radar: exchange lots and deals, retail prices, registry rows."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime


@dataclass(frozen=True)
class Lot:
    """One lot put up for exchange trading: the seller's offer for the day."""

    source: str
    lot_id: str
    product: str
    seller: str
    unit: str
    volume: float  # quantity in one contract, in `unit`
    start_price: float  # start price of one contract, UZS
    contracts: int  # contracts offered today
    warehouse: str
    trade_day: date
    trade_window: str
    observed_at: datetime
    synthetic: bool = False

    @property
    def unit_price(self) -> float:
        """Start price of one `unit` (for example one tonne)."""
        return self.start_price / self.volume if self.volume else self.start_price

    @property
    def offered(self) -> float:
        """Quantity offered today, in `unit`."""
        return self.volume * self.contracts


@dataclass(frozen=True)
class Deal:
    """One concluded exchange deal. UZEX lists the deal total, not the unit price."""

    deal_no: str
    contract_no: str
    product: str
    qty: float
    unit: str
    total: float
    kind: str
    status: str
    day: date
    synthetic: bool = False

    @property
    def price(self) -> float:
        """Price of one `unit`."""
        return self.total / self.qty if self.qty else self.total


@dataclass(frozen=True)
class RetailRow:
    """One retail sale, shaped like a fiscal receipt line."""

    at: datetime
    mxik: str
    seller_tin: str
    seller_name: str
    region: str
    price: float
    qty: float
    synthetic: bool = True


@dataclass(frozen=True)
class RegistryRow:
    """A legal entity as the company registry describes it; ids are opaque, never personal names."""

    tin: str
    name: str
    director_id: str
    founder_ids: tuple[str, ...] = field(default_factory=tuple)
    address_id: str = ""
    synthetic: bool = True
