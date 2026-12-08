#!/usr/bin/env python3
"""Send only newly discovered freelance jobs to a Telegram chat."""
import html
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from datetime import datetime
from study_jobs import SOURCE as STUDY_SOURCE, MOSCOW
from job_budgets import SYMBOLS, currency_for

FEED = Path("jobs-feed.json")
STATE = Path("notification-state.json")
MAX_PER_RUN = 5

def read_json(path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return default

TOPICS = {
    "сайты": r"\b(?:сайт|лендинг|landing|wordpress|tilda|тильд|верстк|вёрстк|интернет-магазин)",
    "боты": r"\b(?:бот|чат-бот|mini app|мини.?апп)",
}
DEFAULT_FILTER = {"topics": [], "minimum": 0, "unknown": True}
FILTER_HELP = (
    "Фильтр рассылки: /filter сайты,боты 10000 да\n"
    "Темы: сайты, боты, учёба или все. Затем минимум в ₽ и да/нет для заказов без известного бюджета в ₽.\n"
    "Сброс: /filter все 0 да"
)
APP_URL = "https://markpabg0-png.github.io/finansovy-shtab/"

def telegram_api(token, method, params):
    req = urllib.request.Request(
        f"https://api.telegram.org/bot{token}/{method}",
        data=json.dumps(params).encode(), headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=25) as response:
        payload = json.load(response)
    if not payload.get("ok"):
        raise RuntimeError(f"Telegram API rejected {method}")
    return payload["result"]

def telegram_send(token, chat_id, text, keyboard=None):
    params = {"chat_id": chat_id, "text": text, "parse_mode": "HTML",
              "disable_web_page_preview": True}
    if keyboard:
        params["reply_markup"] = {"inline_keyboard": keyboard}
    return telegram_api(token, "sendMessage", params)

def parse_filter(args):
    topic_text, amount, unknown = args.casefold().rsplit(maxsplit=2)
    topics = [] if topic_text == "все" else list(dict.fromkeys(t.strip() for t in topic_text.split(",")))
    if any(t not in TOPICS and t != "учёба" for t in topics) or not re.fullmatch(r"[0-9]{1,9}", amount) or unknown not in {"да", "нет"}:
        raise ValueError("invalid filter")
    return {"topics": topics, "minimum": int(amount), "unknown": unknown == "да"}

def matches(job, settings):
    text = f"{job.get('title', '')} {job.get('summary', '')}"
    study = job.get("source") == STUDY_SOURCE
    if study and job.get("deadline", "") < datetime.now(MOSCOW).date().isoformat():
        return False
    if settings["topics"] and not any((study if t == "учёба" else re.search(TOPICS[t], text, re.I)) for t in settings["topics"]):
        return False
    budget = job.get("budget") or 0
    currency = currency_for(job)
    if budget and (currency == "RUB" or settings["minimum"] == 0):
        return budget >= settings["minimum"]
    return settings["unknown"]

def read_commands(token, chat_id, state):
    try:
        updates = telegram_api(token, "getUpdates", {"offset": state.get("offset", 0), "timeout": 0})
    except urllib.error.HTTPError as error:
        if error.code == 409:
            print("Telegram updates unavailable (conflict). Using saved filters.")
            return
        raise
    for update in updates:
        msg = update.get("message", {})
        chat = msg.get("chat", {})
        parts = (msg.get("text") or "").strip().split(maxsplit=1)
        if str(chat.get("id")) == chat_id and chat.get("type") == "private" and parts:
            command = parts[0].split("@")[0]
            action = parts[1] if command == "/start" and len(parts) == 2 else command.lstrip("/")
            if action in {"prayer_on", "prayer_off", "prayer_test"}:
                from prayer_bot import handle
                handle(token, chat_id, action)
            elif command in {"/filter", "/filters", "/start"}:
                reply = FILTER_HELP
                if command == "/filter" and len(parts) == 2:
                    try:
                        state["filters"] = parse_filter(parts[1])
                        reply = "Фильтр сохранён."
                    except ValueError:
                        reply = "Не удалось разобрать команду.\n" + FILTER_HELP
                f = state.get("filters", DEFAULT_FILTER)
                topics = ", ".join(f["topics"]) or "все"
                unknown = "да" if f["unknown"] else "нет"
                telegram_send(token, chat_id, f"{reply}\nСейчас: {topics} · от {f['minimum']} ₽ · без бюджета: {unknown}")
        state["offset"] = update["update_id"] + 1

def budget_line(job):
    if not job.get("budget"):
        return "💰 Бюджет не указан"
    unit = SYMBOLS.get(currency_for(job), "(валюта не указана)")
    return f"💰 Бюджет: <b>{html.escape(str(job['budget']))} {unit}</b>"


def send_test_notification():
    token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    chat_id = os.environ.get("TELEGRAM_CHAT_ID", "").strip()
    if not token or not chat_id:
        raise RuntimeError("Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in GitHub Actions secrets.")
    test = read_json(Path("test-notification.json"), {})
    title = html.escape((test.get("title") or "Тестовый заказ")[:180])
    summary = html.escape((test.get("summary") or "").strip()[:420])
    message = (
        "🧪 <b>ТЕСТ УВЕДОМЛЕНИЙ — это не реальный заказ</b>\n\n"
        f"<b>{title}</b>\n"
        "📌 Источник: Тест системы\n"
        f"{budget_line(test)}\n"
        + (f"\n{summary}\n" if summary else "")
        + "\nЕсли ты видишь это сообщение, доставка в Telegram работает."
    )
    telegram_send(token, chat_id, message)
    print("Test notification delivered.")


def main():
    if Path("test-notification.json").exists():
        send_test_notification()
        return

    feed = read_json(FEED, {"jobs": []})
    jobs = feed.get("jobs") or []
    state = read_json(STATE, None)

    # First run establishes a baseline. It deliberately does not flood the chat
    # with historical listings already present in the feed.
    if state is None:
        STATE.write_text(json.dumps({
            "known_ids": [job.get("id") for job in jobs if job.get("id")],
        }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"Initialized notification baseline with {len(jobs)} existing jobs.")
        return

    known = set(state.get("known_ids") or [])
    fresh = [job for job in jobs if job.get("id") and job["id"] not in known]
    fresh.sort(key=lambda job: job.get("publishedAt") or "", reverse=True)

    token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    chat_id = os.environ.get("TELEGRAM_CHAT_ID", "").strip()
    if fresh and (not token or not chat_id):
        raise RuntimeError("Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in GitHub Actions secrets.")

    if token and chat_id:
        read_commands(token, chat_id, state)
    settings = state.get("filters", DEFAULT_FILTER)
    eligible = [job for job in fresh if matches(job, settings)]

    current_ids = {job["id"] for job in jobs if job.get("id")}
    known.intersection_update(current_ids)
    sent_ids = []
    try:
        for job in eligible[:MAX_PER_RUN]:
            title = html.escape((job.get("title") or "Новый заказ")[:180])
            source = html.escape(job.get("source") or "Биржа")
            summary = html.escape((job.get("summary") or "").strip()[:420])
            url = html.escape(job.get("url") or "", quote=True)
            message = (
                "🆕 <b>Новый фриланс-заказ</b>\n\n"
                f"<b>{title}</b>\n"
                f"📌 Источник: {source}\n"
                f"{budget_line(job)}\n"
                + (f"\n{summary}\n" if summary else "\n")
                + (f'\n<a href="{url}">Открыть заказ</a>' if url else "")
            )
            query = urllib.parse.urlencode({"replyJob": job["id"], "title": (job.get("title") or "")[:100]})
            button = {"text": "Откликнулся за 80 ₽", "web_app": {"url": APP_URL + "?" + query}}
            if job.get("source") == STUDY_SOURCE:
                message = message.replace("Новый фриланс-заказ", "Заказ по учёбе", 1)
                button = {"text": "Открыть заказ", "url": job["url"]}
            telegram_send(token, chat_id, message, [[button]])
            sent_ids.append(job["id"])
            print("Sent:", job["id"])
    finally:
        known.update(sent_ids)
        state["known_ids"] = sorted(known)
        STATE.write_text(json.dumps(state, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"New jobs: {len(fresh)}; delivered: {len(sent_ids)}.")

if __name__ == "__main__":
    main()
