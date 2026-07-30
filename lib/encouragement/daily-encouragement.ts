export type DailyEncouragementContext = {
  isoDate: string;
  eventCount: number;
  precipitationProbability: number;
  holiday?: string;
};

export type DailyEncouragement = {
  message: string;
  context: string;
};

const DAILY_MESSAGES = [
  "把今天过好，就是给明天最温柔的铺垫。",
  "不用一次走很远，认真走好下一步就很了不起。",
  "允许自己慢一点，方向清楚比匆忙更重要。",
  "今天也值得被认真对待，你也是。",
  "小小的完成，会一点点积累成笃定的生活。",
  "不必事事完美，真诚地向前就很好。",
  "把注意力放回此刻，今天会慢慢清晰起来。",
  "愿你心里有光，手上有事，脚下有路。",
  "给自己一点耐心，好结果也需要慢慢长大。",
  "认真生活的人，本身就在创造好消息。",
  "愿今天的忙碌有收获，安静也有力量。",
  "每一次按计划出发，都是在靠近想要的生活。",
  "先完成最重要的一件事，剩下的慢慢来。",
  "你不需要追赶所有人，只需要走稳自己的路。"
];

function dateSeed(isoDate: string) {
  return Array.from(isoDate).reduce(
    (total, character) => total + character.charCodeAt(0),
    0
  );
}

export function getDailyEncouragement(
  input: DailyEncouragementContext
): DailyEncouragement {
  const message = DAILY_MESSAGES[dateSeed(input.isoDate) % DAILY_MESSAGES.length];

  if (input.eventCount > 0) {
    return {
      message,
      context: `今天有 ${input.eventCount} 项安排，先专注眼前这一件，完成后记得给自己一点肯定。`
    };
  }
  if (input.precipitationProbability >= 50) {
    return {
      message,
      context: "今天可能有雨，带好雨具，也别忘了给心情留一小块晴朗。"
    };
  }
  if (input.holiday) {
    return {
      message,
      context: `今天也是${input.holiday}，愿这个特别的日子为你带来一点新鲜的好心情。`
    };
  }
  return {
    message,
    context: "今天没有太多安排，留一点时间给喜欢的事，也算认真生活。"
  };
}
