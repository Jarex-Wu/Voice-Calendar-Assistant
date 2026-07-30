import type { ResolvedLocation } from "@/lib/domain/types";
import type {
  Coordinates,
  LocationProvider
} from "@/lib/location/location-provider";
import {
  nominatimReverseResponseSchema,
  nominatimSearchResponseSchema
} from "@/lib/validation/schemas";

type NominatimOptions = {
  baseUrl: string;
  userAgent: string;
  timeoutMs?: number;
  minIntervalMs?: number;
  fetchImpl?: typeof fetch;
};

export class NominatimLocationProvider implements LocationProvider {
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private readonly minIntervalMs: number;
  private lastRequestAt = 0;
  private requestQueue: Promise<void> = Promise.resolve();

  constructor(private readonly options: NominatimOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 6_000;
    this.minIntervalMs = options.minIntervalMs ?? 1_050;
  }

  private async request(url: URL): Promise<Response> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      let response: Response | undefined;
      const current = this.requestQueue.then(async () => {
        const waitMs = Math.max(
          0,
          this.minIntervalMs - (Date.now() - this.lastRequestAt)
        );
        if (waitMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, waitMs));
        }
        response = await this.fetchImpl(url, {
          headers: {
            Accept: "application/json",
            "Accept-Language": "zh-CN",
            "User-Agent": this.options.userAgent
          },
          signal: controller.signal
        });
        this.lastRequestAt = Date.now();
      });
      this.requestQueue = current.then(
        () => undefined,
        () => undefined
      );
      await current;
      if (!response) throw new Error("城市解析服务没有返回结果");
      if (!response.ok) {
        throw new Error(`城市解析服务返回 ${response.status}`);
      }
      return response;
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error("城市解析超时，请手动输入城市");
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  private resolvedLocation(
    data: {
      display_name?: string;
      address: {
        city?: string;
        town?: string;
        village?: string;
        municipality?: string;
        county?: string;
        state_district?: string;
        state?: string;
        country?: string;
        country_code?: string;
      };
    },
    coordinates: Coordinates
  ): ResolvedLocation {
      const address = data.address;
      const cityFromChineseAddress =
        address.country_code?.toLowerCase() === "cn"
          ? data.display_name
              ?.split(",")
              .map((part) => part.trim())
              .find((part) => /市$/.test(part))
          : undefined;
      const city =
        cityFromChineseAddress ??
        address.city ??
        address.town ??
        address.municipality ??
        address.village ??
        address.county ??
        address.state_district ??
        address.state;

      if (!city) {
        throw new Error("无法从当前位置识别城市");
      }

      return {
        city,
        province: address.state ?? null,
        country: address.country ?? null,
        countryCode: address.country_code?.toUpperCase() ?? null,
        source: "nominatim",
        latitude: Number(coordinates.latitude.toFixed(3)),
        longitude: Number(coordinates.longitude.toFixed(3)),
        resolvedAt: new Date().toISOString()
      };
  }

  async reverseGeocode(input: Coordinates): Promise<ResolvedLocation> {
    const url = new URL("/reverse", this.options.baseUrl);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("lat", String(input.latitude));
    url.searchParams.set("lon", String(input.longitude));
    url.searchParams.set("zoom", "10");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("accept-language", "zh-CN");
    const response = await this.request(url);
    const data = nominatimReverseResponseSchema.parse(await response.json());
    return this.resolvedLocation(data, input);
  }

  async searchCity(city: string): Promise<ResolvedLocation> {
    const url = new URL("/search", this.options.baseUrl);
    const normalized =
      /(?:市|县|区|州|盟|旗)$/.test(city) || /^(?:香港|澳门)$/.test(city)
        ? city
        : `${city}市`;
    url.searchParams.set("q", `${normalized} 中国`);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("limit", "1");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("accept-language", "zh-CN");
    const response = await this.request(url);
    const results = nominatimSearchResponseSchema.parse(await response.json());
    const match = results[0];
    if (!match) throw new Error(`没有找到城市“${city}”`);
    const coordinates = {
      latitude: Number(match.lat),
      longitude: Number(match.lon)
    };
    return this.resolvedLocation(match, coordinates);
  }
}
