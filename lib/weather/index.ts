import { config } from "@/lib/config";
import { MockWeatherProvider } from "@/lib/weather/mock-weather-provider";
import { OpenMeteoWeatherProvider } from "@/lib/weather/open-meteo-weather-provider";
import { WeatherService } from "@/lib/weather/weather-service";

const fallbackProvider = new MockWeatherProvider();
const provider =
  config.WEATHER_PROVIDER === "open-meteo"
    ? new OpenMeteoWeatherProvider({
        weatherUrl: config.OPEN_METEO_WEATHER_URL,
        airQualityUrl: config.OPEN_METEO_AIR_URL,
        geocodingUrl: config.OPEN_METEO_GEOCODING_URL,
        defaultCity: config.DEFAULT_CITY,
        defaultLatitude: config.DEFAULT_LATITUDE,
        defaultLongitude: config.DEFAULT_LONGITUDE,
        timeoutMs: config.WEATHER_TIMEOUT_MS
      })
    : fallbackProvider;

export const weatherService = new WeatherService(
  provider,
  config.WEATHER_PROVIDER === "open-meteo" ? fallbackProvider : undefined
);
