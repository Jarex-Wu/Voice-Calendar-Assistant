# 语音智能日历 ([OpenAI Developers][1]) 开发执行文档

**文档版本：** V1.0
**项目代号：** Voice Calendar
**主要语言：** 简体中文
**目标平台：** Web 浏览器，后续扩展移动端
**默认时区：** Asia/Shanghai，可由用户修改
**开发方式：** 使用 Codex 分阶段完成

---

# 一、项目背景

传统日历工具主要依赖点击、输入和表单操作。用户在开车、做饭、走路、整理工作或不方便操作屏幕时，很难快速管理日程。

本项目计划开发一个以语音交互为核心的智能日历工具。用户不需要了解复杂的日历界面，只需要像与助理交流一样说话，就可以完成日期查询、日程查看、事件创建、事件修改、提醒设置、天气查询和每日简报。

典型对话如下：

> 用户：今天是多少号？

> 系统：今天是 2026 年 7 月 29 日，星期三，农历六月十六。

> 用户：今天有什么重要节日？

> 系统：今天没有全国性法定节日。今天是国际老虎日。

> 用户：今天天气怎么样？

> 系统：今天可能有阵雨，出门记得带伞。空气比较干燥，注意补水。

> 用户：明天下午三点提醒我交课程作业。

> 系统：好的，准备为你创建“交课程作业”，时间是明天下午 3 点。需要提前多久提醒？

> 用户：提前半小时。

> 系统：确认在明天下午 3 点创建“交课程作业”，提前 30 分钟提醒吗？

> 用户：确认。

> 系统：已经创建。

产品重点不是简单地把语音转换成文字，而是理解用户的意图、时间表达、上下文和不完整信息，并可靠地执行真实日历操作。

---

# 二、项目目标

## 2.1 核心目标

开发一个以中文语音交互为主要入口的日历管理工具，实现：

1. 查询公历日期、星期、农历、生肖、节气和节日。
2. 查询今天、明天、本周或指定日期的日程。
3. 使用自然语言创建日历事件。
4. 使用自然语言修改或删除事件。
5. 创建一次性提醒和重复提醒。
6. 获取包含日期、天气、节日和日程的每日语音简报。
7. 根据天气数据生成带伞、防晒、保暖和补水等生活建议。
8. 支持连续对话和上下文理解。
9. 对模糊命令主动追问。
10. 对创建、修改、删除等操作进行确认。
11. 确保系统不会在真实操作失败时错误地声称操作成功。

## 2.2 非目标

第一版暂不重点实现：

1. 企业级多人会议室预订。
2. 复杂团队权限管理。
3. 自动给联系人发送会议邀请。
4. 跨多个企业日历进行复杂冲突协调。
5. 基于医疗数据提供健康诊断。
6. 完全自动执行未经用户确认的删除操作。
7. 在用户未授权的情况下读取位置、麦克风或日历。

---

# 三、目标用户与真实需求

## 3.1 目标用户

主要用户包括：

* 日程较多的学生。
* 日常会议较多的职场用户。
* 不熟悉复杂日历软件的用户。
* 经常在移动状态下管理日程的用户。
* 希望获得每日生活提示的用户。
* 需要无障碍语音操作的用户。

## 3.2 用户痛点

### 痛点一：创建日程步骤过多

传统流程通常需要打开应用、点击日期、填写标题、选择时间、设置提醒并保存。

用户希望直接说：

> 下周一上午十点提醒我参加答辩。

### 痛点二：自然语言时间复杂

用户不会总是说完整的标准日期，常见表达包括：

* 明天下午。
* 后天早上。
* 下周一。
* 这个周末。
* 晚一点。
* 下班后。
* 午饭前。
* 两小时以后。
* 每个月最后一个星期五。

系统必须正确理解这些表达，或者在无法确定时追问。

### 痛点三：用户经常忘记天气和生活准备

用户查看日历时，也可能希望知道：

* 是否需要带伞。
* 是否需要防晒。
* 是否应该多穿衣服。
* 空气是否干燥。
* 是否适合户外活动。

天气提示应与当天行程结合，而不是单独展示一堆气象数据。

### 痛点四：语音识别可能产生错误

例如：

> “下午四点开会”可能被识别为“下午十点开会”。

因此，涉及时间和写操作时，必须向用户复述关键信息。

### 痛点五：删除命令可能不明确

用户说：

> 删除明天的会议。

但明天可能有多个会议，系统不能任意删除，必须列出候选事件并让用户选择。

---

# 四、产品设计原则

## 4.1 语音优先，屏幕辅助

主要功能应当通过语音完成，但页面同时显示：

* 用户语音转写结果。
* 系统识别到的意图。
* 解析出的日期和时间。
* 即将执行的操作。
* 操作最终结果。

这样既能方便用户，也有利于开发和调试。

## 4.2 先确认，后写入

查询日期、天气和日程属于只读操作，可以直接执行。

以下操作默认需要确认：

* 创建事件。
* 修改事件。
* 删除事件。
* 批量调整事件。
* 创建重复事件。
* 删除重复事件系列。

## 4.3 不确定时必须追问

系统不得静默猜测关键字段。

例如：

> 用户：明天下午提醒我开会。

系统应问：

> 明天下午几点？

而不是直接假设为下午 3 点。

## 4.4 后端结果是唯一事实来源

模型只能建议调用某个工具，不能自己声称数据库已经修改。

正确流程：

```text
用户命令
→ 模型解析意图
→ 用户确认
→ 后端调用日历工具
→ 后端返回真实执行结果
→ 系统播报结果
```

只有当后端返回成功时，系统才可以说“已经创建”或“已经删除”。

## 4.5 外部服务必须支持降级

天气、语音或外部日历暂时不可用时，基础日历功能仍应能够运行。

例如：

* 天气接口失败：仍然播报日期和日程。
* OpenAI API 未配置：允许用户使用文字模式。
* Google Calendar 未授权：使用本地日历。
* 定位被拒绝：让用户手动选择城市。

---

# 五、功能范围

# 5.1 MVP 第一版功能

第一版必须实现：

### 日期信息

* 当前公历日期。
* 星期。
* 当前时间。
* 用户时区。
* 农历日期。
* 生肖。
* 二十四节气。
* 中国法定节日。
* 常见国际纪念日。
* 用户自定义纪念日。

### 本地日历管理

* 创建事件。
* 查询事件。
* 修改事件。
* 删除事件。
* 设置提醒。
* 全天事件。
* 跨天事件。
* 简单重复事件。
* 根据关键词搜索事件。

### 自然语言理解

* 今天、明天、后天。
* 昨天、前天。
* 本周、下周。
* 周一至周日。
* 上午、中午、下午、晚上。
* 一小时后、两天后。
* 指定年月日。
* 农历日期查询。
* 基本上下文理解。

### 天气能力

* 当前天气。
* 当日最高和最低温度。
* 降雨概率。
* 空气湿度。
* 风力。
* 简单生活建议。

### 语音能力

* 点击按钮开始录音。
* 语音转文字。
* 文字意图解析。
* 系统文字回复。
* 文字转语音播放。
* 支持关闭语音播放。
* 支持文字输入作为备用方式。

### 每日简报

简报内容包括：

* 今天的日期和星期。
* 农历日期。
* 节气与重要节日。
* 当天天气。
* 重要生活建议。
* 今日事件数量。
* 最近的一个事件。
* 是否存在时间冲突。

## 5.2 第二版功能

第二版可以实现：

* Google Calendar OAuth 登录。
* Google Calendar 事件同步。
* Microsoft Outlook Calendar。
* 实时连续语音对话。
* 用户打断系统播报。
* 多轮语音修改。
* 更复杂的重复规则。
* 地点到出发时间提醒。
* 多城市天气。
* 桌面通知和移动端推送。
* 日程冲突智能建议。
* 联系人和参会人识别。

---

# 六、核心用户场景

## 场景一：查询日期

用户：

> 今天几号？

系统：

> 今天是 2026 年 7 月 29 日，星期三。

## 场景二：查询农历

用户：

> 今天农历是多少？

系统：

> 今天是农历六月十六。

## 场景三：查询节日

用户：

> 今天是什么节日？

系统应区分：

* 法定节日。
* 传统节日。
* 国际纪念日。
* 用户自定义纪念日。

## 场景四：查看日程

用户：

> 今天有什么安排？

系统：

> 今天有两项安排。上午 10 点是产品讨论会，下午 3 点需要提交课程作业。

## 场景五：创建日程

用户：

> 明天下午三点提醒我交作业。

系统：

> 准备在明天下午 3 点创建“交作业”。需要提前多久提醒？

用户：

> 提前半小时。

系统：

> 确认创建“交作业”，时间为明天下午 3 点，提前 30 分钟提醒吗？

用户：

> 确认。

## 场景六：修改日程

用户：

> 把明天下午的产品讨论改到四点。

如果只有一个匹配事件，系统复述并确认。

如果有多个匹配事件，系统列出候选项。

## 场景七：连续对话

用户：

> 明天下午三点安排产品讨论。

系统：

> 确认明天下午 3 点创建“产品讨论”吗？

用户：

> 改成四点。

系统应把待创建事件的时间改为下午 4 点，而不是创建第二个事件。

## 场景八：模糊时间

用户：

> 晚一点提醒我联系老师。

系统：

> 你希望今天几点提醒？

## 场景九：删除事件

用户：

> 删除明天的会议。

如果存在多个会议，系统应回答：

> 明天有三个会议：上午 9 点晨会、下午 2 点项目会、下午 4 点讨论会。你想删除哪一个？

## 场景十：每日简报

用户：

> 给我今天的简报。

系统：

> 今天是 7 月 29 日，星期三，农历六月十六。今天有两项安排，最近一项是上午 10 点的产品讨论会。下午可能有雨，出门记得带伞。

---

# 七、推荐技术架构

## 7.1 技术栈

建议使用：

```text
前端：Next.js + React + TypeScript
后端：Next.js Server API 或独立 Node.js 服务
数据库：SQLite
ORM：Prisma
数据校验：Zod
测试：Vitest + Testing Library + Playwright
日期处理：date-fns 或 Luxon
农历：可信的本地农历转换库
语音识别：OpenAI Speech-to-Text
语音合成：OpenAI Text-to-Speech
天气：WeatherProvider 抽象接口
真实日历：Google Calendar API
代码质量：ESLint + Prettier + TypeScript strict
```

Codex 可以在项目目录中检查文件、修改代码并运行本机已有的工具和命令，因此应要求它在每个阶段运行类型检查、测试和构建，而不是只生成代码。([OpenAI Developers][2])7.2 语音架构选择

第一版采用链式语音架构：

```text
浏览器录音
→ 语音转文字
→ 意图和参数解析
→ 日历工具调用
→ 生成简短回复
→ 文字转语音
```

链式架构便于保存转写结果、检查时间解析、执行确认流程和记录错误，更适合日历这种包含审批与高风险写操作的场景。OpenAI 的语音代理文档也将链式方案描述为适合需要明确中间文本、审批流程和可控业务逻辑的工作流。([OpenAI Developers][1]) 本再升级为实时语音架构：

```text
浏览器麦克风
→ 实时语音会话
→ 模型工具调用
→ 流式语音回复
```

实时模式更适合低延迟、自然打断和连续对话；实时转写还可以在用户说话过程中持续返回文字。([OpenAI Developers][3])

# 八、系统模块设计

系统分为以下模块：

## 8.1 Voice Input 模块

职责：

* 请求麦克风权限。
* 开始和停止录音。
* 显示录音状态。
* 上传音频。
* 获取语音转写结果。
* 处理麦克风拒绝和设备不可用。

## 8.2 Intent Parser 模块

职责：

* 判断用户意图。
* 提取事件标题。
* 提取日期和时间。
* 提取提醒时间。
* 提取重复规则。
* 判断是否需要追问。
* 判断是否需要确认。

## 8.3 Date Time Resolver 模块

职责：

* 将自然语言日期转换为标准时间。
* 处理用户时区。
* 识别全天事件。
* 处理跨日事件。
* 识别相对日期。
* 返回解析置信度。
* 保存原始表达。

## 8.4 Conversation Manager 模块

职责：

* 保存当前会话状态。
* 保存待确认操作。
* 识别“确认”“取消”“改到四点”等上下文命令。
* 防止重复提交。
* 在会话过期后清空待确认操作。

## 8.5 Calendar Provider 模块

统一接口：

```typescript
interface CalendarProvider {
  listEvents(input: ListEventsInput): Promise<CalendarEvent[]>;
  getEvent(eventId: string): Promise<CalendarEvent | null>;
  createEvent(input: CreateEventInput): Promise<CalendarEvent>;
  updateEvent(
    eventId: string,
    changes: UpdateEventInput
  ): Promise<CalendarEvent>;
  deleteEvent(eventId: string): Promise<void>;
}
```

实现：

```text
LocalCalendarProvider
GoogleCalendarProvider
MockCalendarProvider
```

## 8.6 Weather Provider 模块

统一接口：

```typescript
interface WeatherProvider {
  getCurrentWeather(location: LocationInput): Promise<WeatherResult>;
  getDailyForecast(
    location: LocationInput,
    date: string
  ): Promise<WeatherResult>;
}
```

实现：

```text
MockWeatherProvider
RealWeatherProvider
```

## 8.7 Lunar Calendar 模块

职责：

* 公历转农历。
* 生肖。
* 干支。
* 节气。
* 中国传统节日。

农历能力尽量通过本地库完成，不依赖网络 API，以提高稳定性。

## 8.8 Daily Briefing 模块

整合：

```text
日期
+ 农历
+ 节日
+ 天气
+ 日程
+ 冲突情况
+ 生活建议
```

最后生成简短、自然、适合语音播放的回复。

---

# 九、数据库模型

## 9.1 CalendarEvent

```typescript
type CalendarEvent = {
  id: string;
  title: string;
  description?: string;
  location?: string;

  startAt: string;
  endAt: string;
  timezone: string;
  isAllDay: boolean;

  recurrenceRule?: string;
  reminderMinutes?: number[];

  status: "confirmed" | "cancelled";
  source: "local" | "google" | "outlook";
  externalEventId?: string;

  originalUserText?: string;
  createdAt: string;
  updatedAt: string;
};
```

## 9.2 ConversationSession

```typescript
type ConversationSession = {
  id: string;
  userId: string;
  state:
    | "idle"
    | "collecting_information"
    | "awaiting_confirmation"
    | "executing"
    | "completed"
    | "failed";

  currentIntent?: string;
  pendingActionId?: string;
  contextJson?: string;

  createdAt: string;
  updatedAt: string;
  expiresAt: string;
};
```

## 9.3 PendingAction

```typescript
type PendingAction = {
  id: string;
  sessionId: string;

  actionType:
    | "create_event"
    | "update_event"
    | "delete_event"
    | "delete_event_series";

  payloadJson: string;
  confirmationSummary: string;

  status:
    | "pending"
    | "confirmed"
    | "cancelled"
    | "executed"
    | "failed";

  expiresAt: string;
  createdAt: string;
  updatedAt: string;
};
```

## 9.4 UserPreference

```typescript
type UserPreference = {
  id: string;
  userId: string;

  locale: string;
  timezone: string;
  city?: string;

  defaultEventDurationMinutes: number;
  defaultReminderMinutes: number;
  preferredVoice?: string;

  autoplayVoice: boolean;
  weatherSuggestionsEnabled: boolean;
};
```

## 9.5 Reminder

```typescript
type Reminder = {
  id: string;
  eventId: string;
  remindAt: string;
  channel: "browser" | "email" | "push";
  status: "pending" | "sent" | "failed" | "cancelled";
  sentAt?: string;
};
```

## 9.6 OperationLog

```typescript
type OperationLog = {
  id: string;
  sessionId?: string;
  action: string;
  provider: string;
  success: boolean;
  errorCode?: string;
  durationMs?: number;
  createdAt: string;
};
```

日志中不得保存原始 API Key、OAuth Token 或完整敏感音频。

---

# 十、意图与工具定义

模型不得直接生成数据库命令，只能选择预定义工具。

## 10.1 支持的意图

```typescript
type CalendarIntent =
  | "get_current_date"
  | "get_lunar_date"
  | "get_holiday_info"
  | "get_weather"
  | "get_daily_briefing"
  | "list_events"
  | "create_event"
  | "update_event"
  | "delete_event"
  | "create_reminder"
  | "confirm_action"
  | "cancel_action"
  | "unknown";
```

## 10.2 统一解析结果

```typescript
type IntentParseResult = {
  intent: CalendarIntent;
  confidence: number;

  entities: {
    title?: string;
    startAt?: string;
    endAt?: string;
    timezone?: string;
    location?: string;
    reminderMinutes?: number[];
    recurrenceRule?: string;
    eventId?: string;
    keywords?: string[];
  };

  missingFields: string[];
  ambiguity?: {
    type: string;
    candidates?: unknown[];
    question: string;
  };

  requiresConfirmation: boolean;
  spokenSummary?: string;
};
```

## 10.3 工具清单

```text
getCurrentDateTime
getLunarDate
getHolidayInfo
getWeather
getDailyBriefing
listCalendarEvents
getCalendarEvent
createCalendarEvent
updateCalendarEvent
deleteCalendarEvent
createReminder
confirmPendingAction
cancelPendingAction
```

## 10.4 创建事件工具

```typescript
type CreateEventInput = {
  title: string;
  startAt: string;
  endAt: string;
  timezone: string;
  isAllDay: boolean;

  description?: string;
  location?: string;
  reminderMinutes?: number[];
  recurrenceRule?: string;

  originalUserText?: string;
};
```

## 10.5 查询事件工具

```typescript
type ListEventsInput = {
  startAt: string;
  endAt: string;
  timezone: string;

  keywords?: string[];
  limit?: number;
};
```

---

# 十一、时间解析规则

## 11.1 所有解析都需要基准时间

解析以下表达时，必须传入：

```typescript
type DateResolutionContext = {
  now: string;
  timezone: string;
  locale: string;
  weekStartsOn: 1;
};
```

不得只把“明天”交给模型而不提供当前日期和时区。

## 11.2 相对日期

支持：

```text
今天
明天
后天
昨天
前天
三天后
两个星期后
下周一
这个星期五
本周末
下个月
今年年底
```

## 11.3 时间段默认范围

可以设置以下产品默认值：

```text
早上：06:00—09:00
上午：09:00—12:00
中午：12:00—14:00
下午：14:00—18:00
晚上：18:00—23:00
```

但只有明确时间才能直接创建事件。

例如：

> 明天下午三点开会。

可以解析为 15:00。

> 明天下午开会。

信息不足，需要追问具体时间。

## 11.4 缺少结束时间

创建事件时，如果用户只提供开始时间，可以使用用户设置中的默认持续时间。

MVP 默认：

```text
普通事件默认持续 60 分钟。
提醒类任务默认持续 15 分钟。
```

确认文案中必须说明推断出的结束时间。

## 11.5“下周一”的定义

默认按 ISO 周规则：

* 星期一是一周开始。
* “下周一”指下一自然周的星期一。
* “周一”可能指最近尚未过去的星期一，但若存在歧义，应向用户确认。

## 11.6 农历日期

用户说：

> 农历八月十五提醒我回家。

系统必须：

1. 确认用户指哪一年。
2. 将农历日期转换为公历。
3. 显示转换结果。
4. 在创建前确认。

## 11.7 夏令时与时区

数据库保存：

* 带时区的标准时间。
* 用户原始时区。
* 全天事件标志。

不得只保存不含时区的字符串，例如：

```text
2026-07-30 15:00
```

应保存类似：

```text
2026-07-30T15:00:00+08:00
```

---

# 十二、会话状态机

```text
IDLE
  ↓
RECOGNIZING_SPEECH
  ↓
PARSING_INTENT
  ↓
┌───────────────────────────┐
│ 信息完整                  │ 信息不足
↓                           ↓
READY_FOR_CONFIRMATION      ASKING_CLARIFICATION
↓                           ↓
AWAITING_CONFIRMATION ←─────┘
↓
用户确认 / 用户取消 / 用户修改
↓
EXECUTING
↓
SUCCESS 或 FAILURE
↓
IDLE
```

## 12.1 用户确认表达

支持：

```text
确认
是的
可以
没问题
就这样
创建吧
删除吧
```

## 12.2 用户取消表达

支持：

```text
取消
算了
不要了
先不创建
不用删
```

## 12.3 用户修改待确认内容

支持：

```text
改到四点
改成明天
提前一个小时提醒
标题改成项目讨论
不要重复
```

修改后必须重新生成确认摘要。

## 12.4 待确认操作过期

待确认操作建议在一定时间后失效。

过期后用户再说“确认”，系统应回答：

> 刚才的操作已经过期，请重新说一下需要创建的日程。

---

# 十三、天气与生活建议设计

天气接口只负责返回数据，规则引擎负责判断建议，大模型只负责自然表达。

## 13.1 标准天气结果

```typescript
type WeatherResult = {
  locationName: string;
  date: string;

  condition: string;
  temperatureC?: number;
  minTemperatureC?: number;
  maxTemperatureC?: number;

  precipitationProbability?: number;
  humidityPercent?: number;
  windSpeedKph?: number;
  uvIndex?: number;

  dataUpdatedAt: string;
};
```

## 13.2 建议规则示例

```text
降雨概率 ≥ 40%：
提醒携带雨伞。

最高温度 ≥ 30°C：
提醒防晒、补水。

最低温度 ≤ 8°C：
提醒增加衣物。

湿度 ≤ 35%：
提醒补水，注意空气干燥。

紫外线指数较高：
提醒使用防晒措施。

大风：
提醒注意户外安全。
```

## 13.3 禁止行为

* 天气接口失败时不得编造天气。
* 不得把生活建议描述为医疗诊断。
* 不得声称天气一定发生。
* 应使用“可能”“建议”“注意”等表达。

---

# 十四、语音回复规范

语音回答应：

* 简短。
* 自然。
* 优先说结论。
* 不朗读 JSON。
* 不朗读内部 ID。
* 不朗读完整 ISO 时间。
* 避免一次播报过多内容。
* 较长日程应先给概览，再询问是否继续。

例如：

不推荐：

> 查询成功，共返回三条 CalendarEvent 对象，第一条 startAt 为……

推荐：

> 今天有三项安排。上午 9 点晨会，下午 2 点项目讨论，晚上 7 点健身。

文字转语音能力应封装在独立服务中，支持流式播放，并允许用户关闭自动播报。OpenAI 的语音接口支持将文本生成语音，也支持流式输出；具体模型名称应通过配置管理，避免散落在业务代码中。([OpenAI Developers][4])

# 十五、页面设计

## 15.1 首页

首页包含：

* 当前日期。
* 农历日期。
* 天气摘要。
* 今日事件数量。
* 下一项日程。
* 语音按钮。
* 文字输入框。
* 今日简报按钮。

## 15.2 语音对话区域

显示：

```text
录音状态
用户原始转写
识别到的意图
时间解析结果
待确认操作
系统回复
真实执行结果
```

## 15.3 日历页面

支持：

* 月视图。
* 周视图。
* 日视图。
* 事件详情。
* 手动编辑。
* 删除确认。

## 15.4 设置页面

支持配置：

* 语言。
* 时区。
* 默认城市。
* 默认事件时长。
* 默认提醒时间。
* 是否自动播放语音。
* 天气提示开关。
* 本地日历或 Google Calendar。
* 清除本地数据。
* 注销第三方授权。

---

# 十六、外部 API 与权限配置

## 16.1 OpenAI

你需要亲自完成：

* 创建或选择 OpenAI 项目。
* 创建 API Key。
* 配置使用额度和计费。
* 将 Key 放入本地环境变量或部署平台的密钥管理中。

Codex 负责：

* 安装 SDK。
* 编写语音识别代码。
* 编写意图解析代码。
* 编写语音合成代码。
* 创建 `.env.example`。
* 创建 Mock 服务。
* 处理异常和重试。
* 编写配置说明。

Codex 可以通过 ChatGPT 登录方式使用自身的编程功能，但你的应用调用 OpenAI API 时，仍应使用属于应用项目的服务端凭据。Codex 官方支持在桌面端、网页、CLI 和 IDE 中处理代码任务；不同使用入口与应用运行时的 API 凭据是两个不同概念。([OpenAI Developers][5])16.2 天气服务

你需要亲自完成：

* 选择天气服务。
* 注册账号。
* 获取 API Key。
* 确认免费额度和使用限制。

Codex 负责：

* 创建 `WeatherProvider`。
* 编写真实天气服务适配器。
* 编写 Mock Provider。
* 设置超时、缓存和错误处理。

## 16.3 Google Calendar

你需要亲自完成：

* 创建 Google Cloud 项目。
* 启用 Calendar API。
* 配置 OAuth 同意页面。
* 创建 OAuth 客户端。
* 配置回调地址。
* 添加测试用户。
* 登录并同意日历权限。

Codex 负责：

* 编写 OAuth 登录流程。
* 编写回调接口。
* 安全保存 Token。
* 实现刷新 Token。
* 实现事件查询、创建、修改和删除。
* 编写授权失败处理。
* 编写配置文档。

Google Calendar 创建事件需要通过 Calendar API 调用，并要求被授权用户对目标日历拥有相应写入权限；OAuth 客户端和同意页面需要在 Google Cloud 中配置。([Google for Developers][6])16.4 浏览器权限

用户需要主动允许：

* 麦克风。
* 通知。
* 定位。

权限被拒绝时必须提供替代方案：

```text
麦克风被拒绝 → 使用文字输入。
定位被拒绝 → 手动选择城市。
通知被拒绝 → 在应用内显示提醒。
```

---

# 十七、环境变量

Codex 应创建以下 `.env.example`：

```env
# Application
NODE_ENV=development
APP_URL=http://localhost:3000
DEFAULT_LOCALE=zh-CN
DEFAULT_TIMEZONE=Asia/Shanghai

# Database
DATABASE_URL=file:./dev.db

# OpenAI
OPENAI_API_KEY=
OPENAI_TRANSCRIPTION_MODEL=
OPENAI_TEXT_MODEL=
OPENAI_TTS_MODEL=
OPENAI_TTS_VOICE=

# Weather
WEATHER_PROVIDER=mock
WEATHER_API_KEY=
WEATHER_API_BASE_URL=

# Calendar
CALENDAR_PROVIDER=local

# Google OAuth
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/google/callback

# Security
SESSION_SECRET=
TOKEN_ENCRYPTION_KEY=

# Feature flags
ENABLE_VOICE=false
ENABLE_WEATHER=false
ENABLE_GOOGLE_CALENDAR=false
```

要求：

* `.env` 必须加入 `.gitignore`。
* 不得将真实 Key 写入示例文件。
* 不得将 Key 返回到浏览器。
* 所有 OpenAI 请求默认从服务端发起。
* OAuth Token 必须加密保存。
* 日志必须过滤敏感字段。

---

# 十八、建议项目目录

```text
voice-calendar/
├─ app/
│  ├─ api/
│  │  ├─ voice/transcribe/
│  │  ├─ voice/speak/
│  │  ├─ assistant/parse/
│  │  ├─ calendar/events/
│  │  ├─ weather/
│  │  └─ auth/google/
│  ├─ calendar/
│  ├─ settings/
│  └─ page.tsx
│
├─ components/
│  ├─ voice/
│  ├─ calendar/
│  ├─ briefing/
│  └─ common/
│
├─ lib/
│  ├─ assistant/
│  │  ├─ intent-parser.ts
│  │  ├─ conversation-manager.ts
│  │  ├─ confirmation.ts
│  │  └─ prompts.ts
│  ├─ calendar/
│  │  ├─ calendar-provider.ts
│  │  ├─ local-calendar-provider.ts
│  │  └─ google-calendar-provider.ts
│  ├─ datetime/
│  │  ├─ resolver.ts
│  │  ├─ timezone.ts
│  │  └─ lunar.ts
│  ├─ weather/
│  │  ├─ weather-provider.ts
│  │  ├─ mock-weather-provider.ts
│  │  ├─ real-weather-provider.ts
│  │  └─ suggestion-rules.ts
│  ├─ voice/
│  │  ├─ transcription-service.ts
│  │  └─ speech-service.ts
│  ├─ validation/
│  └─ security/
│
├─ prisma/
│  ├─ schema.prisma
│  └─ seed.ts
│
├─ tests/
│  ├─ unit/
│  ├─ integration/
│  ├─ conversation/
│  └─ e2e/
│
├─ public/
├─ scripts/
├─ .env.example
├─ .gitignore
├─ README.md
├─ PROJECT_SPEC.md
└─ package.json
```

---

# 十九、分阶段开发计划

## 阶段零：环境检查

Codex 执行：

1. 检查 Node.js、npm 和 Git。
2. 检查当前目录。
3. 确认目录是否已有项目。
4. 不覆盖已有文件。
5. 创建 Git 检查点。
6. 输出实施计划。

交付结果：

* 环境检查报告。
* 目录结构计划。
* 风险说明。
* 开发任务清单。

## 阶段一：文字版本地日历

实现：

* Next.js 项目。
* SQLite 和 Prisma。
* 本地事件 CRUD。
* 日期和时间解析。
* 农历与节日。
* 文字输入。
* 待确认操作。
* Mock Weather。
* 每日简报。
* 单元测试。

本阶段不要求：

* 麦克风。
* OpenAI API。
* Google Calendar。
* 真实天气 API。

验收标准：

* 没有任何外部 Key 也能启动。
* 能通过文字完成事件增删改查。
* 删除必须确认。
* 时间模糊时必须追问。
* 所有测试通过。

## 阶段二：OpenAI 意图解析

实现：

* 服务端 OpenAI 客户端。
* 结构化意图输出。
* 工具参数校验。
* 无 API Key 时回退到本地规则解析。
* 错误处理。
* 使用额度保护。

验收标准：

* 模型输出必须经过 Zod 校验。
* 不允许模型直接执行数据库操作。
* 不允许浏览器获取 API Key。
* 接口失败时应用不崩溃。

## 阶段三：语音输入和语音回复

实现：

* 麦克风录音。
* 音频上传。
* 语音转写。
* 转写文本确认。
* 文字转语音。
* 播放与停止。
* 权限失败降级。

验收标准：

* 用户可通过语音创建事件。
* 页面显示转写内容。
* 播报可以关闭。
* 麦克风不可用时可继续文字操作。

## 阶段四：真实天气服务

实现：

* 天气 Provider。
* 定位与城市选择。
* 天气缓存。
* 生活建议规则。
* 服务失败降级。

验收标准：

* 天气数据带更新时间。
* 不编造天气。
* 拒绝定位时可以手动选择城市。
* 接口失败不影响日历功能。

## 阶段五：Google Calendar

实现：

* OAuth。
* Token 加密保存。
* 日历读取。
* 事件创建。
* 事件修改。
* 事件删除。
* Token 刷新。
* 授权撤销。

验收标准：

* 未授权时不能读取用户日历。
* 创建成功后返回真实 Google Event ID。
* 外部接口失败时不能声称成功。
* 重复请求不会创建重复事件。

## 阶段六：实时语音优化

实现：

* 实时会话。
* 语音活动检测。
* 用户打断。
* 连续对话。
* 更低延迟。
* 工具调用状态提示。

验收标准：

* 用户可以在系统播报中途打断。
* “改到四点”能够修改当前待处理事件。
* 网络中断后能恢复或提示重试。

---

# 二十、测试方案

## 20.1 单元测试

重点测试：

* 日期解析。
* 相对时间。
* 农历转换。
* 提醒时间。
* 重复规则。
* 天气建议规则。
* 确认状态机。
* Provider 降级。

## 20.2 集成测试

重点测试：

* 文字输入到本地事件创建。
* 待确认操作到数据库写入。
* 日历查询到自然语言回复。
* 天气数据到每日简报。
* OpenAI 输出到 Zod 校验。
* Google OAuth 到事件创建。

## 20.3 端到端测试

至少覆盖：

1. 今天几号？
2. 今天星期几？
3. 今天农历是多少？
4. 今天是什么节气？
5. 今天有什么节日？
6. 明天有什么安排？
7. 本周有什么安排？
8. 下周一有什么安排？
9. 明天下午三点提醒我交作业。
10. 后天上午十点开产品会。
11. 两小时后提醒我喝水。
12. 周五晚上七点提醒我健身。
13. 每周一上午九点开晨会。
14. 每月一号提醒我交房租。
15. 明天下午提醒我开会。
16. 晚一点提醒我联系老师。
17. 把刚才的会议改到四点。
18. 提前半小时提醒。
19. 取消刚才的操作。
20. 确认创建。
21. 删除明天的会议。
22. 删除所有重复会议。
23. 修改下周一的产品会议。
24. 今天会下雨吗？
25. 今天需要带伞吗？
26. 今天空气干燥吗？
27. 给我今天的简报。
28. 我明天去杭州，天气怎么样？
29. 麦克风权限被拒绝。
30. 天气接口超时。
31. OpenAI API Key 未配置。
32. Google Calendar 未授权。
33. Google Token 已过期。
34. 同一天存在多个同名事件。
35. 用户连续点击两次确认。
36. 语音识别把三点识别为十点。
37. 跨时区事件。
38. 全天事件。
39. 跨日事件。
40. 农历节日事件。

---

# 二十一、验收标准

项目完成时必须满足：

## 功能验收

* 能查询公历、农历、星期、节气和节日。
* 能查询指定时间范围的事件。
* 能创建、修改和删除事件。
* 能设置提醒。
* 能生成每日简报。
* 能获取天气并生成规则化建议。
* 能使用中文语音操作。
* 能通过文字模式降级使用。

## 安全验收

* API Key 不出现在客户端。
* API Key 不进入 Git。
* OAuth Token 加密保存。
* 删除操作必须确认。
* 批量操作必须明确确认。
* 日志不记录敏感密钥。
* 后端失败时不播报成功。

## 工程验收

以下命令必须通过：

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

代码要求：

* TypeScript strict。
* 无大量 `any`。
* 核心逻辑有测试。
* Provider 可替换。
* 错误信息清楚。
* README 可帮助新用户启动项目。

---

# 二十二、与 Codex 沟通的基本规则

每次给 Codex 任务时，应包含：

1. 当前阶段。
2. 本次允许修改的范围。
3. 本次禁止修改的范围。
4. 输入和预期结果。
5. 测试要求。
6. 安全要求。
7. 完成后需要汇报的内容。

不要一次只说：

> 帮我开发语音日历。

应说：

> 本轮只实现本地文字版日历，不接语音和真实外部 API。完成后运行类型检查、测试和构建，并汇报改动文件。

每轮结束要求 Codex 输出：

```text
1. 完成了什么。
2. 修改了哪些文件。
3. 运行了哪些命令。
4. 测试结果是什么。
5. 还存在什么问题。
6. 下一阶段建议是什么。
```

---

# 二十三、可直接发给 Codex 的总指令

以下内容可以作为第一次交给 Codex 的完整指令：

---

你现在是这个项目的主程工程师和技术负责人。

我要开发一个“以中文语音交互为核心的智能日历工具”。请阅读本项目中的 `PROJECT_SPEC.md`，严格按照文档的需求、架构、安全要求、开发阶段和验收标准实施。

## 一、工作方式

1. 先检查当前项目目录和已有文件。
2. 如果目录已有代码，先分析现状，不要覆盖已有实现。
3. 先输出实施计划，再开始修改。
4. 将任务拆成可验证的小步骤。
5. 每完成一个步骤，运行相关测试。
6. 不要一次性重写大量无关文件。
7. 不要删除测试来掩盖错误。
8. 不要通过关闭 TypeScript strict 或大量使用 `any` 绕过类型问题。
9. 不要使用模拟结果声称真实外部服务已经成功。
10. 在缺少 API Key 时使用 Mock Provider。

## 二、本轮开发范围

当前只完成第一阶段：文字版、本地数据的可运行 MVP。

实现：

* Next.js。
* React。
* TypeScript strict。
* SQLite。
* Prisma。
* 本地 Calendar Provider。
* Mock Weather Provider。
* 公历日期。
* 星期。
* 农历。
* 节气。
* 节日。
* 本地事件创建、查询、修改和删除。
* 提醒字段。
* 中文自然语言时间解析。
* 会话状态。
* Pending Action。
* 写操作确认。
* 每日简报。
* 文字输入页面。
* 自动化测试。
* README。
* `.env.example`。

暂时不要实现：

* 麦克风录音。
* OpenAI 真实 API。
* 真实天气 API。
* Google OAuth。
* Google Calendar。
* 实时语音。
* 移动端推送。

## 三、产品行为要求

### 查询操作

以下操作无需确认：

* 查询日期。
* 查询农历。
* 查询节日。
* 查询天气。
* 查看日程。
* 获取每日简报。

### 写操作

以下操作必须先生成 `PendingAction`：

* 创建事件。
* 修改事件。
* 删除事件。
* 创建重复事件。
* 删除重复事件。

用户确认后才能真正执行。

### 模糊信息

如果缺少以下关键字段，必须追问：

* 日期。
* 具体时间。
* 事件对象。
* 重复范围。
* 删除目标。

不得自行猜测。

### 后端真实性

只有数据库操作真实成功后，才可以返回“操作成功”。

数据库失败时必须返回失败信息，不得生成成功文案。

## 四、代码架构

使用 Provider 模式：

```text
CalendarProvider
├─ LocalCalendarProvider
├─ MockCalendarProvider
└─ 未来的 GoogleCalendarProvider

WeatherProvider
├─ MockWeatherProvider
└─ 未来的 RealWeatherProvider
```

业务逻辑不得直接依赖具体 Provider。

创建独立模块：

```text
intent parser
date resolver
conversation manager
pending action manager
calendar service
weather service
daily briefing service
response formatter
```

## 五、数据和时间

* 所有时间使用带时区的 ISO 8601。
* 默认时区为 `Asia/Shanghai`。
* 数据库保留用户时区。
* 保留原始用户输入。
* 星期一作为一周开始。
* 普通事件默认持续 60 分钟，但确认文案中必须说明结束时间。
* 模糊时间不能直接保存。

## 六、测试要求

至少编写 30 条中文测试，覆盖：

* 今天、明天和后天。
* 下周一。
* 本周末。
* 上午、下午和晚上。
* 两小时后。
* 缺少具体时间。
* 同名事件。
* 修改待确认事件。
* 取消操作。
* 重复确认。
* 删除确认。
* 农历与节日。
* 天气 Mock。
* Provider 失败。
* 数据库失败。

必须运行：

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

## 七、安全要求

* 创建 `.env.example`。
* `.env` 加入 `.gitignore`。
* 不写入任何真实 API Key。
* 不在客户端暴露服务端配置。
* 日志不记录密钥。
* 删除操作必须确认。
* 所有输入使用 Zod 校验。

## 八、开始前先输出

在修改任何代码前，先输出：

1. 当前目录分析。
2. 你对需求的理解。
3. 技术选择。
4. 拟创建或修改的文件。
5. 实施步骤。
6. 风险和假设。

然后开始实现，不需要等待额外确认。

## 九、完成后输出

1. 已完成内容。
2. 未完成内容。
3. 修改文件列表。
4. 数据库模型说明。
5. 运行命令和结果。
6. 测试覆盖情况。
7. 启动方式。
8. 已知限制。
9. 下一阶段开发建议。

---

# 二十四、第二阶段 Codex 指令：接入 OpenAI

第一阶段验收通过后，再发送：

---

请在现有项目基础上实现第二阶段：OpenAI 意图解析。

本轮只接入文字模型，不接麦克风和语音合成。

要求：

1. 创建服务端 OpenAI 客户端。
2. 使用环境变量读取 API Key 和模型名称。
3. 禁止在客户端调用带长期 API Key 的接口。
4. 将用户自然语言解析为现有的 `IntentParseResult`。
5. 使用结构化输出或工具定义限制返回结构。
6. 所有模型输出必须经过 Zod 校验。
7. 模型只能提出工具调用，不能直接操作数据库。
8. 日历写操作继续使用 Pending Action。
9. API Key 未配置时回退到现有本地解析器。
10. API 调用失败时提供友好错误，不影响本地日历。
11. 添加超时、错误映射和基础用量保护。
12. 使用配置文件管理模型名称，不要在多个文件硬编码。
13. 增加集成测试。
14. 更新 `.env.example` 和 README。

完成后运行 lint、typecheck、test 和 build，并汇报结果。

---

# 二十五、第三阶段 Codex 指令：接入语音

第二阶段验收通过后，再发送：

---

请在现有项目基础上实现第三阶段：中文语音输入和语音回复。

要求：

1. 实现浏览器麦克风权限请求。
2. 支持开始、停止和取消录音。
3. 显示录音状态和时长。
4. 将音频发送到服务端。
5. 服务端调用语音转写接口。
6. 页面显示原始转写。
7. 转写结果进入现有意图解析流程。
8. 系统回复可以生成语音并播放。
9. 用户可以停止播放。
10. 用户可以关闭自动语音播放。
11. 麦克风拒绝时保留文字输入。
12. API Key 未配置时语音功能显示为不可用，但应用不能崩溃。
13. 不在日志中保存完整敏感音频。
14. 限制音频大小和时长。
15. 校验音频类型。
16. 添加错误处理和测试。
17. 更新 README。

不要在本轮接入 Google Calendar 或真实天气。

完成后运行 lint、typecheck、test 和 build。

---

# 二十六、第四阶段 Codex 指令：天气服务

---

请实现真实天气 Provider。

要求：

1. 保留 MockWeatherProvider。
2. 新增真实 Provider。
3. 通过环境变量选择 Provider。
4. 支持定位和手动城市。
5. 拒绝定位时不得阻止使用应用。
6. 实现请求超时。
7. 实现短时间缓存。
8. 返回统一 WeatherResult。
9. 实现降雨、炎热、寒冷、干燥、强风和紫外线提示规则。
10. 不允许大模型自行编造天气。
11. 天气失败时每日简报仍应返回日期和日程。
12. 显示天气数据更新时间。
13. 添加单元测试和集成测试。
14. 更新 README 和 `.env.example`。

---

# 二十七、第五阶段 Codex 指令：Google Calendar

---

请在现有项目基础上实现 Google Calendar Provider。

要求：

1. 保留 LocalCalendarProvider。
2. 使用 Google OAuth 2.0。
3. 实现登录、回调、刷新和退出。
4. OAuth Token 必须在服务端加密保存。
5. 不将 Token 暴露给浏览器。
6. 实现 list、get、create、update 和 delete。
7. 所有写操作继续通过 Pending Action。
8. 后端成功后才返回成功。
9. 添加幂等处理，避免重复创建事件。
10. 支持权限拒绝和 Token 过期。
11. 未授权时继续使用本地日历。
12. 添加 Provider 契约测试。
13. 更新 README，清楚说明需要我在 Google Cloud 中完成的配置。
14. 不要创建或填写真实 Client Secret。
15. 更新 `.env.example`。

开始编码前，先列出我需要亲自在 Google Cloud 中完成的步骤。

---

# 二十八、开发者个人配置清单

在开始项目之前，我需要准备：

```text
□ 安装 Node.js
□ 安装 Git
□ 安装 Codex CLI 或 Codex IDE 扩展
□ 创建项目目录
□ 将本文件保存为 PROJECT_SPEC.md
```

进入语音阶段前：

```text
□ 创建 OpenAI 项目
□ 创建 OpenAI API Key
□ 配置额度或计费
□ 将 Key 写入本地 .env
□ 确认 .env 未进入 Git
```

进入天气阶段前：

```text
□ 选择天气服务
□ 注册天气服务账号
□ 获取 API Key
□ 阅读额度和使用限制
□ 将 Key 写入 .env
```

进入 Google Calendar 阶段前：

```text
□ 创建 Google Cloud 项目
□ 启用 Calendar API
□ 配置 OAuth 同意页面
□ 创建 OAuth Client
□ 添加开发回调地址
□ 添加测试用户
□ 将 Client ID 和 Client Secret 写入 .env
```

Codex 可以生成配置步骤、示例文件和接入代码，但账号注册、计费选择、密钥创建以及用户授权需要由项目所有者完成。

---

# 二十九、最终交付物

项目最终应包含：

```text
□ 可运行的 Web 应用
□ 中文文字日历交互
□ 中文语音日历交互
□ 公历、农历、节气和节日
□ 本地日历
□ 天气查询和建议
□ 每日语音简报
□ 日历增删改查
□ 写操作确认机制
□ Google Calendar 可选接入
□ Mock Provider
□ 自动化测试
□ README
□ .env.example
□ 数据库迁移
□ 安全说明
□ API 配置说明
□ 部署说明
```

---

# 三十、项目最重要的成功标准

本项目的成功不只是“语音能够识别”。

真正的成功标准是：

> 用户可以自然地表达日历需求，系统能够准确理解日期、时间、上下文和操作对象，在信息不足时主动追问，在高风险操作前进行确认，并根据真实后端执行结果给出可靠的语音反馈。

开发时应始终保证以下优先级：

```text
准确性
> 操作安全
> 可解释性
> 可用性
> 语音自然程度
> 功能数量
```

第一版宁可少实现几个高级功能，也不能在日期、时间和删除操作上给出不可靠结果。

[1]: https://developers.openai.com/api/docs/guides/voice-agents?utm_source=chatgpt.com "Voice agents | OpenAI API"
[2]: https://developers.openai.com/codex/cli?utm_source=chatgpt.com "Codex CLI | ChatGPT Learn - OpenAI Developers"
[3]: https://developers.openai.com/api/docs/guides/realtime-transcription?utm_source=chatgpt.com "Realtime transcription | OpenAI API"
[4]: https://developers.openai.com/api/docs/guides/text-to-speech?utm_source=chatgpt.com "Text to speech | OpenAI API"
[5]: https://developers.openai.com/codex/quickstart?utm_source=chatgpt.com "Quickstart | ChatGPT Learn"
[6]: https://developers.google.com/workspace/calendar/api/guides/create-events?utm_source=chatgpt.com "Create events | Google Calendar"
