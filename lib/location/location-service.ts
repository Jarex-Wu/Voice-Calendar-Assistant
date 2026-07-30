import type { ResolvedLocation } from "@/lib/domain/types";
import type {
  Coordinates,
  LocationProvider
} from "@/lib/location/location-provider";
import {
  citySchema,
  coordinatesSchema
} from "@/lib/validation/schemas";

type CacheEntry = {
  value: ResolvedLocation;
  expiresAt: number;
};

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;

export class LocationService {
  private readonly cache = new Map<string, CacheEntry>();
  private readonly cityCache = new Map<string, CacheEntry>();

  constructor(private readonly provider: LocationProvider) {}

  async resolveCity(input: Coordinates): Promise<ResolvedLocation> {
    const valid = coordinatesSchema.parse(input);
    const privacyReduced = {
      latitude: Number(valid.latitude.toFixed(3)),
      longitude: Number(valid.longitude.toFixed(3))
    };
    const key = `${privacyReduced.latitude},${privacyReduced.longitude}`;
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    const result = await this.provider.reverseGeocode(privacyReduced);
    if (this.cache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) this.cache.delete(oldestKey);
    }
    this.cache.set(key, {
      value: result,
      expiresAt: Date.now() + CACHE_TTL_MS
    });
    return result;
  }

  async searchCity(city: string): Promise<ResolvedLocation> {
    const validCity = citySchema.parse(city);
    const key = validCity.toLocaleLowerCase("zh-CN");
    const cached = this.cityCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }
    const result = await this.provider.searchCity(validCity);
    this.cityCache.set(key, {
      value: result,
      expiresAt: Date.now() + CACHE_TTL_MS
    });
    return result;
  }
}
