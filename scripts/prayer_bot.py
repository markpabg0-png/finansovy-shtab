"""Private-chat reminder controls and the scheduled GitHub Actions entry point."""
import hashlib
import hmac
import json
import os
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from notify_telegram import telegram_api, telegram_send

ZONE = ZoneInfo("Europe/Moscow")
NAMES = {"Fajr": "Фаджр", "Dhuhr": "Зухр", "Asr": "Аср", "Maghrib": "Магриб", "Isha": "Иша"}


def controls(token, chat):
    scope = {"type": "chat", "chat_id": chat}
    commands = telegram_api(token, "getMyCommands", {"scope": scope})
    return scope, commands


def handle(token, chat, action):
    scope, commands = controls(token, chat)
    enabled = any(c["command"] == "prayer_off" for c in commands)
    if action == "prayer_test":
        telegram_send(token, chat, "Проверка пройдена. Бот может присылать сообщения в этот чат.")
        return
    turn_on = action == "prayer_on"
    if enabled != turn_on:
        items = [c for c in commands if c["command"] not in {"prayer_off", "prayer_on"}]
        if not items:
            items = [c for c in telegram_api(token, "getMyCommands", {}) if c["command"] not in {"prayer_off", "prayer_on"}]
        items.append({"command": "prayer_off" if turn_on else "prayer_on",
                      "description": "Отключить напоминания о намазе" if turn_on else "Включить напоминания о намазе"})
        telegram_api(token, "setMyCommands", {"scope": scope, "commands": items})
    telegram_send(token, chat, "Напоминания включены. Санкт-Петербург, пять молитв. Отключить: /prayer_off" if turn_on else "Напоминания о намазе выключены.")


def timings(date):
    query = urllib.parse.urlencode(dict(city="Saint Petersburg", country="Russia", method=3,
                                        school=0, timezonestring=ZONE.key, latitudeAdjustmentMethod=1))
    url = "https://api.aladhan.com/v1/timingsByCity/" + date.strftime("%d-%m-%Y") + "?" + query
    with urllib.request.urlopen(url, timeout=15) as response:
        data = json.load(response)["data"]
    if data["meta"]["timezone"] != ZONE.key or data["date"]["gregorian"]["date"] != date.strftime("%d-%m-%Y"):
        raise ValueError("Unexpected timetable date or timezone")
    return data["timings"]


def latest_due(now, lookup=timings):
    start = now - timedelta(minutes=30)
    dates = sorted({start.date(), now.date()})
    due = []
    for date in dates:
        times = lookup(date)
        for key in NAMES:
            clock = datetime.strptime(times[key], "%H:%M").time()
            stamp = datetime.combine(date, clock, ZONE)
            if start < stamp <= now:
                due.append((stamp, key))
    return max(due) if due else None


def main():
    token, chat = os.environ["TELEGRAM_BOT_TOKEN"], os.environ["TELEGRAM_CHAT_ID"]
    if not token or not chat.isdigit():
        raise ValueError("Personal bot secrets missing")
    if sys.argv[1] == "plan":
        if not any(c["command"] == "prayer_off" for c in controls(token, chat)[1]):
            return
        due = latest_due(datetime.now(ZONE))
        if not due:
            return
        stamp, key = due
        digest = hmac.new(token.encode(), (chat + stamp.date().isoformat() + key).encode(), hashlib.sha256).hexdigest()
        Path("prayer-event.json").write_text(json.dumps([stamp.isoformat(), key]))
        Path("prayer-marker").write_text("1")
        with open(os.environ["GITHUB_OUTPUT"], "a") as out:
            print("key=n7-reminder-" + digest, file=out)
    elif sys.argv[1] == "send":
        stamp, key = json.loads(Path("prayer-event.json").read_text())
        stamp = datetime.fromisoformat(stamp)
        if datetime.now(ZONE) - stamp < timedelta(minutes=30) and any(c["command"] == "prayer_off" for c in controls(token, chat)[1]):
            telegram_send(token, chat, f"{NAMES[key]} · {stamp:%H:%M}\nРасчётное время для Санкт-Петербурга.")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        # HTTP exceptions may contain a Telegram token in their request URL.
        sys.exit("Prayer reminders failed: " + type(error).__name__)
