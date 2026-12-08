"""Public study requests from the Pishem24 auction."""
import re
from datetime import datetime, timedelta, timezone
from html import unescape
from urllib.request import Request, urlopen

SOURCE = "Пишем24"
BASE = "https://pishem24.ru"
MONTHS = "января февраля марта апреля мая июня июля августа сентября октября ноября декабря".split()
MOSCOW = timezone(timedelta(hours=3))
SPECIALTY = re.compile(r"презентаци|оформлени|оформить|схем[а-я]*|черт[её]ж", re.I)


def page(url):
    request = Request(url, headers={"User-Agent": "FinanceHQ-JobFeed/1.0"})
    with urlopen(request, timeout=12) as response:
        return response.read().decode("utf-8")


def plain(value):
    return " ".join(unescape(re.sub(r"<[^>]*>", " ", value)).split())


def field(document, key):
    match = re.search(r"<dt>\s*" + key + r":\s*</dt>\s*<dd[^>]*>(.*?)</dd>", document, re.S)
    return plain(match[1]) if match else ""


def date_value(value, today):
    relative = re.fullmatch(r"(сегодня|вчера) в (\d\d?):(\d\d)", value)
    if relative:
        day = today - timedelta(days=int(relative[1] == "вчера"))
        return datetime(day.year, day.month, day.day, int(relative[2]), int(relative[3]), tzinfo=MOSCOW)
    parts = value.split()
    if len(parts) == 3 and parts[1] in MONTHS:
        return datetime(int(parts[2]), MONTHS.index(parts[1])+1, int(parts[0]), tzinfo=MOSCOW)
    return None


def collect(errors):
    today = datetime.now(MOSCOW).date()
    listing = page(BASE + "/projects")
    paths = dict.fromkeys(re.findall(r'href="(/projects/[\w-]+/[\w-]+/\d+)"', listing))
    if not paths:
        raise ValueError("Лента не распознана")
    rows = []
    for path in list(paths)[:16]:
        try:
            doc = page(BASE + path)
            if not re.search(r'class="pinfo">\s*<div>В аукционе</div>', doc):
                continue
            created = date_value(field(doc, "Создан"), today)
            deadline = date_value(field(doc, "Срок сдачи"), today)
            if not created or not deadline or deadline.date() < today or created.date() < today - timedelta(days=14):
                continue
            title = plain(re.search(r'<h1[^>]*>(.*?)</h1>', doc, re.S)[1])
            description = field(doc, "Описание")
            kind = field(doc, "Тип работы")
            if not SPECIALTY.search(" ".join((title, description, kind))):
                continue
            price = re.search(r'itemprop="price" content="(\d+)"', doc)
            rows.append(dict(id="pishem24-"+path.rsplit("/", 1)[1], source=SOURCE, url=BASE+path,
                             title=title[:220], summary=f"{kind} · Сдать до {deadline:%d.%m.%Y}\n{description[:300]}",
                             publishedAt=created.astimezone(timezone.utc).isoformat(),
                             deadline=deadline.date().isoformat(), budget=int(price[1]) if price else 0,
                             currency="RUB" if price else None, beginnerFriendly=False))
        except (OSError, ValueError, TypeError) as error:
            errors.append(f"{SOURCE} {path.rsplit('/', 1)[1]}: {type(error).__name__}")
    return rows
