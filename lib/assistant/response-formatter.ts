import { DateTime } from "luxon";
import type {
  CalendarEventView,
  CreateEventPayload,
  DeleteEventPayload,
  PendingPayload,
  UpdateEventPayload
} from "@/lib/domain/types";
import { formatChineseDateTime } from "@/lib/datetime/resolver";

function reminderText(minutes?: number | null) {
  if (minutes === undefined || minutes === null) {
    return "不额外提醒";
  }
  if (minutes === 0) {
    return "到点提醒";
  }
  if (minutes >= 60 && minutes % 60 === 0) {
    return `提前${minutes / 60}小时提醒`;
  }
  return `提前${minutes}分钟提醒`;
}

export function summarizeCreate(input: CreateEventPayload): string {
  const recurrence = input.recurrenceRule ? "，重复执行" : "";
  return `准备创建「${input.title}」\n${formatChineseDateTime(
    input.startAt,
    input.timezone
  )} 至 ${DateTime.fromISO(input.endAt)
    .setZone(input.timezone)
    .toFormat("HH:mm")}\n${reminderText(input.reminderMinutes)}${recurrence}`;
}

export function summarizeUpdate(
  input: UpdateEventPayload,
  event: CalendarEventView
): string {
  const title = input.title ?? event.title;
  const startAt = input.startAt ?? event.startAt;
  const endAt = input.endAt ?? event.endAt;
  return `准备修改「${title}」\n${formatChineseDateTime(
    startAt,
    event.timezone
  )} 至 ${DateTime.fromISO(endAt).setZone(event.timezone).toFormat("HH:mm")}\n${reminderText(
    input.reminderMinutes ?? event.reminderMinutes
  )}`;
}

export function summarizeDelete(
  input: DeleteEventPayload,
  event: CalendarEventView
): string {
  return `准备删除「${event.title}」\n${formatChineseDateTime(
    event.startAt,
    event.timezone
  )}${input.deleteSeries ? "\n将删除整个重复系列" : ""}`;
}

export function summarizePending(payload: PendingPayload, event?: CalendarEventView) {
  if (payload.actionType === "create_event") {
    return summarizeCreate(payload.data);
  }
  if (payload.actionType === "update_event" && event) {
    return summarizeUpdate(payload.data, event);
  }
  if (
    (payload.actionType === "delete_event" ||
      payload.actionType === "delete_event_series") &&
    event
  ) {
    return summarizeDelete(payload.data, event);
  }
  return "准备执行日历操作";
}

export function formatEventList(events: CalendarEventView[], label: string): string {
  if (events.length === 0) {
    return `${label}没有安排。`;
  }
  const items = events
    .slice(0, 5)
    .map(
      (event) =>
        `${DateTime.fromISO(event.startAt)
          .setZone(event.timezone)
          .toFormat("HH:mm")} ${event.title}`
    )
    .join("，");
  return `${label}有${events.length}项安排：${items}${events.length > 5 ? "等" : ""}。`;
}
