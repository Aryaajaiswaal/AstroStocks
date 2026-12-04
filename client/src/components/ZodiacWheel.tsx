const SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
const GLYPHS = ["♈", "♉", "♊", "♋", "♌", "♍", "♎", "♏", "♐", "♑", "♒", "♓"];

export default function ZodiacWheel({ rashi, nakshatra }: { rashi: string; nakshatra: string }) {
  const selected = SIGNS.findIndex((sign) => sign.toLowerCase() === rashi.trim().toLowerCase());
  const points = SIGNS.map((_, index) => {
    const angle = (index / SIGNS.length) * Math.PI * 2 - Math.PI / 2;
    return { x: 100 + Math.cos(angle) * 69, y: 100 + Math.sin(angle) * 69 };
  });

  return (
    <figure className="zodiac-wheel" role="img" aria-label={selected >= 0 ? `Engine-calculated Rashi ${rashi}${nakshatra ? ` and Nakshatra ${nakshatra}` : ""}` : "Zodiac wheel awaiting engine-calculated profile"}>
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <circle className="wheel-orbit" cx="100" cy="100" r="86" />
        <circle className="wheel-orbit inner" cx="100" cy="100" r="51" />
        {points.map((point, index) => <g key={SIGNS[index]}>
          <line className={`wheel-spoke${index === selected ? " selected" : ""}`} x1="100" y1="100" x2={point.x} y2={point.y} />
          <circle className={`wheel-node${index === selected ? " selected" : ""}`} cx={point.x} cy={point.y} r={index === selected ? 4 : 2} />
          <text className={`wheel-glyph${index === selected ? " selected" : ""}`} x={100 + Math.cos((index / 12) * Math.PI * 2 - Math.PI / 2) * 77} y={104 + Math.sin((index / 12) * Math.PI * 2 - Math.PI / 2) * 77}>{GLYPHS[index]}</text>
        </g>)}
        <circle className="wheel-core" cx="100" cy="100" r="24" />
        <text className="wheel-core-label" x="100" y="103" textAnchor="middle">{selected >= 0 ? GLYPHS[selected] : "✦"}</text>
      </svg>
      <figcaption>{selected >= 0 ? `RASHI · ${rashi.toUpperCase()}` : "12-SIGN CELESTIAL REFERENCE"}{nakshatra ? <small>NAKSHATRA · {nakshatra.toUpperCase()}</small> : null}</figcaption>
    </figure>
  );
}
