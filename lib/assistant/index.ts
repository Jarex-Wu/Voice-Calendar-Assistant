import { ConversationManager } from "@/lib/assistant/conversation-manager";
import { dailyBriefingService } from "@/lib/briefing";
import { calendarService } from "@/lib/calendar";
import { SystemClock } from "@/lib/datetime/clock";
import { weatherService } from "@/lib/weather";

export const conversationManager = new ConversationManager(
  calendarService,
  weatherService,
  dailyBriefingService,
  new SystemClock()
);
