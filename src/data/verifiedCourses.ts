// Only factual groups independently checked against an official tourism/operator source.
// Source pages are references, not licensed text imports or validation of every venue/hour.
export interface VerifiedCourse {
  region: string;
  places: readonly string[];
  sourceUrl: string;
  checkedOn: string;
}

const checkedOn = "2026-12-05";
export const VERIFIED_COURSES: readonly VerifiedCourse[] = [
  { region: "fra-paris", places: ["fra-paris-1179", "fra-paris-x3", "fra-paris-1183", "fra-paris-1182"], sourceUrl: "https://parisjetaime.com/eng/article/mythical-paris-a894", checkedOn },
  { region: "jap-kyoto", places: ["jap-kyoto-10", "jap-kyoto-tc1", "jap-kyoto-14"], sourceUrl: "https://kyoto.travel/en/itineraries/higashiyama-at-dawn/", checkedOn },
  { region: "uzb-samarkand", places: ["uzb-samarkand-560", "uzb-samarkand-x15", "uzb-samarkand-558", "uzb-samarkand-561", "uzb-samarkand-562"], sourceUrl: "https://uzbekistan.travel/en/o/samarkand-region-3-day-tour-program-domestic-pilgrimage-tourism/", checkedOn },
  { region: "can-banff", places: ["can-banff-346", "can-banff-x12", "can-banff-x2"], sourceUrl: "https://parks.canada.ca/pn-np/ab/banff/visit/les10-top10/itineraries", checkedOn },
  { region: "sou-capetown", places: ["sou-capetown-1128", "sou-capetown-x15"], sourceUrl: "https://www.waterfront.co.za/attractions/plan-your-day", checkedOn },
  { region: "aus-sydney", places: ["aus-sydney-970", "aus-sydney-x15"], sourceUrl: "https://www.nsw.gov.au/visiting-and-exploring-nsw/walks-near-me/great-walks/sydney-culture-walk", checkedOn },
  { region: "arg-buenosaires", places: ["arg-buenosaires-5", "arg-buenosaires-7"], sourceUrl: "https://turismo.buenosaires.gob.ar/en/recorrido/buenos-aires-24-hours", checkedOn },
  { region: "pue-sanjuan", places: ["pue-sanjuan-3", "pue-sanjuan-2"], sourceUrl: "https://www.nps.gov/saju/planyourvisit/index.htm", checkedOn },
  { region: "por-lisbon", places: ["por-lisbon-1289", "por-lisbon-x3", "por-lisbon-1290"], sourceUrl: "https://www.visitlisboa.com/en/lisbon-stories/15-route-du-tage/pois?page=1", checkedOn },
  { region: "uni-edinburgh", places: ["uni-edinburgh-474", "uni-edinburgh-475", "uni-edinburgh-479"], sourceUrl: "https://www.visitscotland.com/planning/trip-ideas/edinburgh-72-hours?vss=UC", checkedOn },
  { region: "cze-prague", places: ["cze-prague-1256", "cze-prague-1257", "cze-prague-1258", "cze-prague-x1"], sourceUrl: "https://prague.eu/en/home/discover/one-day-in-prague-you-wont-want-to-leave/", checkedOn },
  { region: "per-cusco", places: ["per-cusco-2", "per-cusco-3", "per-cusco-4"], sourceUrl: "https://www.peru.travel/experiences/city-tour-in-cusco-s-historic-center", checkedOn },
  { region: "uni-dubai", places: ["uni-dubai-1342", "uni-dubai-1339"], sourceUrl: "https://www.visitdubai.com/en/things-to-do/itineraries/uncover-dubai-cultural-best", checkedOn },
  { region: "den-copenhagen", places: ["den-copenhagen-2", "den-copenhagen-4"], sourceUrl: "https://www.visitcopenhagen.com/copenhagen/planning/travel-info/36-hours-in-copenhagen-a-local-take-on-the-city", checkedOn },
];

const courseIndex = new Map<string, VerifiedCourse[]>();
for (const c of VERIFIED_COURSES) {
  const list = courseIndex.get(c.region) ?? [];
  list.push(c);
  courseIndex.set(c.region, list);
}
export const verifiedCoursePlaces = new Set(VERIFIED_COURSES.flatMap((c) => c.places));
export function sharesVerifiedCourse(region: string, id: string, others: readonly string[]) {
  return courseIndex.get(region)?.some((c) => c.places.includes(id) && others.some((a) => a !== id && c.places.includes(a))) ?? false;
}

interface CalendarRestriction {
  sourceUrl: string;
  checkedOn: string;
  from?: string;
  through?: string; // inclusive; no date means wait for a confirmed reopening
  weekday?: number; // UTC weekday of the local calendar date
}
export const VISIT_RESTRICTIONS: Readonly<Record<string, CalendarRestriction>> = {
  "fra-paris-1191": { sourceUrl: "https://www.centrepompidou.fr/en/centre-pompidou/becoming-a-member/membership-faqs-1", checkedOn, from: "2025-09-22" },
  "fra-paris-1179": { sourceUrl: "https://www.louvre.fr/visiter", checkedOn, weekday: 2 },
  "can-banff-350": { sourceUrl: "https://www.parks.canada.ca/pn-np/ab/banff/bulletins/06d4ef61-a3c9-4b65-8dfc-66d056252d6c", checkedOn, from: "2026-10-13", through: "2026-12-16" },
  "por-lisbon-1290": { sourceUrl: "https://www.visitlisboa.com/en/places/torre-de-belem", checkedOn, weekday: 1 },
};
export function isConfirmedUnavailable(id: string, date: string) {
  const rule = VISIT_RESTRICTIONS[id];
  if (!rule || (rule.from && date < rule.from) || (rule.through && date > rule.through)) return false;
  return rule.weekday == null || new Date(`${date}T00:00:00Z`).getUTCDay() === rule.weekday;
}
