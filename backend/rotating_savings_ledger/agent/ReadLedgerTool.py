READ_LEDGER_TOOL = {
    "type": "function",
    "function": {
        "name": "read_ledger_summary",
        "description": "Read totals and payment counts for the selected scheme's latest 12 rounds.",
        "parameters": {"type": "object", "properties": {}, "additionalProperties": False},
    },
}

REVIEW_ROUND_TOOL = {
    "type": "function",
    "function": {
        "name": "review_round",
        "description": (
            "Calculate the selected round's contribution totals and payout readiness, "
            "then retrieve relevant passages from the savings committee operating guide. "
            "Omit round_no or use null for the latest round, or pass the explicitly requested round number."
        ),
        "parameters": {
            "type": "object",
            "properties": {"round_no": {"type": ["integer", "null"], "minimum": 1}},
            "additionalProperties": False,
        },
    },
}
