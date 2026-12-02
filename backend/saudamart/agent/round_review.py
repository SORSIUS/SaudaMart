from decimal import Decimal, InvalidOperation


REVIEW_TOPICS = {
    "no_rounds": "opening the first round when a scheme has no rounds",
    "collecting": "collecting outstanding contributions before recording a payout",
    "ready": "recording a payout when all eligible contributions are paid",
    "paid": "recorded payout and locked corrections after payout",
}


def review_round(summary: dict, round_no: int | None) -> dict:
    rounds = summary["rounds"]
    if round_no is None and rounds:
        round_no = rounds[0]["round_no"]
    selected = next((row for row in rounds if row["round_no"] == round_no), None)
    if selected is None:
        return {"status": "no_rounds" if round_no is None else "outside_window", "round_no": round_no}

    paid = selected["paid"]
    participants = selected["participants"]
    try:
        amount = Decimal(str(selected["contribution_amount"]))
    except InvalidOperation as error:
        raise ValueError("Invalid ledger contribution amount") from error
    if type(paid) is not int or type(participants) is not int or not 0 <= paid <= participants or participants == 0:
        raise ValueError("Invalid ledger counts")
    if not amount.is_finite() or amount <= 0 or amount != amount.quantize(Decimal("0.01")):
        raise ValueError("Invalid ledger contribution amount")

    remaining = participants - paid
    status = "paid" if selected["payout_amount"] is not None else "collecting" if remaining else "ready"
    return {
        "status": status,
        "round_no": round_no,
        "due_date": selected["due_date"],
        "currency": summary["currency"],
        "paid": paid,
        "participants": participants,
        "collected": f"{amount * paid:.2f}",
        "outstanding": f"{amount * remaining:.2f}",
        "expected": f"{amount * participants:.2f}",
        "recorded_payout": (
            f"{Decimal(str(selected['payout_amount'])):.2f}" if status == "paid" else None
        ),
    }
