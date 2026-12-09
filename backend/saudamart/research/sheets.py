"""Parse bounded, structured supplier offers. Each offer is one retrievable chunk."""

import base64
import csv
import io
import re
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, Field, model_validator
from pypdf import PdfReader

MAX_FILE = 512 * 1024
CODE = r"^[A-Z0-9][A-Z0-9._-]{0,39}$"
NAME = r"^[\w][\w .&()/'-]{0,89}$"
COLUMNS = (
    "product_code", "product", "supplier", "packs_per_carton", "carton_price_pkr",
    "minimum_paid_cartons", "buy_cartons", "free_cartons", "available_cartons", "delivery_pkr",
)
Positive = Annotated[int, Field(ge=1, le=10000)]
Promotion = Annotated[int, Field(ge=0, le=10000)]


class SupplierOffer(BaseModel):
    product_code: str = Field(pattern=CODE)
    product: str = Field(max_length=90, pattern=NAME)
    supplier: str = Field(max_length=90, pattern=NAME)
    packs_per_carton: Positive
    carton_price_minor: int = Field(gt=0, le=9999999999)
    minimum_paid_cartons: Positive
    buy_cartons: Promotion
    free_cartons: Promotion
    available_cartons: int = Field(ge=0, le=1000000)
    delivery_minor: int = Field(ge=0, le=9999999999)
    source: str = Field(pattern=r"^(Row|Page) [1-9][0-9]{0,3}$")

    @model_validator(mode="after")
    def complete_promotion(self):
        if bool(self.buy_cartons) != bool(self.free_cartons):
            raise ValueError("Both promotion quantities are required.")
        return self

    def embedding_text(self):
        return f"{self.product_code} {self.product} supplier {self.supplier}"


def paisa(amount: str) -> int:
    if not re.fullmatch(r"[0-9]{1,8}(\.[0-9]{1,2})?", amount):
        raise ValueError("Enter a PKR amount with up to two decimals.")
    return int(Decimal(amount) * 100)


def _offer(fields, source):
    row = dict(zip(COLUMNS, (str(value).strip() for value in fields), strict=True))
    row["product_code"] = row["product_code"].upper()
    row["carton_price_minor"] = paisa(row.pop("carton_price_pkr"))
    row["delivery_minor"] = paisa(row.pop("delivery_pkr"))
    for key in ("packs_per_carton", "minimum_paid_cartons", "buy_cartons", "free_cartons", "available_cartons"):
        if not re.fullmatch(r"[0-9]{1,7}", row[key]):
            raise ValueError("Offer quantities must be whole numbers.")
    return SupplierOffer(source=source, **row)


def _csv_rows(content: bytes):
    reader = csv.reader(io.StringIO(content.decode("utf-8-sig")), strict=True)
    if tuple(next(reader, ())) != COLUMNS:
        raise ValueError("CSV header does not match the template.")
    for fields in reader:
        if fields:
            yield fields, f"Row {reader.line_num}"


def _pdf_rows(content: bytes):
    if not content.startswith(b"%PDF-"):
        raise ValueError("Invalid PDF.")
    pdf = PdfReader(io.BytesIO(content), strict=True)
    if pdf.is_encrypted or len(pdf.pages) > 12:
        raise ValueError("PDF must be unencrypted and at most 12 pages.")
    for number, page in enumerate(pdf.pages, 1):
        text = page.extract_text(extraction_mode="layout")
        if len(text) > 30000:
            raise ValueError("PDF text exceeds the per-page limit.")
        for line in text.splitlines():
            if line.strip().startswith("OFFER|"):
                yield line.strip().split("|")[1:], f"Page {number}"


def parse_sheet(name: str, payload: str) -> list[SupplierOffer]:
    content = base64.b64decode(payload, validate=True)
    if not 0 < len(content) <= MAX_FILE:
        raise ValueError("Price sheet must be 512 KiB or smaller.")
    lower = name.lower()
    if lower.endswith(".csv"):
        rows = _csv_rows(content)
    elif lower.endswith(".pdf"):
        rows = _pdf_rows(content)
    else:
        raise ValueError("Use a CSV or text PDF.")
    offers = []
    seen = set()
    for fields, source in rows:
        offer = _offer(fields, source)
        if offer.product_code in seen or len(offers) >= 100:
            raise ValueError("Use one row per product code and at most 100 offers per sheet.")
        seen.add(offer.product_code)
        offers.append(offer)
    if not offers:
        raise ValueError("No structured supplier offers found.")
    return offers
