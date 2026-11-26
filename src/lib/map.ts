/**
 * Schematic map: one Voronoi cell per quarter, built from the approximate
 * centre points. The cells are an abstraction ("who is nearest"), not real
 * boundaries.
 */

import { Delaunay } from "d3-delaunay";
import { QUARTERS } from "./quarters";

export const MAP_WIDTH = 600;
export const MAP_HEIGHT = 740;
const PADDING = 62;
/** Distance of the invisible ring of points that gives the outer cells their shape. */
const RING = 58;

export interface Cell {
  slug: string;
  name: string;
  /** SVG path of the cell. */
  path: string;
  /** Where the label goes. */
  x: number;
  y: number;
  /** False when the cell is too small for its name. */
  label: boolean;
  /** 0 to 1, fixed per quarter: a slight variation of brightness. */
  tone: number;
}

type Point = [number, number];

function project(): Point[] {
  const meanLat = QUARTERS.reduce((sum, quarter) => sum + quarter.lat, 0) / QUARTERS.length;
  const squeeze = Math.cos((meanLat * Math.PI) / 180);
  const raw = QUARTERS.map((quarter): Point => [quarter.lon * squeeze, -quarter.lat]);
  const xs = raw.map((point) => point[0]);
  const ys = raw.map((point) => point[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min(
    (MAP_WIDTH - 2 * PADDING) / (maxX - minX),
    (MAP_HEIGHT - 2 * PADDING) / (maxY - minY),
  );
  const offsetX = (MAP_WIDTH - (maxX - minX) * scale) / 2;
  const offsetY = (MAP_HEIGHT - (maxY - minY) * scale) / 2;
  return raw.map(([x, y]) => [offsetX + (x - minX) * scale, offsetY + (y - minY) * scale]);
}

function centroid(polygon: Point[]): Point {
  let area = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < polygon.length - 1; i += 1) {
    const [x0, y0] = polygon[i];
    const [x1, y1] = polygon[i + 1];
    const cross = x0 * y1 - x1 * y0;
    area += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }
  return [cx / (3 * area), cy / (3 * area)];
}

/** Points placed outside the hull so that the outer cells close with a natural edge. */
function ring(sites: Point[]): Point[] {
  const hull = Delaunay.from(sites).hullPolygon() as Point[];
  const [cx, cy] = centroid([...hull, hull[0]]);
  const push = ([x, y]: Point): Point => {
    const length = Math.hypot(x - cx, y - cy) || 1;
    return [x + ((x - cx) / length) * RING, y + ((y - cy) / length) * RING];
  };
  const points: Point[] = [];
  hull.forEach((from, index) => {
    const to = hull[(index + 1) % hull.length];
    const parts = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 70));
    for (let part = 0; part < parts; part += 1) {
      const t = part / parts;
      points.push(push([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]));
    }
  });
  return points;
}

export function buildCells(): Cell[] {
  const sites = project();
  const voronoi = Delaunay.from([...sites, ...ring(sites)]).voronoi([0, 0, MAP_WIDTH, MAP_HEIGHT]);

  return QUARTERS.map((quarter, index) => {
    const polygon = voronoi.cellPolygon(index) as Point[];
    const [x, y] = centroid(polygon);
    const xs = polygon.map((point) => point[0]);
    const ys = polygon.map((point) => point[1]);
    const width = Math.max(...xs) - Math.min(...xs);
    const height = Math.max(...ys) - Math.min(...ys);
    const path =
      polygon.map(([px, py], i) => `${i === 0 ? "M" : "L"}${px.toFixed(1)} ${py.toFixed(1)}`).join("") + "Z";
    return {
      slug: quarter.slug,
      name: quarter.name,
      path,
      x: Number(x.toFixed(1)),
      y: Number(y.toFixed(1)),
      label: width * 0.72 > quarter.name.length * 5.4 && height > 30,
      tone: ((index * 37) % 11) / 10,
    };
  });
}
