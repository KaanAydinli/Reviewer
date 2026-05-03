from __future__ import annotations

import logging
import os
import threading
import time
from dataclasses import dataclass
from datetime import date, datetime, time as dt_time, timedelta
from zoneinfo import ZoneInfo

from app.db import paper_repository as repository

from . import notifications
from .email_content import build_message, paper_detail_lines, reviewer_dashboard_url
from .enums import ReviewerStatus

log = logging.getLogger(__name__)

ISTANBUL_TZ = ZoneInfo("Europe/Istanbul")
_LOOP_STARTED = False
_LOOP_LOCK = threading.Lock()


@dataclass(frozen=True)
class ReminderSpec:
    kind: str
    offset_days: int
    send_time: dt_time
    subject_prefix: str
    notification_type: str


def _parse_send_time_env(name: str, default: dt_time) -> dt_time:
    raw = os.getenv(name, "").strip()
    if not raw:
        return default
    try:
        hour_str, minute_str = raw.split(":", 1)
        hour = int(hour_str)
        minute = int(minute_str)
        return dt_time(hour=hour, minute=minute)
    except Exception:
        log.warning("invalid %s=%r; expected HH:MM, using default %s", name, raw, default.isoformat(timespec="minutes"))
        return default


def _reminder_send_time() -> dt_time:
    return _parse_send_time_env(
        "REVIEW_DEADLINE_REMINDER_SEND_TIME",
        dt_time(hour=9, minute=0),
    )


def _overdue_send_time() -> dt_time:
    return _parse_send_time_env(
        "REVIEW_DEADLINE_OVERDUE_SEND_TIME",
        dt_time(hour=1, minute=0),
    )


def _reminder_specs() -> tuple[ReminderSpec, ...]:
    send_time = _reminder_send_time()
    return (
        ReminderSpec(
            kind="five_day",
            offset_days=5,
            send_time=send_time,
            subject_prefix="5 days left",
            notification_type="deadline",
        ),
        ReminderSpec(
            kind="one_day",
            offset_days=1,
            send_time=send_time,
            subject_prefix="1 day left",
            notification_type="deadline",
        ),
        ReminderSpec(
            kind="due_today",
            offset_days=0,
            send_time=send_time,
            subject_prefix="Due today",
            notification_type="deadline",
        ),
    )


def _overdue_spec() -> ReminderSpec:
    return ReminderSpec(
        kind="overdue",
        offset_days=-1,
        send_time=_overdue_send_time(),
        subject_prefix="Overdue",
        notification_type="overdue",
    )


def _scheduled_at(deadline: date, spec: ReminderSpec) -> datetime:
    target_date = deadline - timedelta(days=spec.offset_days)
    return datetime.combine(target_date, spec.send_time, tzinfo=ISTANBUL_TZ)


def _overdue_scheduled_at(deadline: date) -> datetime:
    overdue_spec = _overdue_spec()
    return datetime.combine(deadline + timedelta(days=1), overdue_spec.send_time, tzinfo=ISTANBUL_TZ)


def _reminder_specs_due(deadline: date, now: datetime) -> list[tuple[ReminderSpec, datetime]]:
    due: list[tuple[ReminderSpec, datetime]] = []
    for spec in _reminder_specs():
        scheduled = _scheduled_at(deadline, spec)
        if now.date() == scheduled.date() and now >= scheduled:
            due.append((spec, scheduled))
    overdue_at = _overdue_scheduled_at(deadline)
    if now.date() == overdue_at.date() and now >= overdue_at:
        due.append((_overdue_spec(), overdue_at))
    return due


def _host_name_for_lab(lab_id: str) -> str:
    lab = repository.get_lab(lab_id)
    if not lab:
        return "Host"
    return lab.get("host_display_name") or "Host"


def _build_messages(
    *,
    spec: ReminderSpec,
    paper_title: str,
    host_name: str,
    deadline: date,
    overleaf_url: str,
    venue: str | None,
    tag: str | None,
    paper_type: str | None,
    round_: int,
) -> tuple[str, str, str]:
    deadline_str = deadline.isoformat()
    if spec.kind == "five_day":
        headline = f"You have 5 days left to finish your review of '{paper_title}'."
    elif spec.kind == "one_day":
        headline = f"You have 1 day left to finish your review of '{paper_title}'."
    elif spec.kind == "due_today":
        headline = f"Your review of '{paper_title}' is due today."
    else:
        headline = f"Your review of '{paper_title}' is overdue."

    notification_message = (
        f"{headline}\n"
        f"Hosted by: {host_name}\n"
        f"Deadline: {deadline_str}"
    )

    email_message = build_message(
        headline,
        paper_detail_lines(
            title=paper_title,
            host_name=host_name,
            venue=venue,
            tag=tag,
            paper_type=paper_type,
            round_=round_,
            review_deadline=deadline_str,
            overleaf_url=overleaf_url,
            dashboard_url=reviewer_dashboard_url(),
        ),
    )
    subject = f"{spec.subject_prefix} to finish review for '{paper_title}'"
    return subject, notification_message, email_message


def send_due_review_deadline_reminders(now: datetime | None = None) -> dict[str, int]:
    current = now.astimezone(ISTANBUL_TZ) if now else datetime.now(ISTANBUL_TZ)
    sent = 0
    skipped = 0
    failed = 0

    for reviewer in repository.list_reviewers_with_deadlines():
        if reviewer.get("status") not in (
            ReviewerStatus.PENDING.value,
            ReviewerStatus.RESCHEDULED.value,
        ):
            skipped += 1
            continue
        if reviewer.get("completed_at"):
            skipped += 1
            continue

        deadline_value = reviewer.get("deadline")
        if not deadline_value:
            skipped += 1
            continue
        deadline_date = deadline_value if isinstance(deadline_value, date) else date.fromisoformat(str(deadline_value)[:10])

        paper = reviewer.get("papers") or {}
        if int(reviewer.get("round") or 1) != int(paper.get("round") or 1):
            skipped += 1
            continue

        paper_full = repository.get_paper(paper.get("id") or reviewer["paper_id"]) or paper
        meta = repository.get_meta(paper.get("id") or reviewer["paper_id"])
        host_name = _host_name_for_lab(paper.get("lab_id", ""))
        title = paper.get("title") or "Paper"
        overleaf_url = paper.get("overleaf_url") or ""
        user = reviewer.get("users") or {}
        venue = meta.get("venue")
        paper_type = paper_full.get("paper_type") or meta.get("paper_type")
        tag = paper_full.get("tag")

        for spec, scheduled_for in _reminder_specs_due(deadline_date, current):
            claimed = repository.claim_review_deadline_reminder(
                reviewer_id=reviewer["id"],
                paper_id=paper.get("id") or reviewer["paper_id"],
                reminder_kind=spec.kind,
                deadline=deadline_date,
                scheduled_for_iso=scheduled_for.isoformat(),
            )
            if not claimed:
                skipped += 1
                continue

            subject, notification_message, email_message = _build_messages(
                spec=spec,
                paper_title=title,
                host_name=host_name,
                deadline=deadline_date,
                overleaf_url=overleaf_url,
                venue=venue,
                tag=tag,
                paper_type=paper_type,
                round_=int(paper.get("round") or reviewer.get("round") or 1),
            )
            try:
                notifications.notify(
                    reviewer["user_id"],
                    type_=spec.notification_type,
                    message=notification_message,
                    send_mail=True,
                    subject=subject,
                    user_email=user.get("email"),
                    email_message=email_message,
                )
                sent += 1
            except Exception:
                failed += 1
                repository.release_review_deadline_reminder(
                    reviewer_id=reviewer["id"],
                    reminder_kind=spec.kind,
                    deadline=deadline_date,
                )
                log.exception(
                    "failed to send review deadline reminder kind=%s reviewer_id=%s",
                    spec.kind,
                    reviewer["id"],
                )

    return {"sent": sent, "skipped": skipped, "failed": failed}


def _loop_forever() -> None:
    interval_seconds = int(os.getenv("REVIEW_DEADLINE_REMINDER_POLL_SECONDS", "900"))
    while True:
        try:
            send_due_review_deadline_reminders()
        except Exception:
            log.exception("review deadline reminder loop crashed during scan")
        time.sleep(max(interval_seconds, 60))


def start_background_loop() -> None:
    global _LOOP_STARTED
    with _LOOP_LOCK:
        if _LOOP_STARTED:
            return
        threading.Thread(target=_loop_forever, daemon=True).start()
        _LOOP_STARTED = True
