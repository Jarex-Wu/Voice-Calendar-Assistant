import { describe, expect, it, vi } from "vitest";
import { MockWeatherProvider } from "@/lib/weather/mock-weather-provider";
import { OpenMeteoWeatherProvider } from "@/lib/weather/open-meteo-weather-provider";
import { WeatherService } from "@/lib/weather/weather-service";

const weatherPayload = {
  timezone: "Asia/Shanghai",
  current: {
    time: "2026-07-29T22:00",
    temperature_2m: 30.4,
    relative_humidity_2m: 76,
    apparent_temperature: 35.1,
    is_day: 0,
    precipitation: 0,
    weather_code: 2,
    wind_speed_10m: 8.5
  },
  daily: {
    time: [
      "2026-07-29",
      "2026-07-30",
      "2026-07-31",
      "2026-08-01",
      "2026-08-02",
      "2026-08-03",
      "2026-08-04"
    ],
    temperature_2m_max: [34.2, 33.1, 32.8, 31.6, 32.3, 33.5, 34],
    temperature_2m_min: [27.1, 26.8, 26.2, 25.9, 26, 26.4, 27],
    precipitation_probability_max: [45, 60, 70, 55, 32, 20, 18],
    weather_code: [2, 61, 95, 80, 3, 1, 0]
  }
};

const airPayload = {
  current: {
    time: "2026-07-29T22:00",
    us_aqi: 62,
    pm10: 31.4,
    pm2_5: 18.2,
    uv_index: 0
  }
};

function providerWithFetch(fetchImpl: typeof fetch) {
  return new OpenMeteoWeatherProvider({
    weatherUrl: "https://api.open-meteo.test/v1/forecast",
    airQualityUrl: "https://air.open-meteo.test/v1/air-quality",
    geocodingUrl: "https://geocoding.open-meteo.test/v1/search",
    defaultCity: "上海",
    defaultLatitude: 31.23,
    defaultLongitude: 121.47,
    fetchImpl
  });
}

describe("Open-Meteo 真实天气 Provider", () => {
  it("合并当前天气、湿度和空气质量", async () => {
    const requestedUrls: string[] = [];
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = new URL(String(input));
      requestedUrls.push(url.toString());
      const payload = url.hostname.startsWith("air.")
        ? airPayload
        : weatherPayload;
      return new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }) as unknown as typeof fetch;
    const provider = providerWithFetch(fetchMock);
    const result = await provider.getDailyForecast({
      city: "东莞市",
      date: "2026-07-29",
      latitude: 23.02,
      longitude: 113.75
    });

    expect(result).toMatchObject({
      locationName: "东莞市",
      condition: "多云",
      icon: "⛅",
      temperatureC: 30.4,
      apparentTemperatureC: 35.1,
      humidityPercent: 76,
      precipitationProbability: 45,
      airQualityIndex: 62,
      airQualityLabel: "良",
      pm25: 18.2,
      pm10: 31.4,
      provider: "open-meteo",
      isFallback: false
    });
    expect(result.forecast).toHaveLength(7);
    expect(result.forecast[0]).toEqual({
      date: "2026-07-29",
      condition: "多云",
      weatherCode: 2,
      icon: "⛅",
      minTemperatureC: 27.1,
      maxTemperatureC: 34.2,
      precipitationProbability: 45
    });
    const weatherRequestUrl = new URL(
      requestedUrls.find((url) => url.includes("api.open-meteo.test")) ?? ""
    );
    expect(weatherRequestUrl.searchParams.get("forecast_days")).toBe("7");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("手动城市会先解析坐标并优先选择同名城市", async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = new URL(String(input));
      if (url.hostname.startsWith("geocoding.")) {
        expect(url.searchParams.get("name")).toBe("东莞");
        return new Response(
          JSON.stringify({
            results: [
              {
                name: "东莞市",
                latitude: 23.018,
                longitude: 113.745,
                population: 9644871
              }
            ]
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      const payload = url.hostname.startsWith("air.")
        ? airPayload
        : weatherPayload;
      return new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }) as unknown as typeof fetch;
    const provider = providerWithFetch(fetchMock);
    const result = await provider.getDailyForecast({
      city: "东莞",
      date: "2026-07-29"
    });
    expect(result.locationName).toBe("东莞市");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("城市带行政区后缀无结果时会自动尝试原名", async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = new URL(String(input));
      if (url.hostname.startsWith("geocoding.")) {
        const name = url.searchParams.get("name");
        return new Response(
          JSON.stringify(
            name === "北京"
              ? {
                  results: [
                    {
                      name: "北京",
                      latitude: 39.9075,
                      longitude: 116.3972,
                      population: 18_960_744
                    }
                  ]
                }
              : {}
          ),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      const payload = url.hostname.startsWith("air.")
        ? airPayload
        : weatherPayload;
      return new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }) as unknown as typeof fetch;
    const provider = providerWithFetch(fetchMock);
    const result = await provider.getDailyForecast({
      city: "北京市",
      date: "2026-07-29"
    });
    expect(result.locationName).toBe("北京");
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("真实 Provider 失败时明确回退 Mock", async () => {
    const failedFetch = vi.fn(async () => {
      throw new Error("network down");
    }) as unknown as typeof fetch;
    const service = new WeatherService(
      providerWithFetch(failedFetch),
      new MockWeatherProvider()
    );
    const result = await service.getWeather("2026-07-29", "东莞");
    expect(result.provider).toBe("mock");
    expect(result.isFallback).toBe(true);
    expect(result.locationName).toBe("东莞");
    expect(result.forecast).toHaveLength(7);
  });
});
