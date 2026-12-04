import { useState, type KeyboardEvent } from "react";
import "./northIndianKundli.css";

type PlanetaryPosition = {
  longitude?: number;
  sign: string;
  degree: number;
  retrograde: boolean;
};

type HouseData = {
  method: string;
  ascendant: { longitude: number; sign: string; degree: number } | null;
  cusps: number[];
};

type HouseRegion = {
  house: number;
  center: [number, number];
  points: string;
};

const SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
const PLANET_LABELS: Record<string, string> = {
  Sun: "Su",
  Moon: "Mo",
  Mars: "Ma",
  Mercury: "Me",
  Jupiter: "Ju",
  Venus: "Ve",
  Saturn: "Sa",
  Rahu: "Ra",
  Ketu: "Ke",
};

const HOUSE_REGIONS: HouseRegion[] = [
  { house: 1, center: [150, 75], points: "150,0 225,75 150,150 75,75" },
  { house: 2, center: [75, 25], points: "0,0 150,0 75,75" },
  { house: 3, center: [25, 75], points: "0,0 75,75 0,150" },
  { house: 4, center: [75, 150], points: "0,150 75,75 150,150 75,225" },
  { house: 5, center: [25, 225], points: "0,150 75,225 0,300" },
  { house: 6, center: [75, 275], points: "0,300 75,225 150,300" },
  { house: 7, center: [150, 225], points: "150,150 225,225 150,300 75,225" },
  { house: 8, center: [225, 275], points: "150,300 225,225 300,300" },
  { house: 9, center: [275, 225], points: "300,300 225,225 300,150" },
  { house: 10, center: [225, 150], points: "300,150 225,225 150,150 225,75" },
  { house: 11, center: [275, 75], points: "300,0 300,150 225,75" },
  { house: 12, center: [225, 25], points: "150,0 225,75 300,0" },
];

function normalizedLongitude(longitude: number) {
  return ((longitude % 360) + 360) % 360;
}

function planetHouse(longitude: number, cusps: number[]) {
  const position = normalizedLongitude(longitude);
  return cusps.findIndex((startValue, index) => {
    const start = normalizedLongitude(startValue);
    const end = normalizedLongitude(cusps[(index + 1) % cusps.length]);
    return start < end ? position >= start && position < end : position >= start || position < end;
  });
}

function cuspSign(cusp: number) {
  return SIGNS[Math.floor(normalizedLongitude(cusp) / 30)];
}

export default function NorthIndianKundli({
  houses,
  planetaryPositions,
}: {
  houses?: HouseData;
  planetaryPositions?: Record<string, PlanetaryPosition>;
}) {
  const [selectedHouse, setSelectedHouse] = useState(0);
  if (!houses || !houses.ascendant || houses.cusps.length !== 12) {
    return (
      <div className="north-kundli-unavailable" role="status">
        <strong>House chart unavailable</strong>
        <p>Recalculate this profile to retrieve all twelve house cusps from the astrology engine.</p>
      </div>
    );
  }

  const placements = Object.entries(planetaryPositions ?? {}).flatMap(([name, position]) => {
    if (typeof position.longitude !== "number" || !Number.isFinite(position.longitude)) return [];
    const house = planetHouse(position.longitude, houses.cusps);
    return house < 0 ? [] : [{ name, position, house }];
  });
  const currentCusp = houses.cusps[selectedHouse];
  const currentPlacements = placements.filter((placement) => placement.house === selectedHouse);

  const selectHouse = (house: number) => setSelectedHouse(house);
  const handleKeyDown = (event: KeyboardEvent<SVGGElement>, house: number) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      selectHouse(house);
    }
  };

  return (
    <div className="north-kundli">
      <figure className="north-kundli-figure">
        <svg viewBox="0 0 300 300" role="group" aria-label="Interactive North Indian Kundli with Swiss Ephemeris house cusps">
          <rect className="north-kundli-frame" x="1" y="1" width="298" height="298" />
          {HOUSE_REGIONS.map(({ house, center, points }) => {
            const index = house - 1;
            const sign = cuspSign(houses.cusps[index]);
            const bodies = placements.filter((placement) => placement.house === index);
            const label = `House ${house}, ${sign}${bodies.length ? `, ${bodies.map(({ name }) => name).join(", ")}` : ", no planets placed"}`;
            return (
              <g
                key={house}
                className={`north-kundli-house${selectedHouse === index ? " is-selected" : ""}`}
                role="button"
                tabIndex={0}
                aria-label={label}
                aria-pressed={selectedHouse === index}
                onClick={() => selectHouse(index)}
                onKeyDown={(event) => handleKeyDown(event, index)}
              >
                <polygon points={points} />
                <text className="north-kundli-house-number" x={center[0]} y={center[1] - 13}>{house}</text>
                <text className="north-kundli-sign" x={center[0]} y={center[1]}>{sign}</text>
                <text className="north-kundli-planets" x={center[0]} y={center[1] + 14}>
                  {bodies.map(({ name }) => PLANET_LABELS[name] ?? name.slice(0, 2)).join(" · ") || "—"}
                </text>
              </g>
            );
          })}
          <text className="north-kundli-center" x="150" y="153">LAGNA</text>
        </svg>
        <figcaption>North Indian chart · {houses.method}</figcaption>
      </figure>
      <section className="north-kundli-detail" aria-live="polite">
        <span>SELECTED HOUSE</span>
        <h3>House {selectedHouse + 1} · {cuspSign(currentCusp)}</h3>
        <p>{houses.ascendant.sign} {houses.ascendant.degree.toFixed(2)}° ascendant · {cuspSign(currentCusp)} {(normalizedLongitude(currentCusp) % 30).toFixed(2)}° house cusp</p>
        {currentPlacements.length ? (
          <ul>
            {currentPlacements.map(({ name, position }) => (
              <li key={name}>
                <span>{name}{position.retrograde ? " · Rx" : ""}</span>
                <strong>{position.sign} {position.degree.toFixed(2)}°</strong>
              </li>
            ))}
          </ul>
        ) : <p>No planetary placements in this house at the calculated birth time.</p>}
        <small>Planet positions are assigned using the returned {houses.method} cusp intervals.</small>
      </section>
    </div>
  );
}
