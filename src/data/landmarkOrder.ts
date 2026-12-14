// Editorial precedence for reviewed destinations; other regions use researched COURSE_CORE order.
// Incompatible, closed and unplaceable entries are skipped, never forced into travel slots.
export const LANDMARK_ORDER: Readonly<Record<string, readonly string[]>> = {
  "jap-tokyo": ["jap-tokyo-592", "jap-tokyo-594", "jap-tokyo-597", "jap-tokyo-595", "jap-tokyo-596", "jap-tokyo-598"],
  HK: ["hk-disney", "hk-peak", "hk-starferry", "hk-tst"],
  // Northeast-coast private car day route: https://www.klook.com/en-US/activity/9909-popular-sightseeing-charter-tour-taipei/
  "tai-taipei": ["tai-taipei-844", "tai-taipei-yehliu-shifen-jinguashi-jiufen", "tai-taipei-846", "tai-taipei-850", "tai-taipei-854"],
  "chi-shanghai": ["chi-shanghai-704", "chi-shanghai-697", "chi-shanghai-699", "chi-shanghai-698"],
};
