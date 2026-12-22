import dictionary from "./dictionary.json";
const terms: Record<string, [string, string]> = {
  Home: ["Mwanzo", "Accueil"],
  Destinations: ["Maeneo", "Destinations"],
  Packages: ["Safari", "Circuits"],
  "One-Day Trips": ["Safari za siku moja", "Excursions"],
  Gallery: ["Picha", "Galerie"],
  Blog: ["Makala", "Blog"],
  "About Us": ["Kutuhusu", "À propos"],
  "Contact Us": ["Wasiliana nasi", "Contact"],
  "Hotel Booking": ["Hoteli", "Hôtels"],
  "Book Now": ["Weka nafasi", "Réserver"],
  "Explore Packages": ["Angalia safari", "Voir les circuits"],
  "Get in Touch": ["Wasiliana nasi", "Nous contacter"],
  "Find Trips": ["Tafuta safari", "Rechercher"],
  Destination: ["Mahali", "Destination"],
  "Travel month": ["Mwezi wa safari", "Mois du voyage"],
  Travellers: ["Wasafiri", "Voyageurs"],
  Duration: ["Muda", "Durée"],
  "Where to?": ["Wapi?", "Où ?"],
  "When are you going?": ["Lini?", "Quand ?"],
  "Who’s travelling?": ["Nani atasafiri?", "Avec qui ?"],
  "Any length": ["Muda wowote", "Toutes durées"],
  "Featured safaris": ["Safari maalum", "Safaris à découvrir"],
  "Explore Kenya": ["Tembelea Kenya", "Découvrir le Kenya"],
  "View all packages →": ["Safari zote →", "Tous les circuits →"],
  "Request a quote": ["Omba bei", "Demander un devis"],
  "From a day in Nairobi National Park to a family safari in the Maasai Mara, find a trip that fits your plans.":
    [
      "Kutoka siku moja Nairobi National Park hadi safari ya familia Maasai Mara, pata safari inayokufaa.",
      "Du parc national de Nairobi au Maasai Mara en famille, trouvez le voyage qui vous convient.",
    ],
};

Object.assign(terms, dictionary);
const index = new Map(
  Object.entries(terms).map(([key, pair]) => [key.toLowerCase(), pair]),
);
export const translate = (lang: string) => (input: string) => {
  if (!input || lang === "en") return input;
  const key = input.trim();
  const result = (
    terms[key] && Object.hasOwn(terms, key)
      ? terms[key]
      : index.get(key.toLowerCase())
  )?.[lang === "sw" ? 0 : 1];
  return result ? input.replace(key, () => result) : input;
};
