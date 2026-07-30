import { config } from "@/lib/config";
import { LocationService } from "@/lib/location/location-service";
import { MockLocationProvider } from "@/lib/location/mock-location-provider";
import { NominatimLocationProvider } from "@/lib/location/nominatim-location-provider";

const provider =
  config.GEOCODING_PROVIDER === "mock"
    ? new MockLocationProvider()
    : new NominatimLocationProvider({
        baseUrl: config.NOMINATIM_BASE_URL,
        userAgent: config.NOMINATIM_USER_AGENT
      });

export const locationService = new LocationService(provider);
