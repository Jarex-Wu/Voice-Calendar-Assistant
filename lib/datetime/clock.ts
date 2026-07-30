import { DateTime } from "luxon";
import { config } from "@/lib/config";

export interface Clock {
  now(timezone?: string): DateTime;
}

export class SystemClock implements Clock {
  now(timezone = config.DEFAULT_TIMEZONE): DateTime {
    return DateTime.now().setZone(timezone);
  }
}

export class FixedClock implements Clock {
  constructor(private readonly instant: string) {}

  now(timezone = config.DEFAULT_TIMEZONE): DateTime {
    return DateTime.fromISO(this.instant, { setZone: true }).setZone(timezone);
  }
}
