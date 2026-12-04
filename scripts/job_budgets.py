"""Read explicit prices in their original currency without performing conversion."""
import re

SYMBOLS = {"RUB": "₽", "UAH": "₴", "EUR": "€", "USD": "USD"}
UNITS = {"₽": "RUB", "руб": "RUB", "rub": "RUB", "грн": "UAH", "₴": "UAH",
         "uah": "UAH", "$": "USD", "usd": "USD", "€": "EUR", "eur": "EUR"}
AMOUNT = r"\d+(?:[ \u00a0\u202f]\d{3})*(?:[.,]\d{1,2})?"
PRICES = re.compile(
    rf"(?P<value>{AMOUNT})\s*(?P<unit>₽|руб|rub|грн|₴|uah|usd|\$|eur|€)"
    rf"|(?P<prefix>[$€₴₽])\s*(?P<prefixed_value>{AMOUNT})", re.I
)


def prices(text):
    for match in PRICES.finditer(text):
        raw = match["value"] or match["prefixed_value"]
        value = float(re.sub(r"\s", "", raw).replace(",", "."))
        if value > 0:
            yield (int(value) if value.is_integer() else value,
                   UNITS[(match["unit"] or match["prefix"]).casefold()])


def currency_for(job):
    currency = job.get("currency")
    if currency in SYMBOLS:
        return currency
    text = f"{job.get('title', '')} {job.get('summary', '')}"
    codes = {code for amount, code in prices(text) if amount == job.get("budget")}
    return codes.pop() if len(codes) == 1 else None
