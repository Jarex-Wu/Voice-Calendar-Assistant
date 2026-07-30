"use client";

import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import type {
  AssistantResponse,
  CalendarEventView,
  DailyBriefing,
  PendingActionView,
  ResolvedLocation
} from "@/lib/domain/types";
import { getDailyEncouragement } from "@/lib/encouragement/daily-encouragement";

type ChatMessage = {
  id: string;
  role: "assistant" | "user";
  text: string;
};

type Coordinates = {
  latitude: number;
  longitude: number;
};

type LocationPermissionState =
  | "unknown"
  | "prompt"
  | "granted"
  | "denied"
  | "unsupported";

type VoiceStatus =
  | "idle"
  | "listening"
  | "processing"
  | "speaking"
  | "unsupported";

type VoiceMode = "checking" | "enhanced" | "browser";

type SpeechRecognitionAlternativeLike = {
  transcript: string;
  confidence?: number;
};

type SpeechRecognitionResultLike = {
  0: SpeechRecognitionAlternativeLike;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
};

type SpeechRecognitionEventLike = Event & {
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
};

type SpeechRecognitionErrorLike = Event & {
  error: string;
};

type BrowserSpeechRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};

type BrowserSpeechWindow = Window &
  typeof globalThis & {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };

const QUICK_PROMPTS = [
  "今天有什么安排？",
  "明天下午三点提醒我交作业",
  "杭州明天天气怎么样？",
  "今天是什么节日？"
];

const INTENT_LABELS: Record<string, string> = {
  get_current_date: "日期查询",
  get_lunar_date: "农历查询",
  get_holiday_info: "节日查询",
  get_location: "位置查询",
  get_weather: "天气查询",
  get_daily_briefing: "每日简报",
  list_events: "日程查询",
  create_event: "创建日程",
  update_event: "修改日程",
  delete_event: "删除日程",
  confirm_action: "确认操作",
  cancel_action: "取消操作",
  unknown: "等待理解"
};

const CALENDAR_VOICE_TERMS = [
  "今天",
  "明天",
  "后天",
  "上午",
  "下午",
  "晚上",
  "提醒",
  "日程",
  "会议",
  "确认",
  "取消",
  "星期",
  "周末",
  "点",
  "小时",
  "分钟"
];

function normalizeCalendarTranscript(transcript: string) {
  return transcript
    .trim()
    .replace(/[\s，,。]+$/u, "")
    .replace(/礼拜/gu, "星期")
    .replace(/点钟/gu, "点")
    .replace(/半个钟头/gu, "半小时");
}

function bestCalendarAlternative(result: SpeechRecognitionResultLike) {
  const alternatives = Array.from(
    { length: Math.max(1, result.length) },
    (_, index) => result[index]
  ).filter(Boolean);
  const best = alternatives.sort((left, right) => {
    const score = (alternative: SpeechRecognitionAlternativeLike) =>
      (alternative.confidence ?? 0) +
      CALENDAR_VOICE_TERMS.reduce(
        (total, term) =>
          total + (alternative.transcript.includes(term) ? 0.08 : 0),
        0
      );
    return score(right) - score(left);
  })[0];
  return normalizeCalendarTranscript(best?.transcript ?? "");
}

function formatRecordingDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}

function eventTime(event: CalendarEventView) {
  const start = new Intl.DateTimeFormat("zh-CN", {
    timeZone: event.timezone,
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(new Date(event.startAt));
  const end = new Intl.DateTimeFormat("zh-CN", {
    timeZone: event.timezone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(new Date(event.endAt));
  return `${start} — ${end}`;
}

function DateCard({ briefing }: { briefing: DailyBriefing | null }) {
  const info = briefing?.dateInfo;
  const day = info?.isoDate.split("-")[2]?.replace(/^0/, "") ?? "--";

  return (
    <section className="date-card" aria-label="今天的日期">
      <div className="date-card__eyebrow">TODAY · 今天</div>
      <div className="date-card__main">
        <div className="date-card__day">{day}</div>
        <div>
          <h1>{info?.weekday ?? "正在读取"}</h1>
          <p>{info?.displayDate ?? "请稍候"}</p>
        </div>
      </div>
      <div className="date-card__divider" />
      <div className="date-card__details">
        <div>
          <span>农历</span>
          <strong>{info?.lunarDate.replace("农历", "") ?? "—"}</strong>
        </div>
        <div>
          <span>生肖</span>
          <strong>{info?.zodiac ?? "—"}</strong>
        </div>
        <div>
          <span>节气 / 节日</span>
          <strong>
            {[info?.solarTerm, ...(info?.holidays ?? [])].filter(Boolean).join(" · ") ||
              "平常的一天"}
          </strong>
        </div>
      </div>
      <div className="date-card__seal" aria-hidden="true">
        宜
        <br />
        安排
      </div>
    </section>
  );
}

function WeeklyForecast({
  briefing
}: {
  briefing: DailyBriefing | null;
}) {
  const forecast = briefing?.weather.forecast ?? [];

  return (
    <section className="weekly-forecast" aria-label="未来七天天气">
      <div className="weekly-forecast__heading">
        <div>
          <p className="kicker">7-DAY FORECAST</p>
          <h2>未来一周</h2>
        </div>
        <span>{briefing?.weather.locationName ?? "当前城市"} · 每日预报</span>
      </div>
      <div className="forecast-list">
        {forecast.map((day, index) => {
          const date = new Date(`${day.date}T12:00:00+08:00`);
          const weekday =
            index === 0
              ? "今天"
              : new Intl.DateTimeFormat("zh-CN", {
                  weekday: "short",
                  timeZone: "Asia/Shanghai"
                }).format(date);
          const shortDate = new Intl.DateTimeFormat("zh-CN", {
            month: "numeric",
            day: "numeric",
            timeZone: "Asia/Shanghai"
          }).format(date);
          return (
            <article
              className={`forecast-day${index === 0 ? " forecast-day--today" : ""}`}
              key={day.date}
            >
              <div className="forecast-day__date">
                <strong>{weekday}</strong>
                <span>{shortDate}</span>
              </div>
              <span className="forecast-day__icon" aria-hidden="true">
                {day.icon}
              </span>
              <div className="forecast-day__condition">
                <strong>{day.condition}</strong>
                <span>
                  {Math.round(day.maxTemperatureC)}° /{" "}
                  {Math.round(day.minTemperatureC)}°
                </span>
              </div>
              <span className="forecast-day__rain">
                <i aria-hidden="true">●</i>
                {Math.round(day.precipitationProbability)}%
              </span>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function Agenda({
  events,
  loading
}: {
  events: CalendarEventView[];
  loading: boolean;
}) {
  return (
    <section className="panel agenda-panel">
      <div className="section-heading">
        <div>
          <p className="kicker">UPCOMING</p>
          <h2>近期日程</h2>
        </div>
        <span className="count-badge">{events.length}</span>
      </div>
      <div className="agenda-list" aria-live="polite">
        {loading ? (
          <div className="empty-state">正在整理你的日程…</div>
        ) : events.length === 0 ? (
          <div className="empty-state">
            <span className="empty-state__mark">○</span>
            <strong>接下来很清闲</strong>
            <p>试试说“明天下午三点提醒我交作业”</p>
          </div>
        ) : (
          events.map((event) => (
            <article className="agenda-item" key={event.id}>
              <div className="agenda-item__line" />
              <div className="agenda-item__content">
                <time>{eventTime(event)}</time>
                <h3>{event.title}</h3>
                <div className="agenda-item__meta">
                  {event.reminderMinutes !== null && (
                    <span>提前 {event.reminderMinutes} 分钟</span>
                  )}
                  {event.recurrenceRule && <span>重复日程</span>}
                </div>
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  );
}

function EncouragementNote({
  briefing,
  onSpeak,
  speaking
}: {
  briefing: DailyBriefing | null;
  onSpeak: (text: string) => void;
  speaking: boolean;
}) {
  const note = getDailyEncouragement({
    isoDate: briefing?.dateInfo.isoDate ?? new Date().toISOString().slice(0, 10),
    eventCount: briefing?.events.length ?? 0,
    precipitationProbability:
      briefing?.weather.precipitationProbability ?? 0,
    holiday: briefing?.dateInfo.holidays[0]
  });

  return (
    <section className="daily-note" aria-label="今日祝福小笺">
      <span className="daily-note__tape" aria-hidden="true" />
      <div className="daily-note__heading">
        <div>
          <p>DAILY NOTE</p>
          <h2>今日小笺</h2>
        </div>
        <button
          type="button"
          onClick={() => onSpeak(`${note.message}${note.context}`)}
          disabled={speaking}
          aria-label="播报今天的祝福"
          title="播报今天的祝福"
        >
          {speaking ? "■" : "♪"}
        </button>
      </div>
      <blockquote>“{note.message}”</blockquote>
      <p className="daily-note__context">{note.context}</p>
      <footer>
        <span>{briefing?.dateInfo.displayDate ?? "今天"}</span>
        <strong>愿你今天顺利 ♥</strong>
      </footer>
    </section>
  );
}

function BriefingCard({
  briefing,
  onBriefing,
  disabled,
  city,
  locating,
  locationMessage,
  locationPermission,
  onLocate,
  onManualCity,
  onSpeak,
  speaking
}: {
  briefing: DailyBriefing | null;
  onBriefing: () => void;
  disabled: boolean;
  city: string;
  locating: boolean;
  locationMessage?: string;
  locationPermission: LocationPermissionState;
  onLocate: () => void;
  onManualCity: (city: string) => void;
  onSpeak: (text: string) => void;
  speaking: boolean;
}) {
  const [manualCity, setManualCity] = useState(city);
  const weather = briefing?.weather;
  const permissionLabel: Record<LocationPermissionState, string> = {
    unknown: "正在检查权限",
    prompt: "等待授权",
    granted: "定位已允许",
    denied: "定位被拒绝",
    unsupported: "不支持定位"
  };

  const handleCitySubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextCity = manualCity.trim();
    if (nextCity) onManualCity(nextCity);
  };

  return (
    <section className="briefing-card">
      <div className="weather-overview">
        <div className="briefing-card__top">
          <div className="weather-symbol" aria-hidden="true">
            {weather?.icon ?? "🌥️"}
          </div>
          <div>
            <p className="kicker">
              {weather?.provider === "open-meteo"
                ? "LIVE WEATHER"
                : weather?.isFallback
                  ? "MOCK FALLBACK"
                  : "MOCK WEATHER"}
            </p>
            <h2>{weather?.locationName ?? city}</h2>
            <p className="weather-condition">
              {weather?.condition ?? "读取中"} · 体感{" "}
              {weather ? `${Math.round(weather.apparentTemperatureC)}°` : "—"}
            </p>
          </div>
        </div>
        <div className="weather-temperature">
          <strong>{weather ? Math.round(weather.temperatureC) : "—"}</strong>
          <span>°C</span>
        </div>
      </div>
      {weather && (
        <div className="weather-metrics">
          <div>
            <span aria-hidden="true">◒</span>
            <small>湿度</small>
            <strong>{Math.round(weather.humidityPercent)}%</strong>
          </div>
          <div>
            <span aria-hidden="true">☂</span>
            <small>降雨</small>
            <strong>{Math.round(weather.precipitationProbability)}%</strong>
          </div>
          <div>
            <span aria-hidden="true">≋</span>
            <small>风速</small>
            <strong>{Math.round(weather.windSpeedKph)} km/h</strong>
          </div>
          <div>
            <span aria-hidden="true">◎</span>
            <small>空气质量</small>
            <strong>
              {weather.airQualityIndex === null
                ? "—"
                : Math.round(weather.airQualityIndex)}{" "}
              {weather.airQualityLabel}
            </strong>
          </div>
          <div>
            <span aria-hidden="true">⌁</span>
            <small>PM2.5 / PM10</small>
            <strong>
              {weather.pm25 === null ? "—" : Math.round(weather.pm25)} /{" "}
              {weather.pm10 === null ? "—" : Math.round(weather.pm10)}
            </strong>
          </div>
          <div>
            <span aria-hidden="true">☀</span>
            <small>紫外线</small>
            <strong>
              {weather.uvIndex === null ? "—" : weather.uvIndex.toFixed(1)}
            </strong>
          </div>
        </div>
      )}
      <div className="briefing-card__lower">
        <div className="briefing-copy">
          <span className="briefing-copy__label">今日生活简报</span>
          <p>{briefing?.summary ?? "正在准备今天的日期、天气与日程摘要。"}</p>
          <div className="briefing-actions">
            <button
              className="briefing-button"
              type="button"
              onClick={onBriefing}
              disabled={disabled}
            >
              获取完整简报
            </button>
            <button
              className="briefing-speak-button"
              type="button"
              onClick={() =>
                onSpeak(briefing?.summary ?? "今日简报还在准备，请稍后再试。")
              }
              disabled={disabled || speaking || !briefing}
            >
              <span aria-hidden="true">🔊</span>
              {speaking ? "播报中" : "播报"}
            </button>
          </div>
        </div>
        <div className="location-control">
          <div className="location-control__heading">
            <span aria-hidden="true">⌖</span>
            <div>
              <small>
                所在城市 ·{" "}
                <span
                  className={`permission-badge permission-badge--${locationPermission}`}
                >
                  {permissionLabel[locationPermission]}
                </span>
              </small>
              <strong>{city}</strong>
            </div>
            <button
              type="button"
              onClick={onLocate}
              disabled={disabled || locating}
            >
              {locating ? "定位中…" : "重新定位"}
            </button>
          </div>
          <form className="city-form" onSubmit={handleCitySubmit}>
            <label className="sr-only" htmlFor="manual-city">
              手动输入城市
            </label>
            <input
              id="manual-city"
              value={manualCity}
              onChange={(event) => setManualCity(event.target.value)}
              placeholder="手动输入城市"
              maxLength={80}
              disabled={disabled || locating}
            />
            <button
              type="submit"
              disabled={disabled || locating || !manualCity.trim()}
            >
              切换
            </button>
          </form>
          {locationMessage && (
            <p className="location-message" aria-live="polite">
              {locationMessage}
            </p>
          )}
          {locationPermission === "denied" && (
            <p className="permission-help">
              请在浏览器地址栏的站点权限中允许位置，或继续使用手动城市。
            </p>
          )}
        </div>
      </div>
      <details className="provider-note">
        <summary>数据与隐私说明</summary>
        <p>
          {weather?.provider === "open-meteo" && !weather.isFallback ? (
            <>
              天气与空气质量数据来自{" "}
              <a
                href="https://open-meteo.com/"
                target="_blank"
                rel="noreferrer"
              >
                Open-Meteo
              </a>
              ，AQI 使用美国标准。
            </>
          ) : (
            "真实天气暂时不可用，当前展示明确标记的 Mock 降级数据。"
          )}{" "}
          精确坐标不保存，仅在本浏览器保存约 1 公里精度的位置；城市解析数据 ©{" "}
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
          >
            OpenStreetMap
          </a>{" "}
          contributors。
        </p>
      </details>
    </section>
  );
}

function PendingCard({
  pending,
  onConfirm,
  onCancel,
  disabled
}: {
  pending: PendingActionView;
  onConfirm: () => void;
  onCancel: () => void;
  disabled: boolean;
}) {
  return (
    <aside className="pending-card" aria-label="待确认操作">
      <div className="pending-card__header">
        <span>待确认</span>
        <small>写入前请核对</small>
      </div>
      <p>{pending.summary}</p>
      <div className="pending-card__actions">
        <button type="button" onClick={onConfirm} disabled={disabled}>
          确认执行
        </button>
        <button type="button" onClick={onCancel} disabled={disabled}>
          取消
        </button>
      </div>
    </aside>
  );
}

export function CalendarDashboard({
  initialBriefing,
  initialEvents
}: {
  initialBriefing: DailyBriefing;
  initialEvents: CalendarEventView[];
}) {
  const [briefing, setBriefing] = useState<DailyBriefing | null>(
    initialBriefing
  );
  const [events, setEvents] = useState<CalendarEventView[]>(initialEvents);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "你好，我是你的日历小助理。你可以用中文查询日期、查看日程，或让我帮你准备一项日程。写操作一定会先让你确认。"
    }
  ]);
  const [sessionId, setSessionId] = useState<string>();
  const [input, setInput] = useState("");
  const [pending, setPending] = useState<PendingActionView>();
  const [lastIntent, setLastIntent] = useState("unknown");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  const [city, setCity] = useState(initialBriefing.weather.locationName);
  const [coordinates, setCoordinates] = useState<Coordinates>();
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState<string>();
  const [locationPermission, setLocationPermission] =
    useState<LocationPermissionState>("unknown");
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>("idle");
  const [voiceMode, setVoiceMode] = useState<VoiceMode>("checking");
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceMessage, setVoiceMessage] = useState(
    "正在检查可用的中文语音模式…"
  );
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [lastAssistantText, setLastAssistantText] = useState(
    "你好，我是你的日历小助理。"
  );
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingStartedAtRef = useRef(0);
  const recordingLimitRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const discardRecordingRef = useRef(false);

  const speakText = useCallback((text: string) => {
    if (
      typeof window === "undefined" ||
      !("speechSynthesis" in window) ||
      typeof SpeechSynthesisUtterance === "undefined"
    ) {
      setVoiceStatus("unsupported");
      setVoiceMessage("当前浏览器不支持语音播报，请继续使用文字。");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "zh-CN";
    utterance.rate = 0.95;
    utterance.onstart = () => {
      setVoiceStatus("speaking");
      setVoiceMessage("正在播报，随时可以停止。");
    };
    utterance.onend = () => {
      setVoiceStatus("idle");
      setVoiceMessage("播报完成。");
    };
    utterance.onerror = () => {
      setVoiceStatus("idle");
      setVoiceMessage("浏览器没有完成播报，可以稍后重试。");
    };
    setLastAssistantText(text);
    window.speechSynthesis.speak(utterance);
  }, []);

  const stopSpeaking = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setVoiceStatus("idle");
    setVoiceMessage("已停止播报。");
  }, []);

  const refreshDashboard = useCallback(
    async (targetCity: string, targetCoordinates?: Coordinates) => {
      try {
        const params = new URLSearchParams({ city: targetCity });
        if (targetCoordinates) {
          params.set("latitude", String(targetCoordinates.latitude));
          params.set("longitude", String(targetCoordinates.longitude));
        }
        const [briefingResponse, eventResponse] = await Promise.all([
          fetch(`/api/briefing?${params.toString()}`, { cache: "no-store" }),
          fetch("/api/events", { cache: "no-store" })
        ]);
        if (!briefingResponse.ok || !eventResponse.ok) {
          throw new Error("暂时无法读取日历");
        }
        const briefingData = (await briefingResponse.json()) as DailyBriefing;
        const eventData = (await eventResponse.json()) as {
          events: CalendarEventView[];
        };
        setBriefing(briefingData);
        setEvents(eventData.events);
        setError(undefined);
      } catch {
        setError("本地日历暂时没有响应，请稍后刷新。");
      }
    },
    []
  );

  useEffect(() => {
    let savedCity: string | null = null;
    let savedCoordinates: Coordinates | undefined;
    try {
      savedCity = window.localStorage.getItem("rli-calendar-city");
      const latitudeValue = window.localStorage.getItem(
        "rli-calendar-latitude"
      );
      const longitudeValue = window.localStorage.getItem(
        "rli-calendar-longitude"
      );
      const latitude =
        latitudeValue === null ? Number.NaN : Number(latitudeValue);
      const longitude =
        longitudeValue === null ? Number.NaN : Number(longitudeValue);
      if (
        Number.isFinite(latitude) &&
        Number.isFinite(longitude) &&
        !(latitude === 0 && longitude === 0) &&
        latitude >= -90 &&
        latitude <= 90 &&
        longitude >= -180 &&
        longitude <= 180
      ) {
        savedCoordinates = { latitude, longitude };
      }
    } catch {
      // 浏览器禁用本地存储时，继续使用初始城市。
    }
    if (!savedCity) return;

    const update = window.setTimeout(() => {
      if (savedCity) {
        setCity(savedCity);
        setCoordinates(savedCoordinates);
        void refreshDashboard(savedCity, savedCoordinates);
      }
    }, 0);
    return () => window.clearTimeout(update);
  }, [refreshDashboard]);

  useEffect(() => {
    if (!navigator.geolocation) {
      Promise.resolve().then(() => setLocationPermission("unsupported"));
      return;
    }
    if (!navigator.permissions) {
      Promise.resolve().then(() => setLocationPermission("unknown"));
      return;
    }

    let permissionStatus: PermissionStatus | undefined;
    void navigator.permissions
      .query({ name: "geolocation" })
      .then((status) => {
        permissionStatus = status;
        setLocationPermission(status.state);
        status.onchange = () => setLocationPermission(status.state);
      })
      .catch(() => setLocationPermission("unknown"));

    return () => {
      if (permissionStatus) permissionStatus.onchange = null;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/voice/transcribe", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("状态读取失败");
        return (await response.json()) as { available?: boolean };
      })
      .then((data) => {
        if (cancelled) return;
        const canRecord =
          typeof MediaRecorder !== "undefined" &&
          Boolean(navigator.mediaDevices?.getUserMedia);
        if (data.available && canRecord) {
          setVoiceMode("enhanced");
          setVoiceMessage(
            "高准确率模式已就绪。点击录音，说完再点击一次，文字会先进入输入框。"
          );
        } else {
          setVoiceMode("browser");
          setVoiceMessage(
            "当前为浏览器基础识别；高准确率模式需要在服务端配置 OpenAI API Key。"
          );
        }
      })
      .catch(() => {
        if (cancelled) return;
        setVoiceMode("browser");
        setVoiceMessage("语音状态检查失败，已切换为浏览器基础识别。");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (voiceStatus !== "listening" || voiceMode !== "enhanced") return;
    const interval = window.setInterval(() => {
      setRecordingSeconds(
        Math.min(
          30,
          Math.floor((Date.now() - recordingStartedAtRef.current) / 1000)
        )
      );
    }, 250);
    return () => window.clearInterval(interval);
  }, [voiceMode, voiceStatus]);

  useEffect(
    () => () => {
      recognitionRef.current?.abort();
      discardRecordingRef.current = true;
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== "inactive") recorder.stop();
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
      if (recordingLimitRef.current) {
        clearTimeout(recordingLimitRef.current);
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    },
    []
  );

  const applyCity = useCallback(
    async (nextCity: string, nextCoordinates?: Coordinates) => {
      const privacyReduced = nextCoordinates
        ? {
            latitude: Number(nextCoordinates.latitude.toFixed(2)),
            longitude: Number(nextCoordinates.longitude.toFixed(2))
          }
        : undefined;
      setCity(nextCity);
      setCoordinates(privacyReduced);
      try {
        window.localStorage.setItem("rli-calendar-city", nextCity);
        if (privacyReduced) {
          window.localStorage.setItem(
            "rli-calendar-latitude",
            String(privacyReduced.latitude)
          );
          window.localStorage.setItem(
            "rli-calendar-longitude",
            String(privacyReduced.longitude)
          );
        } else {
          window.localStorage.removeItem("rli-calendar-latitude");
          window.localStorage.removeItem("rli-calendar-longitude");
        }
      } catch {
        // 本地存储不可用不影响本次城市选择。
      }
      await refreshDashboard(nextCity, privacyReduced);
    },
    [refreshDashboard]
  );

  const handleManualCity = useCallback(
    (nextCity: string) => {
      const cleaned = nextCity.trim();
      if (
        !cleaned ||
        cleaned.length > 80 ||
        !/^[\p{L}\p{N}\s·.'’()-]+$/u.test(cleaned)
      ) {
        setLocationMessage("请输入有效的城市名称。");
        return;
      }
      setLocating(true);
      setLocationMessage(`正在查找${cleaned}…`);
      void (async () => {
        try {
          const response = await fetch("/api/location", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ city: cleaned })
          });
          const data = (await response.json()) as
            | ResolvedLocation
            | { error: string };
          if (!response.ok || !("city" in data)) {
            throw new Error("error" in data ? data.error : "没有找到城市");
          }
          await applyCity(data.city, {
            latitude: data.latitude,
            longitude: data.longitude
          });
          setLocationMessage(`已切换到${data.city}并更新真实天气。`);
        } catch (cityError) {
          setLocationMessage(
            cityError instanceof Error
              ? `${cityError.message}，请检查城市名称。`
              : "城市搜索失败，请稍后重试。"
          );
        } finally {
          setLocating(false);
        }
      })();
    },
    [applyCity]
  );

  const handleLocate = useCallback(() => {
    if (!navigator.geolocation) {
      setLocationMessage("当前浏览器不支持定位，请手动输入城市。");
      return;
    }

    setLocating(true);
    setLocationMessage("正在等待浏览器的位置授权…");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        void (async () => {
          try {
            const response = await fetch("/api/location", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                latitude: Number(position.coords.latitude.toFixed(3)),
                longitude: Number(position.coords.longitude.toFixed(3))
              })
            });
            const data = (await response.json()) as
              | ResolvedLocation
              | { error: string };
            if (!response.ok || !("city" in data)) {
              throw new Error(
                "error" in data ? data.error : "暂时无法识别城市"
              );
            }
            await applyCity(data.city, {
              latitude: data.latitude,
              longitude: data.longitude
            });
            setLocationPermission("granted");
            setLocationMessage(
              `已定位到${data.city}并更新真实天气；精确坐标没有保存。`
            );
          } catch (locationError) {
            setLocationMessage(
              locationError instanceof Error
                ? `${locationError.message}，你也可以手动输入城市。`
                : "暂时无法识别城市，请手动输入。"
            );
          } finally {
            setLocating(false);
          }
        })();
      },
      (locationError) => {
        const message =
          locationError.code === 1
            ? "定位权限被拒绝。请在站点权限中改为允许，或继续手动输入城市。"
            : locationError.code === 3
              ? "定位超时，请重试或手动输入城市。"
              : "暂时无法获取位置，请手动输入城市。";
        setLocationMessage(message);
        if (locationError.code === 1) setLocationPermission("denied");
        setLocating(false);
      },
      {
        enableHighAccuracy: false,
        timeout: 10_000,
        maximumAge: 5 * 60 * 1000
      }
    );
  }, [applyCity]);

  const startBrowserRecognition = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      setVoiceStatus("processing");
      setVoiceMessage("正在整理识别结果…");
      return;
    }

    const speechWindow = window as BrowserSpeechWindow;
    const Recognition =
      speechWindow.SpeechRecognition ??
      speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setVoiceStatus("unsupported");
      setVoiceMessage(
        "当前浏览器不支持中文语音识别。请使用最新版 Chrome，或继续文字输入。"
      );
      return;
    }

    const recognition = new Recognition();
    recognition.lang = "zh-CN";
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 5;
    recognition.onstart = () => {
      setVoiceStatus("listening");
      setVoiceMessage("浏览器基础识别正在听；再次点击结束，请核对结果。");
    };
    recognition.onresult = (event) => {
      let transcript = "";
      let hasFinal = false;
      for (let index = 0; index < event.results.length; index += 1) {
        transcript += bestCalendarAlternative(event.results[index]);
        hasFinal ||= event.results[index].isFinal;
      }
      setInput(normalizeCalendarTranscript(transcript));
      setVoiceMessage(
        hasFinal
          ? "识别完成，请核对文字后点击发送。"
          : "正在识别，你可以继续说…"
      );
    };
    recognition.onerror = (event) => {
      const message =
        event.error === "not-allowed" || event.error === "service-not-allowed"
          ? "麦克风权限被拒绝，请在站点权限中允许麦克风。"
          : event.error === "no-speech"
            ? "没有听清，请靠近麦克风后重试。"
            : "语音识别没有完成，请重试或使用文字输入。";
      setVoiceStatus("idle");
      setVoiceMessage(message);
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      setVoiceStatus((current) =>
        current === "listening" || current === "processing" ? "idle" : current
      );
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setVoiceStatus("idle");
      setVoiceMessage("语音识别暂时无法启动，请稍后重试。");
    }
  }, []);

  const startEnhancedRecording = useCallback(async () => {
    const activeRecorder = mediaRecorderRef.current;
    if (activeRecorder && activeRecorder.state !== "inactive") {
      activeRecorder.stop();
      setVoiceStatus("processing");
      setVoiceMessage("正在进行高准确率中文转写…");
      return;
    }

    if (
      typeof MediaRecorder === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setVoiceMode("browser");
      setVoiceMessage("当前浏览器不能录音，已切换为基础识别。");
      startBrowserRecognition();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const candidates = [
        "audio/webm;codecs=opus",
        "audio/mp4",
        "audio/ogg;codecs=opus",
        "audio/webm"
      ];
      const mimeType = candidates.find((candidate) =>
        MediaRecorder.isTypeSupported(candidate)
      );
      const recorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType } : undefined
      );
      mediaStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];
      discardRecordingRef.current = false;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        setVoiceStatus("idle");
        setVoiceMessage("录音没有完成，请检查麦克风权限后重试。");
      };
      recorder.onstop = () => {
        if (recordingLimitRef.current) {
          clearTimeout(recordingLimitRef.current);
          recordingLimitRef.current = null;
        }
        mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;
        setRecordingSeconds(0);
        if (discardRecordingRef.current) {
          audioChunksRef.current = [];
          setVoiceStatus("idle");
          setVoiceMessage("已取消这次录音，没有上传音频。");
          return;
        }

        const audio = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || "audio/webm"
        });
        audioChunksRef.current = [];
        if (audio.size === 0) {
          setVoiceStatus("idle");
          setVoiceMessage("录音内容为空，请重新说一次。");
          return;
        }

        void (async () => {
          setVoiceStatus("processing");
          setVoiceMessage("正在进行高准确率中文转写…");
          try {
            const formData = new FormData();
            formData.append("audio", audio, "calendar-command.webm");
            const response = await fetch("/api/voice/transcribe", {
              method: "POST",
              body: formData
            });
            const data = (await response.json()) as
              | { text: string; provider: "openai"; model: string }
              | { error: string };
            if (!response.ok || !("text" in data)) {
              throw new Error("error" in data ? data.error : "语音转写失败");
            }
            setInput(normalizeCalendarTranscript(data.text));
            setVoiceStatus("idle");
            setVoiceMessage("高准确率转写完成，请核对文字后点击发送。");
          } catch (transcriptionError) {
            setVoiceStatus("idle");
            setVoiceMessage(
              transcriptionError instanceof Error
                ? transcriptionError.message
                : "语音转写失败，请重试或使用文字输入。"
            );
          }
        })();
      };
      recorder.start(250);
      recordingStartedAtRef.current = Date.now();
      setRecordingSeconds(0);
      setVoiceStatus("listening");
      setVoiceMessage("高准确率录音中；再次点击结束，最长 30 秒。");
      recordingLimitRef.current = setTimeout(() => {
        if (recorder.state !== "inactive") recorder.stop();
      }, 30_000);
    } catch {
      setVoiceStatus("idle");
      setVoiceMessage(
        "麦克风权限被拒绝或不可用，请在站点权限中允许麦克风。"
      );
    }
  }, [startBrowserRecognition]);

  const handleVoiceInput = useCallback(() => {
    if (voiceMode === "enhanced") {
      void startEnhancedRecording();
      return;
    }
    startBrowserRecognition();
  }, [startBrowserRecognition, startEnhancedRecording, voiceMode]);

  const cancelVoiceInput = useCallback(() => {
    if (voiceMode === "enhanced") {
      discardRecordingRef.current = true;
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== "inactive") recorder.stop();
      return;
    }
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    setVoiceStatus("idle");
    setVoiceMessage("已取消这次语音输入。");
  }, [voiceMode]);

  const sendMessage = useCallback(
    async (message: string) => {
      const trimmed = message.trim();
      if (!trimmed || sending) return;
      setSending(true);
      setError(undefined);
      setMessages((current) => [
        ...current,
        { id: `user-${Date.now()}`, role: "user", text: trimmed }
      ]);
      setInput("");
      try {
        const response = await fetch("/api/assistant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId,
            message: trimmed,
            city,
            latitude: coordinates?.latitude,
            longitude: coordinates?.longitude
          })
        });
        const data = (await response.json()) as
          | AssistantResponse
          | { error: string };
        if (!response.ok || !("reply" in data)) {
          throw new Error("error" in data ? data.error : "请求失败");
        }
        setSessionId(data.sessionId);
        setLastIntent(data.intent);
        setPending(data.pendingAction);
        setMessages((current) => [
          ...current,
          { id: `assistant-${Date.now()}`, role: "assistant", text: data.reply }
        ]);
        setLastAssistantText(data.reply);
        if (autoSpeak) speakText(data.reply);
        if (data.events) setEvents(data.events);
        if (data.didMutate) await refreshDashboard(city, coordinates);
      } catch (requestError) {
        const messageText =
          requestError instanceof Error ? requestError.message : "请求失败";
        setError(messageText);
        setMessages((current) => [
          ...current,
          {
            id: `assistant-error-${Date.now()}`,
            role: "assistant",
            text: "这次请求没有成功，日历数据没有发生变化。"
          }
        ]);
      } finally {
        setSending(false);
      }
    },
    [
      autoSpeak,
      city,
      coordinates,
      refreshDashboard,
      sending,
      sessionId,
      speakText
    ]
  );

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void sendMessage(input);
  };

  const todayEventCount = briefing?.events.length ?? 0;
  const statusText = useMemo(
    () =>
      voiceStatus === "listening"
        ? voiceMode === "enhanced"
          ? `高准确率录音 ${formatRecordingDuration(recordingSeconds)}`
          : "浏览器正在听你说话…"
        : voiceStatus === "processing"
          ? "正在转写语音…"
        : voiceStatus === "speaking"
          ? "正在语音播报…"
          : sending
            ? "正在理解…"
            : INTENT_LABELS[lastIntent] ?? "文字模式",
    [lastIntent, recordingSeconds, sending, voiceMode, voiceStatus]
  );

  return (
    <main className="app-shell">
      <header className="app-header">
        <a className="brand" href="#top" aria-label="日历小助理首页">
          <span className="brand__mark">日</span>
          <span>
            <strong>日历小助理</strong>
            <small>语音日历 · 天气生活简报</small>
          </span>
        </a>
        <div className="header-actions">
          <div className="weather-capsule" aria-label="当前天气摘要">
            <span className="weather-capsule__icon" aria-hidden="true">
              {briefing?.weather.icon ?? "🌥️"}
            </span>
            <span>
              <strong>
                {briefing
                  ? `${Math.round(briefing.weather.temperatureC)}°`
                  : "—"}
              </strong>
              <small>{briefing?.weather.locationName ?? city}</small>
            </span>
            <i />
            <span>
              <strong>
                AQI {briefing?.weather.airQualityIndex ?? "—"}{" "}
                {briefing?.weather.airQualityLabel ?? ""}
              </strong>
              <small>湿度 {briefing?.weather.humidityPercent ?? "—"}%</small>
            </span>
          </div>
          <div className="header-status">
            <span className="status-dot" />
            {briefing?.weather.provider === "open-meteo" &&
            !briefing.weather.isFallback
              ? "实时数据"
              : "本地降级"}
          </div>
        </div>
      </header>

      <div className="dashboard" id="top">
        <aside className="sidebar">
          <DateCard briefing={briefing} />
          <BriefingCard
            key={city}
            briefing={briefing}
            onBriefing={() => void sendMessage("给我今天的简报")}
            disabled={sending}
            city={city}
            locating={locating}
            locationMessage={locationMessage}
            locationPermission={locationPermission}
            onLocate={handleLocate}
            onManualCity={handleManualCity}
            onSpeak={speakText}
            speaking={voiceStatus === "speaking"}
          />
        </aside>

        <div className="assistant-layout">
          <section className="workspace">
            <div className="workspace__intro">
              <div>
                <p className="kicker">CALENDAR ASSISTANT</p>
                <h1>
                  把要做的事，<em>自然地说出来。</em>
                </h1>
              </div>
              <div className="today-stat">
                <strong>{todayEventCount}</strong>
                <span>今日安排</span>
              </div>
            </div>

            <section className="conversation-panel" aria-label="日历对话">
              <div className="conversation-panel__bar">
                <div>
                  <span className="assistant-avatar" aria-hidden="true">
                    助
                  </span>
                  <div>
                    <strong>日历助理</strong>
                    <small>
                      {statusText}
                      <span
                        className={`voice-mode-badge voice-mode-badge--${voiceMode}`}
                      >
                        {voiceMode === "enhanced"
                          ? "高准确率语音"
                          : voiceMode === "checking"
                            ? "检查语音中"
                            : "基础语音"}
                      </span>
                    </small>
                  </div>
                </div>
                <div className="conversation-tools">
                  <button
                    type="button"
                    onClick={() => speakText(lastAssistantText)}
                    disabled={voiceStatus === "speaking"}
                    title="重新播报上一条助理回复"
                  >
                    🔊 重播
                  </button>
                  {voiceStatus === "speaking" && (
                    <button type="button" onClick={stopSpeaking}>
                      ■ 停止
                    </button>
                  )}
                  {voiceStatus === "listening" && (
                    <button type="button" onClick={cancelVoiceInput}>
                      × 取消录音
                    </button>
                  )}
                  <label>
                    <input
                      type="checkbox"
                      checked={autoSpeak}
                      onChange={(event) => setAutoSpeak(event.target.checked)}
                    />
                    自动播报
                  </label>
                  <span className="safe-label">先确认 · 后写入</span>
                </div>
              </div>

              <div className="message-list" aria-live="polite">
                {messages.map((message) => (
                  <div
                    className={`message message--${message.role}`}
                    key={message.id}
                  >
                    <span>{message.role === "assistant" ? "助" : "我"}</span>
                    <p>{message.text}</p>
                  </div>
                ))}
                {sending && (
                  <div className="message message--assistant">
                    <span>助</span>
                    <p className="typing" aria-label="正在回复">
                      <i />
                      <i />
                      <i />
                    </p>
                  </div>
                )}
              </div>

              {pending && (
                <PendingCard
                  pending={pending}
                  onConfirm={() => void sendMessage("确认")}
                  onCancel={() => void sendMessage("取消")}
                  disabled={sending}
                />
              )}

              <div className="quick-prompts" aria-label="快捷示例">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    type="button"
                    key={prompt}
                    onClick={() => void sendMessage(prompt)}
                    disabled={sending}
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              <form className="assistant-form" onSubmit={handleSubmit}>
                <button
                  className={`voice-button voice-button--${voiceStatus}`}
                  type="button"
                  onClick={handleVoiceInput}
                  disabled={
                    sending ||
                    voiceStatus === "speaking" ||
                    voiceStatus === "processing" ||
                    voiceMode === "checking"
                  }
                  aria-label={
                    voiceStatus === "listening"
                      ? "停止语音输入"
                      : "开始中文语音输入"
                  }
                  aria-pressed={voiceStatus === "listening"}
                  title="点击开始说话，识别结果会先进入输入框"
                >
                  <span aria-hidden="true">
                    {voiceStatus === "listening" ? "■" : "⌁"}
                  </span>
                </button>
                <label className="sr-only" htmlFor="assistant-input">
                  输入日历需求
                </label>
                <input
                  id="assistant-input"
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder="例如：明天下午三点提醒我交作业"
                  maxLength={500}
                  disabled={sending}
                  autoComplete="off"
                />
                <button type="submit" disabled={sending || !input.trim()}>
                  发送
                  <span aria-hidden="true">↗</span>
                </button>
              </form>
              <p
                className={`voice-message voice-message--${voiceStatus}`}
                aria-live="polite"
              >
                <span aria-hidden="true">
                  {voiceStatus === "listening" ? "●" : "◌"}
                </span>
                <span>
                  {voiceMessage}
                  {voiceStatus === "listening" && voiceMode === "enhanced"
                    ? ` ${formatRecordingDuration(recordingSeconds)}`
                    : ""}
                </span>
              </p>
              {error && <p className="error-banner">{error}</p>}
            </section>
          </section>

          <aside className="agenda-column">
            <Agenda events={events} loading={false} />
            <section className="safety-note">
              <span aria-hidden="true">✓</span>
              <div>
                <strong>你的日历由本机保存</strong>
                <p>创建、修改和删除只有在你确认后才会写入。</p>
              </div>
            </section>
            <EncouragementNote
              briefing={briefing}
              onSpeak={speakText}
              speaking={voiceStatus === "speaking"}
            />
          </aside>
        </div>

        <WeeklyForecast briefing={briefing} />
      </div>
    </main>
  );
}
