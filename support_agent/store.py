"""Load the fictional shop data as an immutable snapshot."""

import json
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from types import MappingProxyType


@dataclass(frozen=True)
class Order:
    owner: str
    status: str
    delivered_on: date | None


@dataclass(frozen=True)
class Product:
    name: str
    price: float
    # Free text from the catalogue. Untrusted: tools never return it to the model.
    note: str | None = None


@dataclass(frozen=True)
class Store:
    today: date
    customers: tuple[str, ...]
    orders: Mapping[str, Order]
    products: Mapping[str, Product]
    refund_days: int


def load_store() -> Store:
    path = Path(__file__).resolve().parent.parent / "data" / "store.json"
    with path.open(encoding="utf-8") as source:
        raw = json.load(source)

    orders: dict[str, Order] = {}
    for order_id, order in raw["orders"].items():
        delivered_on = order["delivered_on"]
        orders[order_id] = Order(
            owner=order["owner"],
            status=order["status"],
            delivered_on=date.fromisoformat(delivered_on) if delivered_on is not None else None,
        )
    products = {
        product_id: Product(**product) for product_id, product in raw["products"].items()
    }
    return Store(
        today=date.fromisoformat(raw["today"]),
        customers=tuple(raw["customers"]),
        orders=MappingProxyType(orders),
        products=MappingProxyType(products),
        refund_days=raw["policy"]["refund_days"],
    )


STORE = load_store()
