/**
 * Quarters of Antananarivo followed by Jiro.
 *
 * Coordinates are approximate centre points, good enough for a schematic map.
 * They are NOT administrative boundaries. Zones are editorial groupings
 * (not the official arrondissements).
 */

export type Zone = "Centre" | "Nord" | "Est" | "Sud" | "Ouest";

export interface Quarter {
  slug: string;
  name: string;
  zone: Zone;
  lat: number;
  lon: number;
}

export const QUARTERS: readonly Quarter[] = [
  // Centre
  { slug: "analakely", name: "Analakely", zone: "Centre", lat: -18.9075, lon: 47.526 },
  { slug: "antaninarenina", name: "Antaninarenina", zone: "Centre", lat: -18.9112, lon: 47.5252 },
  { slug: "isoraka", name: "Isoraka", zone: "Centre", lat: -18.9122, lon: 47.5212 },
  { slug: "tsaralalana", name: "Tsaralalàna", zone: "Centre", lat: -18.9052, lon: 47.5228 },
  { slug: "ambohijatovo", name: "Ambohijatovo", zone: "Centre", lat: -18.9128, lon: 47.5292 },
  { slug: "behoririka", name: "Behoririka", zone: "Centre", lat: -18.902, lon: 47.5272 },
  { slug: "faravohitra", name: "Faravohitra", zone: "Centre", lat: -18.9055, lon: 47.5312 },
  { slug: "andohalo", name: "Andohalo", zone: "Centre", lat: -18.9198, lon: 47.5312 },
  { slug: "anosy", name: "Anosy", zone: "Centre", lat: -18.9182, lon: 47.5208 },
  { slug: "mahamasina", name: "Mahamasina", zone: "Centre", lat: -18.9202, lon: 47.5258 },
  { slug: "ampefiloha", name: "Ampefiloha", zone: "Centre", lat: -18.9162, lon: 47.5132 },

  // Nord
  { slug: "antanimena", name: "Antanimena", zone: "Nord", lat: -18.8962, lon: 47.5232 },
  { slug: "ankadifotsy", name: "Ankadifotsy", zone: "Nord", lat: -18.899, lon: 47.5302 },
  { slug: "ambodivona", name: "Ambodivona", zone: "Nord", lat: -18.8928, lon: 47.5298 },
  { slug: "ankorondrano", name: "Ankorondrano", zone: "Nord", lat: -18.8832, lon: 47.5222 },
  { slug: "alarobia", name: "Alarobia", zone: "Nord", lat: -18.8762, lon: 47.5218 },
  { slug: "ivandry", name: "Ivandry", zone: "Nord", lat: -18.8732, lon: 47.5302 },
  { slug: "soavimasoandro", name: "Soavimasoandro", zone: "Nord", lat: -18.8652, lon: 47.5312 },
  { slug: "ambatobe", name: "Ambatobe", zone: "Nord", lat: -18.8655, lon: 47.5452 },
  { slug: "analamahitsy", name: "Analamahitsy", zone: "Nord", lat: -18.8722, lon: 47.5482 },
  { slug: "manjakaray", name: "Manjakaray", zone: "Nord", lat: -18.8882, lon: 47.5372 },

  // Est
  { slug: "andravoahangy", name: "Andravoahangy", zone: "Est", lat: -18.896, lon: 47.5352 },
  { slug: "besarety", name: "Besarety", zone: "Est", lat: -18.8992, lon: 47.5392 },
  { slug: "ampandrana", name: "Ampandrana", zone: "Est", lat: -18.9042, lon: 47.5372 },
  { slug: "antsakaviro", name: "Antsakaviro", zone: "Est", lat: -18.9082, lon: 47.5362 },
  { slug: "ampasanimalo", name: "Ampasanimalo", zone: "Est", lat: -18.9138, lon: 47.5402 },
  { slug: "tsiadana", name: "Tsiadana", zone: "Est", lat: -18.9152, lon: 47.5462 },
  { slug: "ankatso", name: "Ankatso", zone: "Est", lat: -18.9172, lon: 47.5598 },
  { slug: "ambohipo", name: "Ambohipo", zone: "Est", lat: -18.9232, lon: 47.5558 },
  { slug: "ampasampito", name: "Ampasampito", zone: "Est", lat: -18.8992, lon: 47.5528 },
  { slug: "nanisana", name: "Nanisana", zone: "Est", lat: -18.8892, lon: 47.5502 },
  { slug: "ambanidia", name: "Ambanidia", zone: "Est", lat: -18.9202, lon: 47.5392 },

  // Sud
  { slug: "tsimbazaza", name: "Tsimbazaza", zone: "Sud", lat: -18.9292, lon: 47.5272 },
  { slug: "soanierana", name: "Soanierana", zone: "Sud", lat: -18.9302, lon: 47.5198 },
  { slug: "ankadimbahoaka", name: "Ankadimbahoaka", zone: "Sud", lat: -18.9392, lon: 47.5232 },
  { slug: "mandroseza", name: "Mandroseza", zone: "Sud", lat: -18.9332, lon: 47.5478 },
  { slug: "androndra", name: "Androndra", zone: "Sud", lat: -18.9335, lon: 47.5392 },
  { slug: "anosibe", name: "Anosibe", zone: "Sud", lat: -18.9302, lon: 47.5112 },
  { slug: "anosizato", name: "Anosizato", zone: "Sud", lat: -18.9372, lon: 47.5002 },

  // Ouest
  { slug: "isotry", name: "Isotry", zone: "Ouest", lat: -18.9102, lon: 47.5172 },
  { slug: "67ha", name: "67 Ha", zone: "Ouest", lat: -18.9062, lon: 47.5082 },
  { slug: "andavamamba", name: "Andavamamba", zone: "Ouest", lat: -18.9108, lon: 47.5098 },
  { slug: "anatihazo", name: "Anatihazo", zone: "Ouest", lat: -18.9152, lon: 47.5058 },
  { slug: "antohomadinika", name: "Antohomadinika", zone: "Ouest", lat: -18.9012, lon: 47.5122 },
  { slug: "ankazomanga", name: "Ankazomanga", zone: "Ouest", lat: -18.8932, lon: 47.5112 },
  { slug: "andraharo", name: "Andraharo", zone: "Ouest", lat: -18.8812, lon: 47.5112 },
  { slug: "ambohimanarina", name: "Ambohimanarina", zone: "Ouest", lat: -18.8722, lon: 47.5052 },
];

export const ZONES: readonly Zone[] = ["Centre", "Nord", "Est", "Sud", "Ouest"];

const BY_SLUG = new Map(QUARTERS.map((quarter) => [quarter.slug, quarter]));

export function findQuarter(slug: string): Quarter | undefined {
  return BY_SLUG.get(slug);
}

export function isQuarterSlug(slug: string): boolean {
  return BY_SLUG.has(slug);
}
