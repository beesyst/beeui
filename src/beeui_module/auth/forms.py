from urllib.parse import parse_qsl

from fastapi import Request


async def read_account_form(request: Request) -> dict[str, str]:
    if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != (
        "application/x-www-form-urlencoded"
    ):
        raise ValueError("Invalid account form")
    raw = bytearray()
    async for chunk in request.stream():
        if len(raw) + len(chunk) > 8192:
            raise ValueError("Account form too large")
        raw.extend(chunk)
    pairs = parse_qsl(
        raw.decode("ascii"),
        keep_blank_values=True,
        strict_parsing=True,
        errors="strict",
        max_num_fields=5,
    )
    fields = dict(pairs)
    if len(fields) != len(pairs):
        raise ValueError("Duplicate account field")
    return fields
