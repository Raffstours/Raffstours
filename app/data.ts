export const nav = [
  "Home",
  "Destinations",
  "Packages",
  "One-Day Trips",
  "Gallery",
  "Blog",
  "About Us",
  "Contact Us",
];
export const slug = (s: string) =>
  s.toLowerCase().replace(/[’']/g, "").replaceAll(" ", "-");
export const path = (s: string) =>
  s === "Home" ? "/" : "/" + slug(s.replace(" Us", ""));
export const places = [
  "Maasai Mara",
  "Amboseli",
  "Coastal Kenya",
  "Tsavo",
  "Central Kenya",
  "Nairobi",
  "Lake Naivasha",
  "Hell’s Gate",
];
export const regions = [
  "South Rift",
  "Southern Kenya",
  "Indian Ocean",
  "South East",
  "Highlands",
  "Capital",
  "Great Rift Valley",
  "Great Rift Valley",
];
export const parties = ["Solo", "Couple", "Family", "Group"];
export const months =
  "January February March April May June July August September October November December".split(
    " ",
  );
export const pics = [
  "Lion in the Mara grasslands",
  "Elephants beneath Kilimanjaro",
  "Dhow on the Kenyan coast",
  "Giraffes near Nairobi",
];
export const trips = [
  [
    "Maasai Mara Safari",
    0,
    "Cross the Rift Valley and settle into camp.",
    "Look for big cats on a morning drive and explore the open plains after lunch.",
    "Take a final drive before heading home.",
  ],
  [
    "Amboseli Safari",
    1,
    "Travel towards Kilimanjaro for an evening on the plains.",
    "Follow the marshes in search of elephants and waterbirds.",
    "Enjoy a slow breakfast before the return journey.",
  ],
  [
    "Diani Beach Escape",
    2,
    "Settle in by the Indian Ocean.",
    "Walk the beach at low tide with a local guide.",
    "Plan a dhow outing or a quiet afternoon by the shore.",
    "Return via Ukunda.",
  ],
  [
    "Tsavo Discovery",
    3,
    "Explore the red earth tracks of Tsavo East.",
    "Watch the waterholes from a quiet viewpoint.",
    "Visit Mzima Springs in Tsavo West.",
    "Head home after breakfast.",
  ],
  [
    "Highland Retreat",
    4,
    "Travel through coffee country towards Mount Kenya.",
    "Explore forest trails with a guide.",
    "Stop for a farm visit on the way back.",
  ],
  [
    "Nairobi National Park",
    5,
    "Spend the morning looking for rhinos and giraffes against the city skyline.",
  ],
  [
    "Lake Naivasha",
    6,
    "Pair a lakeside lunch with a guided boat ride to spot fish eagles.",
  ],
  [
    "Hell’s Gate",
    7,
    "Explore the volcanic cliffs by bicycle or vehicle with a guide.",
  ],
  [
    "Scenic road trip",
    4,
    "Break the drive to the highlands with scenic stops and a picnic.",
  ],
  [
    "Cultural road trip",
    4,
    "Arrange a community-led visit and a local cooking session.",
  ],
  [
    "Corporate team building",
    6,
    "Combine a lakeside team challenge with time for a shared meal.",
  ],
  [
    "School outing",
    5,
    "Plan a guided wildlife lesson around the class timetable.",
  ],
].map(([name, index, ...days]) => ({
  name: String(name),
  place: places[Number(index)],
  pic: [0, 1, 2, 1, 3, 3, 3, 3][Number(index)],
  days: days.map(String),
  url:
    (days.length === 1 ? "/one-day-trips/" : "/packages/") + slug(String(name)),
}));
export const posts = [
  [
    "Tips",
    "Planning a safari with children",
    "Start with the drive, not the lodge. Ask how long each stretch takes and where you can stop. Build a quiet afternoon into the itinerary and confirm meal times, cot availability and age limits before booking.",
    0,
  ],
  [
    "Destinations",
    "A morning in Amboseli",
    "Start by the marshes. Look past the elephants for small birds balancing on reeds. Leave time to watch one stretch of water change as the sun climbs.",
    1,
  ],
  [
    "Culture",
    "Visiting with care",
    "Ask your host before taking photographs. Agree on any fees in advance and let local guides explain which spaces are open to visitors.",
    9,
  ],
  [
    "Adventure",
    "A day on two wheels",
    "For a ride at Hell’s Gate, ask about bicycle sizes, helmets and route length. Leave room in your day for frequent stops beneath the cliffs.",
    7,
  ],
] as const;
