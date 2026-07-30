import { Solar } from "lunar-typescript";
import { DateTime } from "luxon";
import type { DateInfo } from "@/lib/domain/types";

const WEEKDAYS = [
  "星期一",
  "星期二",
  "星期三",
  "星期四",
  "星期五",
  "星期六",
  "星期日"
] as const;

const INTERNATIONAL_DAYS: Record<string, string[]> = {
  "02-14": ["情人节"],
  "03-08": ["国际妇女节"],
  "03-12": ["植树节"],
  "04-22": ["世界地球日"],
  "05-04": ["青年节"],
  "05-12": ["国际护士节"],
  "06-01": ["儿童节"],
  "07-29": ["国际老虎日"],
  "09-10": ["教师节"],
  "10-24": ["联合国日"],
  "12-05": ["国际志愿人员日"]
};

export function getDateInfo(dateTime: DateTime): DateInfo {
  const local = dateTime.setLocale("zh-CN");
  const solar = Solar.fromYmd(local.year, local.month, local.day);
  const lunar = solar.getLunar();
  const key = local.toFormat("MM-dd");
  const holidays = new Set<string>([
    ...solar.getFestivals().map((festival) =>
      festival === "元旦节" ? "元旦" : festival
    ),
    ...lunar.getFestivals(),
    ...(INTERNATIONAL_DAYS[key] ?? [])
  ]);

  return {
    isoDate: local.toISODate() ?? "",
    displayDate: `${local.year}年${local.month}月${local.day}日`,
    weekday: WEEKDAYS[local.weekday - 1],
    time: local.toFormat("HH:mm"),
    lunarDate: `农历${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`,
    zodiac: `${lunar.getYearShengXiao()}年`,
    solarTerm: lunar.getJieQi() || null,
    holidays: [...holidays].filter(Boolean)
  };
}
