import type { WeatherResult } from "@/lib/domain/types";

export type LocationInput = {
  city?: string;
  date: string;
  latitude?: number;
  longitude?: number;
};

export interface WeatherProvider {
  getCurrentWeather(input: LocationInput): Promise<WeatherResult>;
  getDailyForecast(input: LocationInput): Promise<WeatherResult>;
}
