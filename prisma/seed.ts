import "dotenv/config";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { DateTime } from "luxon";
import { PrismaClient } from "../generated/prisma/client";

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL ?? "file:./dev.db"
});
const prisma = new PrismaClient({ adapter });

async function main() {
  const count = await prisma.calendarEvent.count();
  if (count > 0) return;

  const tomorrow = DateTime.now().setZone("Asia/Shanghai").plus({ days: 1 });
  await prisma.calendarEvent.createMany({
    data: [
      {
        title: "产品讨论",
        startAt: tomorrow.set({ hour: 10, minute: 0 }).toJSDate(),
        endAt: tomorrow.set({ hour: 11, minute: 0 }).toJSDate(),
        timezone: "Asia/Shanghai",
        reminderMinutes: 30,
        originalUserText: "示例数据"
      },
      {
        title: "提交课程作业",
        startAt: tomorrow.set({ hour: 15, minute: 0 }).toJSDate(),
        endAt: tomorrow.set({ hour: 15, minute: 15 }).toJSDate(),
        timezone: "Asia/Shanghai",
        reminderMinutes: 30,
        originalUserText: "示例数据"
      }
    ]
  });
}

main().finally(async () => {
  await prisma.$disconnect();
});
