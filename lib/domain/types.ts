export type CalendarIntent =
  | "get_current_date"
  | "get_lunar_date"
  | "get_holiday_info"
  | "get_location"
  | "get_weather"
  | "get_daily_briefing"
  | "list_events"
  | "create_event"
  | "update_event"
  | "delete_event"
  | "confirm_action"
  | "cancel_action"
  | "unknown";

export type ConversationState =
  | "idle"
  | "collecting_information"
  | "awaiting_confirmation"
  | "executing"
  | "completed"
  | "failed";

export type PendingActionType =
  | "create_event"
  | "update_event"
  | "delete_event"
  | "delete_event_series";

export type PendingActionStatus =
  | "pending"
  | "confirmed"
  | "cancelled"
  | "executed"
  | "failed";

export type CalendarEventView = {
  id: string;
  title: string;
  description: string | null;
  startAt: string;
  endAt: string;
  timezone: string;
  isAllDay: boolean;
  reminderMinutes: number | null;
  recurrenceRule: string | null;
  status: string;
};

export type PendingActionView = {
  id: string;
  actionType: PendingActionType;
  summary: string;
  status: PendingActionStatus;
  expiresAt: string;
};

export type AssistantResponse = {
  sessionId: string;
  reply: string;
  intent: CalendarIntent;
  state: ConversationState;
  pendingAction?: PendingActionView;
  events?: CalendarEventView[];
  didMutate?: boolean;
};

export type IntentParseResult = {
  intent: CalendarIntent;
  confidence: number;
  title?: string;
  reminderMinutes?: number;
  recurrenceRule?: string;
  missingFields: Array<"date" | "time" | "title" | "target" | "recurrence">;
  requiresConfirmation: boolean;
};

export type DateInfo = {
  isoDate: string;
  displayDate: string;
  weekday: string;
  time: string;
  lunarDate: string;
  zodiac: string;
  solarTerm: string | null;
  holidays: string[];
};

export type WeatherForecastDay = {
  date: string;
  condition: string;
  weatherCode: number;
  icon: string;
  minTemperatureC: number;
  maxTemperatureC: number;
  precipitationProbability: number;
};

export type WeatherResult = {
  locationName: string;
  date: string;
  condition: string;
  weatherCode: number;
  icon: string;
  isDay: boolean;
  temperatureC: number;
  apparentTemperatureC: number;
  minTemperatureC: number;
  maxTemperatureC: number;
  precipitationProbability: number;
  precipitationMm: number;
  humidityPercent: number;
  windSpeedKph: number;
  airQualityIndex: number | null;
  airQualityLabel: string;
  pm25: number | null;
  pm10: number | null;
  uvIndex: number | null;
  provider: "open-meteo" | "mock";
  isFallback: boolean;
  dataUpdatedAt: string;
  forecast: WeatherForecastDay[];
};

export type ResolvedLocation = {
  city: string;
  province: string | null;
  country: string | null;
  countryCode: string | null;
  source: "nominatim" | "mock";
  latitude: number;
  longitude: number;
  resolvedAt: string;
};

export type DailyBriefing = {
  dateInfo: DateInfo;
  weather: WeatherResult;
  events: CalendarEventView[];
  nextEvent: CalendarEventView | null;
  summary: string;
};

export type CreateEventPayload = {
  title: string;
  description?: string;
  startAt: string;
  endAt: string;
  timezone: string;
  isAllDay: boolean;
  reminderMinutes?: number;
  recurrenceRule?: string;
  originalUserText: string;
};

export type UpdateEventPayload = {
  eventId: string;
  title?: string;
  startAt?: string;
  endAt?: string;
  reminderMinutes?: number;
  recurrenceRule?: string | null;
  originalUserText: string;
};

export type DeleteEventPayload = {
  eventId: string;
  deleteSeries: boolean;
  originalUserText: string;
};

export type PendingPayload =
  | { actionType: "create_event"; data: CreateEventPayload }
  | { actionType: "update_event"; data: UpdateEventPayload }
  | { actionType: "delete_event"; data: DeleteEventPayload }
  | { actionType: "delete_event_series"; data: DeleteEventPayload };
