import { DateTime } from "luxon";
import type { WeatherResult } from "@/lib/domain/types";
import type {
  LocationInput,
  WeatherProvider
} from "@/lib/weather/weather-provider";
import {
  openMeteoAirQualityResponseSchema,
  openMeteoGeocodingResponseSchema,
  openMeteoWeatherResponseSchema
} from "@/lib/validation/schemas";
import {
  airQualityLabel,
  weatherPresentation
} from "@/lib/weather/weather-code";

type OpenMeteoOptions = {
  weatherUrl: string;
  airQualityUrl: string;
  geocodingUrl: string;
  defaultCity: string;
  defaultLatitude: number;
  defaultLongitude: number;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
};

type Coordinates = {
  latitude: number;
  longitude: number;
  locationName: string;
};

function citySearchTerms(city: string): string[] {
  const cleaned = city.trim();
  const withoutSuffix = cleaned.replace(/(?:市|县|区|州|盟|旗)$/u, "");
  const alternate =
    withoutSuffix === cleaned ? `${cleaned}市` : withoutSuffix;
  return alternate && alternate !== cleaned
    ? [cleaned, alternate]
    : [cleaned];
}

function sameCityName(left: string, right: string) {
  const normalize = (value: string) =>
    value.trim().replace(/(?:市|县|区|州|盟|旗)$/u, "");
  return normalize(left) === normalize(right);
}

export class OpenMeteoWeatherProvider implements WeatherProvider {
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private readonly geocodeCache = new Map<string, Coordinates>();

  constructor(private readonly options: OpenMeteoOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 7_000;
  }

  private async fetchJson(url: URL): Promise<unknown> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImpl(url, {
        headers: { Accept: "application/json" },
        signal: controller.signal
      });
      if (!response.ok) {
        throw new Error(`天气数据服务返回 ${response.status}`);
      }
      return await response.json();
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error("天气数据请求超时");
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  private async coordinates(input: LocationInput): Promise<Coordinates> {
    if (input.latitude !== undefined && input.longitude !== undefined) {
      return {
        latitude: Number(input.latitude.toFixed(2)),
        longitude: Number(input.longitude.toFixed(2)),
        locationName: input.city ?? "当前位置"
      };
    }

    const city = input.city?.trim() || this.options.defaultCity;
    if (city === this.options.defaultCity) {
      return {
        latitude: this.options.defaultLatitude,
        longitude: this.options.defaultLongitude,
        locationName: city
      };
    }
    const cached = this.geocodeCache.get(city);
    if (cached) return cached;

    let candidates: Array<{
      name: string;
      latitude: number;
      longitude: number;
      population?: number;
    }> = [];
    for (const term of citySearchTerms(city)) {
      const url = new URL(this.options.geocodingUrl);
      url.searchParams.set("name", term);
      url.searchParams.set("count", "5");
      url.searchParams.set("language", "zh");
      const data = openMeteoGeocodingResponseSchema.parse(
        await this.fetchJson(url)
      );
      candidates = data.results ?? [];
      if (candidates.length > 0) break;
    }
    const result =
      candidates.find((candidate) => sameCityName(candidate.name, city)) ??
      candidates.sort(
        (left, right) => (right.population ?? 0) - (left.population ?? 0)
      )[0];
    if (!result) {
      throw new Error(`没有找到城市“${city}”`);
    }
    const resolved = {
      latitude: result.latitude,
      longitude: result.longitude,
      locationName: result.name
    };
    this.geocodeCache.set(city, resolved);
    return resolved;
  }

  private async result(input: LocationInput): Promise<WeatherResult> {
    const place = await this.coordinates(input);
    const weatherUrl = new URL(this.options.weatherUrl);
    weatherUrl.searchParams.set("latitude", String(place.latitude));
    weatherUrl.searchParams.set("longitude", String(place.longitude));
    weatherUrl.searchParams.set(
      "current",
      [
        "temperature_2m",
        "relative_humidity_2m",
        "apparent_temperature",
        "is_day",
        "precipitation",
        "weather_code",
        "wind_speed_10m"
      ].join(",")
    );
    weatherUrl.searchParams.set(
      "daily",
      [
        "temperature_2m_max",
        "temperature_2m_min",
        "precipitation_probability_max",
        "weather_code"
      ].join(",")
    );
    weatherUrl.searchParams.set("timezone", "auto");
    weatherUrl.searchParams.set("forecast_days", "7");

    const airUrl = new URL(this.options.airQualityUrl);
    airUrl.searchParams.set("latitude", String(place.latitude));
    airUrl.searchParams.set("longitude", String(place.longitude));
    airUrl.searchParams.set(
      "current",
      ["us_aqi", "pm10", "pm2_5", "uv_index"].join(",")
    );
    airUrl.searchParams.set("timezone", "auto");

    const [weatherData, airData] = await Promise.all([
      this.fetchJson(weatherUrl).then((value) =>
        openMeteoWeatherResponseSchema.parse(value)
      ),
      this.fetchJson(airUrl).then((value) =>
        openMeteoAirQualityResponseSchema.parse(value)
      )
    ]);

    const requestedIndex = weatherData.daily.time.indexOf(input.date);
    const dayIndex = requestedIndex >= 0 ? requestedIndex : 0;
    const weatherCode =
      weatherData.daily.weather_code[dayIndex] ??
      weatherData.current.weather_code;
    const isDay = weatherData.current.is_day === 1;
    const presentation = weatherPresentation(weatherCode, isDay);
    const aqi = airData.current.us_aqi;
    const forecast = weatherData.daily.time.slice(0, 7).map((date, index) => {
      const dailyCode =
        weatherData.daily.weather_code[index] ??
        weatherData.current.weather_code;
      const dailyPresentation = weatherPresentation(dailyCode, true);
      return {
        date,
        condition: dailyPresentation.condition,
        weatherCode: dailyCode,
        icon: dailyPresentation.icon,
        minTemperatureC:
          weatherData.daily.temperature_2m_min[index] ??
          weatherData.current.temperature_2m,
        maxTemperatureC:
          weatherData.daily.temperature_2m_max[index] ??
          weatherData.current.temperature_2m,
        precipitationProbability:
          weatherData.daily.precipitation_probability_max[index] ?? 0
      };
    });

    return {
      locationName: place.locationName,
      date: input.date,
      condition: presentation.condition,
      weatherCode,
      icon: presentation.icon,
      isDay,
      temperatureC: weatherData.current.temperature_2m,
      apparentTemperatureC: weatherData.current.apparent_temperature,
      minTemperatureC:
        weatherData.daily.temperature_2m_min[dayIndex] ??
        weatherData.current.temperature_2m,
      maxTemperatureC:
        weatherData.daily.temperature_2m_max[dayIndex] ??
        weatherData.current.temperature_2m,
      precipitationProbability:
        weatherData.daily.precipitation_probability_max[dayIndex] ?? 0,
      precipitationMm: weatherData.current.precipitation,
      humidityPercent: weatherData.current.relative_humidity_2m,
      windSpeedKph: weatherData.current.wind_speed_10m,
      airQualityIndex: aqi,
      airQualityLabel: airQualityLabel(aqi),
      pm25: airData.current.pm2_5,
      pm10: airData.current.pm10,
      uvIndex: airData.current.uv_index,
      provider: "open-meteo",
      isFallback: false,
      dataUpdatedAt:
        DateTime.fromISO(weatherData.current.time, {
          zone: weatherData.timezone
        }).toISO() ?? new Date().toISOString(),
      forecast
    };
  }

  getCurrentWeather(input: LocationInput): Promise<WeatherResult> {
    return this.result(input);
  }

  getDailyForecast(input: LocationInput): Promise<WeatherResult> {
    return this.result(input);
  }
}
