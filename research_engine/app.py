from __future__ import annotations

import math
import re
from datetime import date, datetime, timedelta, timezone
from typing import Any, Literal
from zoneinfo import ZoneInfo

import swisseph as swe
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field, model_validator

RULESET_VERSION = "vedic_v1.1"
NumerologySystem = Literal["Pythagorean", "Chaldean"]
NUMEROLOGY_VERSIONS = {"Pythagorean": "pythagorean_v1.0", "Chaldean": "chaldean_v1.0"}
NUMEROLOGY_VERSION = NUMEROLOGY_VERSIONS["Pythagorean"]
EPHEMERIS_VERSION = "Swiss Ephemeris 2.10.03"
SIDEREAL_MODE = "Lahiri"
HOUSE_SYSTEM = "Placidus"

swe.set_sid_mode(swe.SIDM_LAHIRI)

PLANETS = {
    "Sun": swe.SUN,
    "Moon": swe.MOON,
    "Mercury": swe.MERCURY,
    "Venus": swe.VENUS,
    "Mars": swe.MARS,
    "Jupiter": swe.JUPITER,
    "Saturn": swe.SATURN,
}
DASHA_LORDS = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"]
DASHA_YEARS = {"Ketu": 7, "Venus": 20, "Sun": 6, "Moon": 10, "Mars": 7, "Rahu": 18, "Jupiter": 16, "Saturn": 19, "Mercury": 17}
SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"]
SIGN_ELEMENTS = {"Aries": "Fire", "Leo": "Fire", "Sagittarius": "Fire", "Taurus": "Earth", "Virgo": "Earth", "Capricorn": "Earth", "Gemini": "Air", "Libra": "Air", "Aquarius": "Air", "Cancer": "Water", "Scorpio": "Water", "Pisces": "Water"}
SIGN_LORDS = {"Aries": "Mars", "Taurus": "Venus", "Gemini": "Mercury", "Cancer": "Moon", "Leo": "Sun", "Virgo": "Mercury", "Libra": "Venus", "Scorpio": "Mars", "Sagittarius": "Jupiter", "Capricorn": "Saturn", "Aquarius": "Saturn", "Pisces": "Jupiter"}
NAKSHATRAS = ["Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha", "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishtha", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati"]
NAKSHATRA_LORDS = [DASHA_LORDS[index % 9] for index in range(27)]

KNOWN_LOCATIONS = {
    "chandigarh": {"latitude": 30.7333, "longitude": 76.7794, "timezone": "Asia/Kolkata"},
    "new delhi": {"latitude": 28.6139, "longitude": 77.2090, "timezone": "Asia/Kolkata"},
    "delhi": {"latitude": 28.6139, "longitude": 77.2090, "timezone": "Asia/Kolkata"},
    "mumbai": {"latitude": 19.0760, "longitude": 72.8777, "timezone": "Asia/Kolkata"},
    "bengaluru": {"latitude": 12.9716, "longitude": 77.5946, "timezone": "Asia/Kolkata"},
    "bangalore": {"latitude": 12.9716, "longitude": 77.5946, "timezone": "Asia/Kolkata"},
    "pune": {"latitude": 18.5204, "longitude": 73.8567, "timezone": "Asia/Kolkata"},
    "chennai": {"latitude": 13.0827, "longitude": 80.2707, "timezone": "Asia/Kolkata"},
    "hyderabad": {"latitude": 17.3850, "longitude": 78.4867, "timezone": "Asia/Kolkata"},
    "kolkata": {"latitude": 22.5726, "longitude": 88.3639, "timezone": "Asia/Kolkata"},
}

STOCK_PROFILES = {
    "TCS": {"company": "Tata Consultancy Services", "sector": "IT Services", "reference_date": "2004-08-25", "reference_type": "NSE listing session", "latitude": 19.0760, "longitude": 72.8777, "timezone": "Asia/Kolkata", "reference_precision": "session", "confidence": 0.68},
    "INFY": {"company": "Infosys Limited", "sector": "IT Services", "reference_date": "1993-06-14", "reference_type": "public listing reference", "latitude": 12.9716, "longitude": 77.5946, "timezone": "Asia/Kolkata", "reference_precision": "date_only", "confidence": 0.58},
    "RELIANCE": {"company": "Reliance Industries", "sector": "Diversified", "reference_date": "1977-11-01", "reference_type": "public listing reference", "latitude": 19.0760, "longitude": 72.8777, "timezone": "Asia/Kolkata", "reference_precision": "date_only", "confidence": 0.52},
    "HDFCBANK": {"company": "HDFC Bank", "sector": "Banking", "reference_date": "1995-05-19", "reference_type": "public listing reference", "latitude": 19.0760, "longitude": 72.8777, "timezone": "Asia/Kolkata", "reference_precision": "date_only", "confidence": 0.54},
    "ICICIBANK": {"company": "ICICI Bank", "sector": "Banking", "reference_date": "1998-09-01", "reference_type": "public listing reference", "latitude": 19.0760, "longitude": 72.8777, "timezone": "Asia/Kolkata", "reference_precision": "date_only", "confidence": 0.50},
    "SBIN": {"company": "State Bank of India", "sector": "Banking", "reference_date": "1994-03-01", "reference_type": "public listing reference", "latitude": 19.0760, "longitude": 72.8777, "timezone": "Asia/Kolkata", "reference_precision": "date_only", "confidence": 0.42},
    "ITC": {"company": "ITC Limited", "sector": "FMCG", "reference_date": "1990-01-01", "reference_type": "public listing reference", "latitude": 22.5726, "longitude": 88.3639, "timezone": "Asia/Kolkata", "reference_precision": "date_only", "confidence": 0.40},
    "LT": {"company": "Larsen & Toubro", "sector": "Engineering", "reference_date": "1950-01-01", "reference_type": "public listing reference", "latitude": 19.0760, "longitude": 72.8777, "timezone": "Asia/Kolkata", "reference_precision": "date_only", "confidence": 0.36},
}

class BirthInput(BaseModel):
    birth_date: date
    birth_time: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$")
    place: str
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    timezone: str | None = None
    name: str | None = None
    numerology_system: NumerologySystem = "Pythagorean"

    @model_validator(mode="after")
    def validate_coordinates(self):
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("Latitude and longitude must be provided together.")
        if self.latitude is not None and not self.timezone:
            raise ValueError("An explicit timezone is required with explicit coordinates.")
        return self

class AlignmentRequest(BaseModel):
    symbol: str
    birth: BirthInput
    numerology_system: NumerologySystem | None = None
    calculation_date: date | None = None

class TechnicalCandle(BaseModel):
    time: int
    open: float
    high: float
    low: float
    close: float
    volume: float = 0

class TechnicalRequest(BaseModel):
    symbol: str
    candles: list[TechnicalCandle]

class NewsItemInput(BaseModel):
    title: str
    publisher: str
    url: str
    published_at: str
    source_url: str | None = None

class NewsRequest(BaseModel):
    symbol: str
    query: str
    items: list[NewsItemInput]

class FusionRequest(BaseModel):
    symbol: str
    market_change_percent: float | None = Field(default=None, allow_inf_nan=False)
    technical_score: float | None = Field(default=None, ge=-1, le=1, allow_inf_nan=False)
    technical_confidence: float = Field(default=0, ge=0, le=1, allow_inf_nan=False)
    ml_probability_up: float | None = Field(default=None, ge=0, le=1, allow_inf_nan=False)
    ml_confidence: float = Field(default=0, ge=0, le=1, allow_inf_nan=False)
    news_score: float | None = Field(default=None, ge=-1, le=1, allow_inf_nan=False)
    news_confidence: float = Field(default=0, ge=0, le=1, allow_inf_nan=False)
    astro_score: float | None = Field(default=None, ge=-1, le=1, allow_inf_nan=False)
    astro_direction: Literal["favourable", "unfavourable", "neutral", "unavailable"] = "unavailable"
    astro_confidence: float = Field(default=0, ge=0, le=1, allow_inf_nan=False)

TECHNICAL_VERSION = "technical_v1.0"
NEWS_VERSION = "news_lexicon_v1.0"
NEWS_POSITIVE = {"beat", "beats", "growth", "grows", "profit", "profits", "surge", "surges", "strong", "upgrade", "upgraded", "outperform", "optimistic", "record", "gain", "gains", "positive", "rally", "rallies", "buy", "bullish", "expansion", "wins", "win"}
NEWS_NEGATIVE = {"miss", "misses", "loss", "losses", "fall", "falls", "drop", "drops", "weak", "downgrade", "downgraded", "underperform", "concern", "concerns", "lawsuit", "fraud", "cut", "cuts", "negative", "sell", "bearish", "layoff", "layoffs", "decline", "declines", "risk", "risks"}
FUSION_VERSION = "fusion_v1.0"
FUSION_WEIGHTS = {"market": 0.20, "technical": 0.30, "ml": 0.30, "news": 0.20}

app = FastAPI(title="AstroStocks Research Engine", version="0.1.0")

def sma(values: list[float], period: int) -> float | None:
    return sum(values[-period:]) / period if len(values) >= period else None

def ema_series(values: list[float], period: int) -> list[float | None]:
    if len(values) < period:
        return [None] * len(values)
    output: list[float | None] = [None] * (period - 1)
    previous = sum(values[:period]) / period
    output.append(previous)
    multiplier = 2 / (period + 1)
    for value in values[period:]:
        previous = (value - previous) * multiplier + previous
        output.append(previous)
    return output

def rsi(values: list[float], period: int = 14) -> float | None:
    if len(values) <= period:
        return None
    changes = [values[index] - values[index - 1] for index in range(1, len(values))]
    gains = [max(change, 0) for change in changes]
    losses = [max(-change, 0) for change in changes]
    average_gain = sum(gains[:period]) / period
    average_loss = sum(losses[:period]) / period
    for index in range(period, len(gains)):
        average_gain = ((average_gain * (period - 1)) + gains[index]) / period
        average_loss = ((average_loss * (period - 1)) + losses[index]) / period
    if average_gain == 0 and average_loss == 0:
        return 50.0
    if average_loss == 0:
        return 100.0
    return 100 - (100 / (1 + average_gain / average_loss))

def stddev(values: list[float]) -> float:
    if not values:
        return 0
    mean = sum(values) / len(values)
    return math.sqrt(sum((value - mean) ** 2 for value in values) / len(values))

def sanitize_candles(candles: list[TechnicalCandle]) -> tuple[list[TechnicalCandle], list[str]]:
    """Drop invalid/duplicate candles, enforce chronological order. Never fabricate values."""
    limitations: list[str] = []
    if not candles:
        return [], ["No OHLCV candles were provided."]
    cleaned: list[TechnicalCandle] = []
    seen_times: set[int] = set()
    for candle in candles:
        if candle.time in seen_times:
            continue
        if not all(isinstance(v, (int, float)) and math.isfinite(v) for v in (candle.open, candle.high, candle.low, candle.close, candle.volume)):
            continue
        if (
            candle.time <= 0
            or min(candle.open, candle.high, candle.low, candle.close) <= 0
            or candle.high < max(candle.open, candle.close, candle.low)
            or candle.low > min(candle.open, candle.close, candle.high)
            or candle.volume < 0
        ):
            continue
        seen_times.add(candle.time)
        cleaned.append(candle)
    if len(cleaned) < len(candles):
        limitations.append("Dropped invalid OHLC bounds, non-finite values, negative volumes, or duplicate OHLCV candles.")
    if len(cleaned) >= 2 and any(cleaned[i].time < cleaned[i - 1].time for i in range(1, len(cleaned))):
        limitations.append("Candles were reordered into chronological sequence.")
    cleaned.sort(key=lambda c: c.time)
    return cleaned, limitations

def technical_signal(request: TechnicalRequest) -> dict[str, Any]:
    candles, sanitize_limitations = sanitize_candles(request.candles)
    closes = [candle.close for candle in candles]
    highs = [candle.high for candle in candles]
    lows = [candle.low for candle in candles]
    volumes = [candle.volume for candle in candles]
    if not candles:
        return {
            "score": 0,
            "direction": "insufficient_evidence",
            "confidence": 0,
            "timeframe": "20 trading days",
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "indicators": {},
            "evidence": [],
            "limitations": sanitize_limitations or ["No OHLCV candles were provided."],
            "calculation_version": TECHNICAL_VERSION,
            "data_points": 0,
        }
    ema12_values = ema_series(closes, 12)
    ema26_values = ema_series(closes, 26)
    ema12 = ema12_values[-1]
    ema26 = ema26_values[-1]
    macd_series = [left - right for left, right in zip(ema12_values, ema26_values) if left is not None and right is not None]
    macd = macd_series[-1] if macd_series else None
    macd_signal_series = ema_series(macd_series, 9)
    macd_signal = macd_signal_series[-1] if macd_signal_series else None
    middle = sma(closes, 20)
    deviation = stddev(closes[-20:]) if len(closes) >= 20 else None
    true_ranges = [max(candle.high - candle.low, abs(candle.high - candles[index - 1].close), abs(candle.low - candles[index - 1].close)) for index, candle in enumerate(candles) if index > 0]
    atr = sma(true_ranges, 14)
    returns = [math.log(closes[index] / closes[index - 1]) for index in range(1, len(closes)) if closes[index] > 0 and closes[index - 1] > 0]
    volatility = stddev(returns[-20:]) * math.sqrt(252) if len(returns) >= 20 else None
    momentum = closes[-1] / closes[-21] - 1 if len(closes) >= 21 else None
    drawdown = closes[-1] / max(closes[-20:]) - 1 if len(closes) >= 20 else None
    prior_volume_average = sum(volumes[-21:-1]) / 20 if len(volumes) >= 21 else 0
    volume_ratio = volumes[-1] / prior_volume_average if prior_volume_average > 0 else None
    values = {"sma_20": middle, "ema_12": ema12, "ema_26": ema26, "rsi_14": rsi(closes), "macd": macd, "macd_signal": macd_signal, "bollinger_upper": middle + (2 * deviation) if middle is not None and deviation is not None else None, "bollinger_middle": middle, "bollinger_lower": middle - (2 * deviation) if middle is not None and deviation is not None else None, "atr_14": atr, "volatility_20d": volatility, "momentum_20d": momentum, "drawdown_20d": drawdown, "volume_ratio_20d": volume_ratio}
    available = [value for value in values.values() if value is not None]
    limitations: list[str] = list(sanitize_limitations)
    if len(candles) < 30:
        limitations.append("At least 30 OHLCV points are required for a stable short-term technical read.")
    if len(candles) < 60:
        limitations.append("The six-month adapter returned fewer than 60 points; longer-window indicators are less reliable.")
    if len(candles) < 30 or not available:
        return {"score": 0, "direction": "insufficient_evidence", "confidence": 0, "timeframe": "20 trading days", "timestamp": datetime.now(timezone.utc).isoformat(), "indicators": values, "evidence": [], "limitations": limitations or ["No technical features could be calculated."], "calculation_version": TECHNICAL_VERSION, "data_points": len(candles)}
    score = 0.0
    evidence: list[str] = []
    if ema12 is not None and ema26 is not None:
        if ema12 > ema26: score += 0.30; evidence.append("EMA 12 is above EMA 26, a positive trend alignment.")
        else: score -= 0.30; evidence.append("EMA 12 is below EMA 26, a negative trend alignment.")
    rsi_value = values["rsi_14"]
    if rsi_value is not None:
        if 50 <= rsi_value <= 70: score += 0.18; evidence.append(f"RSI 14 is constructive at {rsi_value:.1f}.")
        elif rsi_value > 70: score -= 0.08; evidence.append(f"RSI 14 is elevated at {rsi_value:.1f}; momentum may be extended.")
        else: score -= 0.18; evidence.append(f"RSI 14 is weak at {rsi_value:.1f}.")
    if macd is not None and macd_signal is not None:
        score += 0.18 if macd > macd_signal else -0.18
        evidence.append("MACD is above its signal line." if macd > macd_signal else "MACD is below its signal line.")
    if momentum is not None:
        score += max(-0.18, min(0.18, momentum * 3))
        evidence.append(f"20-day momentum is {momentum * 100:.1f}%.")
    if volume_ratio is not None and volume_ratio > 1.2:
        evidence.append(f"Latest volume is {volume_ratio:.1f}× its 20-day average.")
    score = round(max(-1, min(1, score)), 4)
    confidence = round(min(0.92, 0.42 + min(len(candles), 130) / 130 * 0.32 + len(available) / len(values) * 0.18), 4)
    direction = "positive" if score >= 0.15 else "negative" if score <= -0.15 else "neutral"
    return {"score": score, "direction": direction, "confidence": confidence, "timeframe": "20 trading days", "timestamp": datetime.now(timezone.utc).isoformat(), "indicators": {key: round(value, 6) if isinstance(value, float) else value for key, value in values.items()}, "evidence": evidence, "limitations": limitations, "calculation_version": TECHNICAL_VERSION, "data_points": len(candles)}

def _parse_news_timestamp(value: str) -> datetime | None:
    text = (value or "").strip()
    if not text:
        return None
    # RFC 2822 common in RSS
    for fmt in ("%a, %d %b %Y %H:%M:%S %Z", "%a, %d %b %Y %H:%M:%S %z", "%Y-%m-%dT%H:%M:%S%z", "%Y-%m-%dT%H:%M:%SZ", "%Y-%m-%d %H:%M:%S", "%Y-%m-%d"):
        try:
            parsed = datetime.strptime(text.replace("GMT", "+0000").replace("UTC", "+0000"), fmt)
            if parsed.tzinfo is None:
                parsed = parsed.replace(tzinfo=timezone.utc)
            return parsed.astimezone(timezone.utc)
        except ValueError:
            continue
    try:
        # last resort: fromisoformat
        parsed = datetime.fromisoformat(text.replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        return parsed.astimezone(timezone.utc)
    except ValueError:
        return None

def news_sentiment(request: NewsRequest, now: datetime | None = None) -> dict[str, Any]:
    limitations = [
        "Headline lexicon sentiment is a weak text signal; it does not verify claims or read full articles.",
        "News coverage can be incomplete, duplicated, delayed, or influenced by publisher framing.",
    ]
    now = now or datetime.now(timezone.utc)
    seen_keys: set[str] = set()
    scored: list[tuple[NewsItemInput, float, datetime | None]] = []
    for item in request.items[:20]:
        title = (item.title or "").strip()
        if not title:
            continue
        key = (title.lower(), (item.url or "").strip().lower())
        if key in seen_keys:
            continue
        published = _parse_news_timestamp(item.published_at)
        if published is None:
            limitations.append(f"Unparseable publication timestamp skipped for one headline.")
            continue
        age_days = (now - published).total_seconds() / 86400
        if age_days < 0 or age_days > 14:
            continue
        seen_keys.add(key)
        words = set(re.findall(r"[a-z]+", title.lower()))
        positive = len(words & NEWS_POSITIVE)
        negative = len(words & NEWS_NEGATIVE)
        scored.append((item, max(-1, min(1, (positive - negative) / max(2, positive + negative))), published))
    if len(request.items) > len(scored):
        limitations.append("Dropped duplicate, stale (>14d), future-dated, or unparseable headlines.")
    if not scored:
        return {
            "label": "no_signal",
            "score": None,
            "confidence": 0,
            "itemCount": 0,
            "evidence": [],
            "limitations": limitations + ["No recent source-attributed headlines were returned."],
            "calculationVersion": NEWS_VERSION,
            "dataTimestamp": now.isoformat(),
        }
    score = round(sum(value for _, value, _ in scored) / len(scored), 4)
    non_neutral = [value for _, value, _ in scored if value != 0]
    agreement = abs(sum(1 if value > 0 else -1 for value in non_neutral)) / len(non_neutral) if non_neutral else 0
    confidence = round(min(0.82, 0.25 + min(len(scored), 8) / 8 * 0.3 + agreement * 0.25), 4)
    label = "positive" if score >= 0.15 else "negative" if score <= -0.15 else "mixed"
    evidence = [
        f"Scored {len(scored)} source-attributed headlines with {sum(value > 0 for _, value, _ in scored)} positive, "
        f"{sum(value < 0 for _, value, _ in scored)} negative, and {sum(value == 0 for _, value, _ in scored)} neutral lexical outcomes."
    ]
    if non_neutral:
        evidence.append(f"Directional headline agreement is {agreement * 100:.0f}% among non-neutral headlines.")
    latest = max(ts for _, _, ts in scored if ts is not None)
    return {
        "label": label,
        "score": score,
        "confidence": confidence,
        "itemCount": len(scored),
        "evidence": evidence,
        "limitations": limitations,
        "calculationVersion": NEWS_VERSION,
        "dataTimestamp": latest.isoformat(),
    }

def fusion_signal(request: FusionRequest) -> dict[str, Any]:
    raw_scores: dict[str, tuple[str, float | None, float, str]] = {
        "market": ("Live market move", max(-1, min(1, request.market_change_percent / 5)) if request.market_change_percent is not None else None, min(0.72, 0.35 + abs(request.market_change_percent or 0) / 10), "empirical"),
        "technical": ("Deterministic technical indicators", request.technical_score, request.technical_confidence, "empirical"),
        "ml": ("Walk-forward ML baseline", (request.ml_probability_up - 0.5) * 2 if request.ml_probability_up is not None else None, request.ml_confidence, "empirical"),
        "news": ("Source-attributed headline sentiment", request.news_score, request.news_confidence, "empirical"),
    }
    available = {key: value for key, value in raw_scores.items() if value[1] is not None and value[2] > 0}
    total_weight = sum(FUSION_WEIGHTS[key] for key in available)
    contributions: list[dict[str, Any]] = []
    for key, (label, score, confidence, _basis) in raw_scores.items():
        normalized_weight = FUSION_WEIGHTS[key] / total_weight if total_weight and key in available else 0
        contributions.append({"key": key, "label": label, "score": round(score, 4) if score is not None else None, "weight": round(normalized_weight, 4), "contribution": round((score or 0) * normalized_weight, 4), "confidence": round(max(0, min(1, confidence)), 4), "available": key in available, "basis": "empirical"})
    quantitative_score = round(sum(item["contribution"] for item in contributions), 4) if available else None
    quantitative_confidence = round(sum(item["confidence"] * item["weight"] for item in contributions), 4) if available else 0
    quantitative_direction = "insufficient_evidence" if quantitative_score is None else "positive" if quantitative_score >= 0.15 else "negative" if quantitative_score <= -0.15 else "neutral"
    limitations = ["The quantitative score is a normalized research consensus, not a return forecast or trade recommendation.", "Weights are fixed in this version and do not represent a statistically optimized portfolio model."]
    if len(available) < len(raw_scores): limitations.append(f"Only {len(available)} of {len(raw_scores)} empirical components were available for this run.")
    if request.astro_score is not None: limitations.append("The Vedic overlay is shown separately as a belief-based personalization layer and is not included in the empirical score.")

    def lens_direction(score, positive_threshold=0.15, negative_threshold=-0.15):
        if score is None:
            return "unavailable"
        if score >= positive_threshold:
            return "favourable"
        if score <= negative_threshold:
            return "unfavourable"
        return "neutral"

    lenses = []
    for item in contributions:
        lenses.append({
            "key": item["key"],
            "label": item["label"],
            "direction": lens_direction(item["score"]) if item["available"] else "unavailable",
            "score": item["score"],
            "confidence": item["confidence"],
            "timeframe": "short_term",
            "available": item["available"],
            "basis": "empirical",
        })
    astro_available = request.astro_score is not None
    astro_dir = request.astro_direction if astro_available else "unavailable"
    if astro_available and astro_dir not in ("favourable", "unfavourable", "neutral"):
        astro_dir = lens_direction(request.astro_score, 0.0, -0.05)
    lenses.append({
        "key": "personal_astro",
        "label": "Personal Vedic alignment",
        "direction": astro_dir,
        "score": request.astro_score,
        "confidence": request.astro_confidence if astro_available else 0,
        "timeframe": "personal",
        "available": astro_available,
        "basis": "belief_based",
    })
    available_lenses = [lens for lens in lenses if lens["available"] and lens["direction"] != "unavailable"]
    favourable_count = sum(1 for lens in available_lenses if lens["direction"] == "favourable")
    unfavourable_count = sum(1 for lens in available_lenses if lens["direction"] == "unfavourable")
    neutral_count = sum(1 for lens in available_lenses if lens["direction"] == "neutral")
    total_lenses = len(available_lenses)
    if total_lenses == 0:
        consensus = "insufficient_evidence"
        summary = "0 / 0 lenses available"
    else:
        summary = f"{favourable_count} / {total_lenses} lenses favourable"
        if favourable_count > unfavourable_count and favourable_count >= (total_lenses + 1) // 2:
            consensus = "favourable"
        elif unfavourable_count > favourable_count and unfavourable_count >= (total_lenses + 1) // 2:
            consensus = "unfavourable"
        else:
            consensus = "mixed"
    dispersion = None
    scores_for_disp = [lens["score"] for lens in available_lenses if isinstance(lens["score"], (int, float))]
    if len(scores_for_disp) >= 2:
        mean = sum(scores_for_disp) / len(scores_for_disp)
        dispersion = round((sum((s - mean) ** 2 for s in scores_for_disp) / len(scores_for_disp)) ** 0.5, 4)

    return {
        "symbol": request.symbol.upper(),
        "quantitative": {
            "score": quantitative_score,
            "direction": quantitative_direction,
            "confidence": quantitative_confidence,
            "contributions": contributions,
            "availableCount": len(available),
            "calculationVersion": FUSION_VERSION,
            "limitations": limitations,
        },
        "personalizedOverlay": {
            "score": request.astro_score,
            "direction": request.astro_direction,
            "confidence": request.astro_confidence if request.astro_score is not None else 0,
            "available": request.astro_score is not None,
            "basis": "belief_based",
            "limitations": [
                "This overlay is belief-based and has not been scientifically validated.",
                "It is not included in the empirical quantitative score.",
            ],
        },
        "lenses": lenses,
        "consensus": {
            "direction": consensus,
            "summary": summary,
            "favourable": favourable_count,
            "unfavourable": unfavourable_count,
            "neutral": neutral_count,
            "available": total_lenses,
            "dispersion": dispersion,
        },
        "provenance": {
            "dataTimestamp": datetime.now(timezone.utc).isoformat(),
            "components": [key for key, value in raw_scores.items() if value[1] is not None],
        },
    }

ML_VERSION = "ml_walk_forward_v1.2"
ML_FEATURES = ["momentum_5d", "momentum_20d", "rsi_14_scaled", "ema_spread_scaled", "volatility_20d", "volume_ratio_delta", "drawdown_20d"]

def ml_features(candles: list[TechnicalCandle], index: int) -> dict[str, float] | None:
    if index < 30:
        return None
    window = candles[: index + 1]
    closes = [candle.close for candle in window]
    volumes = [candle.volume for candle in window]
    if len(closes) < 22:
        return None
    rsi_value = rsi(closes)
    ema12_values = ema_series(closes, 12)
    ema26_values = ema_series(closes, 26)
    ema12 = ema12_values[-1]
    ema26 = ema26_values[-1]
    if rsi_value is None or ema12 is None or ema26 is None:
        return None
    returns = [math.log(closes[position] / closes[position - 1]) for position in range(1, len(closes))]
    volatility = stddev(returns[-20:]) * math.sqrt(252) if len(returns) >= 20 else None
    prior_volume_average = sum(volumes[-21:-1]) / 20 if len(volumes) >= 21 else 0
    volume_ratio = volumes[-1] / prior_volume_average if prior_volume_average > 0 else None
    drawdown = closes[-1] / max(closes[-20:]) - 1 if len(closes) >= 20 else None
    return {
        "momentum_5d": closes[-1] / closes[-6] - 1,
        "momentum_20d": closes[-1] / closes[-21] - 1,
        "rsi_14_scaled": (rsi_value - 50) / 50,
        "ema_spread_scaled": (ema12 - ema26) / closes[-1],
        "volatility_20d": volatility if volatility is not None else 0,
        "volume_ratio_delta": (volume_ratio if volume_ratio is not None else 1) - 1,
        "drawdown_20d": drawdown if drawdown is not None else 0,
    }

def logistic_fit(rows: list[dict[str, float]], labels: list[int]) -> tuple[list[float], float, list[float], list[float]]:
    means = [sum(row[name] for row in rows) / len(rows) for name in ML_FEATURES]
    scales = [max(stddev([row[name] for row in rows]), 1e-6) for name in ML_FEATURES]
    weights = [0.0] * len(ML_FEATURES)
    intercept = 0.0
    for _ in range(260):
        gradient = [0.0] * len(ML_FEATURES)
        bias_gradient = 0.0
        for row, label in zip(rows, labels):
            vector = [(row[name] - means[index]) / scales[index] for index, name in enumerate(ML_FEATURES)]
            raw = intercept + sum(weight * value for weight, value in zip(weights, vector))
            probability = 1 / (1 + math.exp(-max(-30, min(30, raw))))
            error = probability - label
            bias_gradient += error
            for index, value in enumerate(vector): gradient[index] += error * value
        rate = 0.045 / len(rows)
        intercept -= rate * bias_gradient
        weights = [weight - rate * (gradient[index] + 0.08 * weight) for index, weight in enumerate(weights)]
    return weights, intercept, means, scales

def logistic_predict(row: dict[str, float], model: tuple[list[float], float, list[float], list[float]]) -> float:
    weights, intercept, means, scales = model
    vector = [(row[name] - means[index]) / scales[index] for index, name in enumerate(ML_FEATURES)]
    raw = intercept + sum(weight * value for weight, value in zip(weights, vector))
    return 1 / (1 + math.exp(-max(-30, min(30, raw))))

def ml_signal(request: TechnicalRequest) -> dict[str, Any]:
    candles, sanitize_limitations = sanitize_candles(request.candles)
    rows = [ml_features(candles, index) for index in range(len(candles))]
    valid_start = 30
    validation_predictions: list[tuple[float, int]] = []
    benchmark_predictions: list[tuple[float, int]] = []
    minimum_training = 36
    for index in range(minimum_training, len(candles) - 1):
        train_rows = [row for row in rows[valid_start:index] if row is not None]
        train_labels = [1 if candles[row_index + 1].close > candles[row_index].close else 0 for row_index in range(valid_start, index) if rows[row_index] is not None]
        if len(train_rows) < 20 or rows[index] is None:
            continue
        model = logistic_fit(train_rows, train_labels)
        actual = 1 if candles[index + 1].close > candles[index].close else 0
        validation_predictions.append((logistic_predict(rows[index], model), actual))
        benchmark_predictions.append((sum(train_labels) / len(train_labels), actual))
    limitations = [
        "This is a next-session direction classifier, not a price target or trade instruction.",
        "Walk-forward results are historical diagnostics and can degrade under regime change.",
        "The baseline does not include fundamentals, news, transaction costs, slippage, or market-impact modeling.",
        "Confidence is a heuristic, not a calibrated probability of model correctness.",
        "expected_return_proxy is a transformed probability margin, not an estimated return magnitude.",
        *sanitize_limitations,
    ]
    latest_features = rows[-1] if rows else None
    data_timestamp = datetime.fromtimestamp(candles[-1].time, tz=timezone.utc).isoformat() if candles else None
    if len(candles) < 60 or latest_features is None or len(validation_predictions) < 15:
        limitations.append("At least 60 OHLCV points and 15 walk-forward validation points are required.")
        return {"direction": "insufficient_evidence", "probability_up": None, "expected_return_proxy": None, "confidence": 0, "horizon": "next trading session", "model": "regularized logistic baseline", "calculation_version": ML_VERSION, "training_points": 0, "validation_points": len(validation_predictions), "validation_accuracy": None, "validation_brier_score": None, "benchmark_accuracy": None, "benchmark_brier_score": None, "beats_benchmark": None, "features": latest_features or {}, "evidence": [], "limitations": limitations, "data_timestamp": data_timestamp}
    final_rows = [row for row in rows[valid_start:-1] if row is not None]
    final_labels = [1 if candles[index + 1].close > candles[index].close else 0 for index in range(valid_start, len(candles) - 1) if rows[index] is not None]
    model = logistic_fit(final_rows, final_labels)
    probability = logistic_predict(latest_features, model)
    accuracy = sum((prediction >= 0.5) == bool(label) for prediction, label in validation_predictions) / len(validation_predictions)
    brier = sum((prediction - label) ** 2 for prediction, label in validation_predictions) / len(validation_predictions)
    benchmark_accuracy = sum((prediction >= 0.5) == bool(label) for prediction, label in benchmark_predictions) / len(benchmark_predictions)
    benchmark_brier = sum((prediction - label) ** 2 for prediction, label in benchmark_predictions) / len(benchmark_predictions)
    confidence = min(0.9, max(0.35, 0.35 + abs(probability - 0.5) * 0.8 + max(0, accuracy - 0.5) * 0.6))
    direction = "positive" if probability >= 0.55 else "negative" if probability <= 0.45 else "neutral"
    beats_benchmark = brier < benchmark_brier
    evidence = [
        f"Walk-forward accuracy: {accuracy * 100:.1f}% across {len(validation_predictions)} historical validation points.",
        f"Majority-rate benchmark accuracy: {benchmark_accuracy * 100:.1f}% and Brier score: {benchmark_brier:.4f}.",
        f"Model Brier score: {brier:.4f}; it {'outperformed' if beats_benchmark else 'did not outperform'} the benchmark on this validation window.",
        f"Probability of a positive next-session close: {probability * 100:.1f}%.",
    ]
    if latest_features["ema_spread_scaled"] > 0: evidence.append("Current EMA spread feature is positive.")
    if latest_features["momentum_20d"] > 0: evidence.append("20-day momentum feature is positive.")
    if latest_features["volume_ratio_delta"] > 0.2: evidence.append("Recent volume is above its 20-day baseline.")
    return {"direction": direction, "probability_up": round(probability, 4), "expected_return_proxy": round((probability - 0.5) * 2, 4), "confidence": round(confidence, 4), "horizon": "next trading session", "model": "regularized logistic baseline", "calculation_version": ML_VERSION, "training_points": len(final_rows), "validation_points": len(validation_predictions), "validation_accuracy": round(accuracy, 4), "validation_brier_score": round(brier, 4), "benchmark_accuracy": round(benchmark_accuracy, 4), "benchmark_brier_score": round(benchmark_brier, 4), "beats_benchmark": beats_benchmark, "features": {key: round(value, 6) for key, value in latest_features.items()}, "evidence": evidence, "limitations": limitations, "data_timestamp": data_timestamp}

def number_reduce(value: int) -> int:
    while value > 9 and value not in (11, 22, 33):
        value = sum(int(digit) for digit in str(value))
    return value

def numerology_for_date(value: date, system: NumerologySystem = "Pythagorean") -> dict[str, Any]:
    digits = "".join(str(value.year) + f"{value.month:02d}" + f"{value.day:02d}")
    total = sum(int(digit) for digit in digits)
    return {"life_path": number_reduce(total), "birth_day": number_reduce(value.day), "input": value.isoformat(), "system": system, "steps": {"digits": digits, "digit_sum": total, "reduction": number_reduce(total)}, "ruleset_version": NUMEROLOGY_VERSIONS[system]}

CHALDEAN_LETTER_VALUES = {
    "A": 1, "I": 1, "J": 1, "Q": 1, "Y": 1,
    "B": 2, "K": 2, "R": 2,
    "C": 3, "G": 3, "L": 3, "S": 3,
    "D": 4, "M": 4, "T": 4,
    "E": 5, "H": 5, "N": 5, "X": 5,
    "U": 6, "V": 6, "W": 6,
    "O": 7, "Z": 7,
    "F": 8, "P": 8,
}

def numerology_for_name(name: str, system: NumerologySystem = "Pythagorean") -> dict[str, Any]:
    clean = re.sub(r"[^A-Z]", "", name.upper())
    if system == "Chaldean":
        total = sum(CHALDEAN_LETTER_VALUES[char] for char in clean)
        expression = total
        while expression > 9:
            expression = sum(int(digit) for digit in str(expression))
    else:
        total = sum(((ord(char) - 65) % 9) + 1 for char in clean)
        expression = number_reduce(total)
    return {"expression": expression, "input": name, "letter_sum": total, "system": system, "ruleset_version": NUMEROLOGY_VERSIONS[system]}

def normalize_place_key(place: str) -> str:
    """Normalize common place forms so 'Chandigarh' and 'Chandigarh, India' resolve consistently."""
    text = place.strip().lower()
    text = re.sub(r"\s+", " ", text)
    # Drop trailing country/region suffixes that do not change city identity for our directory
    for suffix in (", india", " india", ", in", " in"):
        if text.endswith(suffix):
            text = text[: -len(suffix)].strip(" ,")
    return text

def resolve_birth_location(birth: BirthInput) -> tuple[float, float, str, str]:
    place_key = normalize_place_key(birth.place)
    known = KNOWN_LOCATIONS.get(place_key)
    if known is None and place_key:
        # also try first token before comma (e.g. "New Delhi, India" already covered; "Chandigarh")
        first = place_key.split(",")[0].strip()
        known = KNOWN_LOCATIONS.get(first)
    latitude = birth.latitude if birth.latitude is not None else (known or {}).get("latitude")
    longitude = birth.longitude if birth.longitude is not None else (known or {}).get("longitude")
    tz_name = birth.timezone or (known or {}).get("timezone")
    if latitude is None or longitude is None or not tz_name:
        raise HTTPException(
            status_code=422,
            detail="Birth place could not be resolved to coordinates and timezone. Provide a known city (e.g. Chandigarh, Mumbai) or explicit latitude, longitude, and timezone.",
        )
    try:
        ZoneInfo(tz_name)
    except Exception as exc:
        raise HTTPException(status_code=422, detail="Birth timezone is not resolvable.") from exc
    return float(latitude), float(longitude), tz_name, "known_place_directory" if known else "explicit_coordinates"

def local_datetime(value: date, time_text: str, tz_name: str) -> datetime:
    parts = [int(part) for part in time_text.split(":")]
    zone = ZoneInfo(tz_name)
    naive = datetime(value.year, value.month, value.day, parts[0], parts[1], parts[2] if len(parts) > 2 else 0)
    candidates = [naive.replace(tzinfo=zone, fold=fold) for fold in (0, 1)]
    valid = [
        moment for moment in candidates
        if moment.astimezone(timezone.utc).astimezone(zone).replace(tzinfo=None) == naive
    ]
    if not valid:
        raise HTTPException(status_code=422, detail="Birth time does not exist in the selected timezone because of a daylight-saving transition.")
    if len(valid) == 2 and valid[0].utcoffset() != valid[1].utcoffset():
        raise HTTPException(status_code=422, detail="Birth time is ambiguous in the selected timezone because of a daylight-saving transition.")
    return valid[0]

def julian_day(moment: datetime) -> float:
    utc = moment.astimezone(timezone.utc)
    return swe.julday(utc.year, utc.month, utc.day, utc.hour + utc.minute / 60 + utc.second / 3600, swe.GREG_CAL)

def sign_for(longitude: float) -> tuple[str, int, float]:
    normalized = longitude % 360
    index = int(normalized // 30)
    return SIGNS[index], index, normalized % 30

def nakshatra_for(longitude: float) -> tuple[str, int, float]:
    normalized = longitude % 360
    span = 360 / 27
    index = min(26, int(normalized // span))
    pada = min(4, int((normalized % span) / (span / 4)) + 1)
    return NAKSHATRAS[index], pada, normalized % span

def planetary_positions(jd: float) -> dict[str, Any]:
    positions: dict[str, Any] = {}
    flags = swe.FLG_MOSEPH | swe.FLG_SIDEREAL | swe.FLG_SPEED
    for name, planet in PLANETS.items():
        values, _ = swe.calc_ut(jd, planet, flags)
        longitude = float(values[0] % 360)
        sign, sign_index, degree = sign_for(longitude)
        positions[name] = {"longitude": round(longitude, 6), "sign": sign, "sign_index": sign_index, "degree": round(degree, 6), "retrograde": float(values[3]) < 0}
    rahu_values, _ = swe.calc_ut(jd, swe.MEAN_NODE, flags)
    rahu_longitude = float(rahu_values[0] % 360)
    ketu_longitude = (rahu_longitude + 180) % 360
    for name, longitude in (("Rahu", rahu_longitude), ("Ketu", ketu_longitude)):
        sign, sign_index, degree = sign_for(longitude)
        positions[name] = {"longitude": round(longitude, 6), "sign": sign, "sign_index": sign_index, "degree": round(degree, 6), "retrograde": True}
    return positions

def houses_for(jd: float, latitude: float, longitude: float) -> dict[str, Any]:
    try:
        cusps, ascmc = swe.houses_ex(jd, latitude, longitude, b"P", swe.FLG_SIDEREAL)
        ascendant = float(ascmc[0] % 360)
        return {"method": HOUSE_SYSTEM, "ascendant": {"longitude": round(ascendant, 6), "sign": sign_for(ascendant)[0], "degree": round(sign_for(ascendant)[2], 6)}, "cusps": [round(float(cusp), 6) for cusp in cusps]}
    except Exception as placidus_error:
        try:
            _, ascmc = swe.houses_ex(jd, latitude, longitude, b"W", swe.FLG_SIDEREAL)
            ascendant = float(ascmc[0] % 360)
            first_cusp = math.floor(ascendant / 30) * 30
            cusps = [round(float((first_cusp + index * 30) % 360), 6) for index in range(12)]
            sign, _, degree = sign_for(ascendant)
            return {"method": "Whole Sign (Placidus fallback)", "ascendant": {"longitude": round(ascendant, 6), "sign": sign, "degree": round(degree, 6)}, "cusps": cusps, "fallback_reason": str(placidus_error)}
        except Exception as fallback_error:
            raise RuntimeError("Both Placidus and Whole Sign house calculations failed.") from fallback_error

def vimshottari_dasha(birth_moment: datetime, moon_longitude: float, at: datetime) -> dict[str, Any]:
    span = 360 / 27
    nak_index = min(26, int((moon_longitude % 360) // span))
    lord = NAKSHATRA_LORDS[nak_index]
    elapsed_in_nak = (moon_longitude % span) / span
    balance_days = DASHA_YEARS[lord] * 365.2425 * (1 - elapsed_in_nak)
    cursor = birth_moment
    order_index = DASHA_LORDS.index(lord)
    if at < cursor:
        return {"system": "Vimshottari", "mahadasha": lord, "antardasha": lord, "status": "before_birth_reference"}
    cursor_end = cursor + timedelta(days=balance_days)
    while at > cursor_end:
        order_index = (order_index + 1) % 9
        lord = DASHA_LORDS[order_index]
        cursor = cursor_end
        cursor_end = cursor + timedelta(days=DASHA_YEARS[lord] * 365.2425)
    md_lord = lord
    md_years = DASHA_YEARS[md_lord]
    md_elapsed = max(0, (at - cursor).total_seconds())
    ad_cursor = cursor
    antardasha = md_lord
    for offset in range(9):
        ad_lord = DASHA_LORDS[(DASHA_LORDS.index(md_lord) + offset) % 9]
        ad_days = md_years * DASHA_YEARS[ad_lord] / 120 * 365.2425
        if at <= ad_cursor + timedelta(days=ad_days):
            antardasha = ad_lord
            break
        ad_cursor += timedelta(days=ad_days)
    return {"system": "Vimshottari", "mahadasha": md_lord, "antardasha": antardasha, "balance_at_birth_days": round(balance_days, 3), "elapsed_in_mahadasha_days": round(md_elapsed / 86400, 3)}

def calculate_chart(moment: datetime, latitude: float, longitude: float, birth_moment: datetime | None = None, calculation_moment: datetime | None = None) -> dict[str, Any]:
    jd = julian_day(moment)
    positions = planetary_positions(jd)
    moon_nakshatra, moon_pada, _ = nakshatra_for(positions["Moon"]["longitude"])
    chart = {"julian_day": round(jd, 8), "planetary_positions": positions, "moon": {"rashi": positions["Moon"]["sign"], "nakshatra": moon_nakshatra, "nakshatra_pada": moon_pada}, "houses": houses_for(jd, latitude, longitude)}
    if birth_moment and calculation_moment:
        chart["dasha"] = vimshottari_dasha(birth_moment, positions["Moon"]["longitude"], calculation_moment)
    return chart

def closeness(first: int, second: int, modulus: int) -> float:
    distance = abs(first - second) % modulus
    distance = min(distance, modulus - distance)
    return round(1 - (distance / (modulus / 2)), 4)

def relationship_score(first: str, second: str) -> float:
    if first == second:
        return 1.0
    friends = {"Sun": {"Moon", "Mars", "Jupiter"}, "Moon": {"Sun", "Mercury"}, "Mars": {"Sun", "Moon", "Jupiter"}, "Mercury": {"Sun", "Venus"}, "Jupiter": {"Sun", "Moon", "Mars"}, "Venus": {"Mercury", "Saturn"}, "Saturn": {"Mercury", "Venus"}}
    if second in friends.get(first, set()) or first in friends.get(second, set()):
        return 0.6
    return -0.35

def stock_profile(symbol: str, calculation_date: date, numerology_system: NumerologySystem) -> dict[str, Any]:
    profile = STOCK_PROFILES.get(symbol.upper())
    if not profile:
        raise HTTPException(status_code=404, detail=f"No deterministic stock astro profile is configured for {symbol.upper()}.")
    reference_date = date.fromisoformat(profile["reference_date"])
    reference_moment = datetime(reference_date.year, reference_date.month, reference_date.day, 12, 0, tzinfo=ZoneInfo(profile["timezone"]))
    chart = calculate_chart(reference_moment, profile["latitude"], profile["longitude"])
    day_start = datetime(reference_date.year, reference_date.month, reference_date.day, 0, 0, tzinfo=ZoneInfo(profile["timezone"]))
    day_end = datetime(reference_date.year, reference_date.month, reference_date.day, 23, 59, 59, tzinfo=ZoneInfo(profile["timezone"]))
    start_sun = planetary_positions(julian_day(day_start))["Sun"]["sign"]
    end_sun = planetary_positions(julian_day(day_end))["Sun"]["sign"]
    company_number = numerology_for_name(profile["company"], numerology_system)
    ticker_number = numerology_for_name(symbol, numerology_system)
    chart["planetary_positions"].pop("Moon", None)
    chart.pop("moon", None)
    chart["houses"] = {"method": "unavailable for date-only stock reference", "ascendant": None, "cusps": []}
    return {**profile, "ticker": symbol.upper(), "reference_date": reference_date.isoformat(), "reference_time": None, "chart_reference_time": "12:00 local date-only snapshot; not a verified listing time", "solar_sign_available": start_sun == end_sun, "chart": chart, "numerology": {"company": company_number, "ticker": ticker_number}, "source": "configured_research_reference", "calculation_date": calculation_date.isoformat(), "ruleset_version": RULESET_VERSION}

def personal_alignment(user: dict[str, Any], stock: dict[str, Any], current_chart: dict[str, Any]) -> dict[str, Any]:
    user_moon = user["planetary_positions"]["Moon"]
    stock_sun = stock["chart"]["planetary_positions"]["Sun"]
    user_lord = SIGN_LORDS[user_moon["sign"]]
    stock_lord = SIGN_LORDS[stock_sun["sign"]]
    solar_sign_available = stock["solar_sign_available"]
    natal = closeness(user_moon["sign_index"], stock_sun["sign_index"], 12) if solar_sign_available else 0.0
    planetary = relationship_score(user_lord, stock_lord) if solar_sign_available else 0.0
    transit_jupiter = current_chart["planetary_positions"]["Jupiter"]["sign_index"]
    transit_saturn = current_chart["planetary_positions"]["Saturn"]["sign_index"]
    transit = round((closeness(transit_jupiter, user_moon["sign_index"], 12) + closeness(transit_saturn, user_moon["sign_index"], 12)) / 2, 4)
    dasha_lord = user.get("dasha", {}).get("mahadasha", user_lord)
    dasha = relationship_score(dasha_lord, stock_lord) if solar_sign_available else 0.0
    nakshatra = 0.0
    user_life = user["numerology"]["life_path"]
    stock_num = stock["numerology"]["ticker"]["expression"]
    numerology = 1.0 if user_life == stock_num else closeness(user_life, stock_num, 9)
    components = {"natal_compatibility": natal, "planetary_relationship": planetary, "transit_support": transit, "dasha_support": dasha, "nakshatra_alignment": nakshatra, "numerology_alignment": numerology}
    component_availability = {
        "natal_compatibility": solar_sign_available,
        "planetary_relationship": solar_sign_available,
        "transit_support": True,
        "dasha_support": solar_sign_available,
        "nakshatra_alignment": False,
        "numerology_alignment": True,
    }
    base_weights = {"natal_compatibility": 0.22, "planetary_relationship": 0.16, "transit_support": 0.18, "dasha_support": 0.16, "nakshatra_alignment": 0.14, "numerology_alignment": 0.14}
    available_weight = sum(base_weights[key] for key, available in component_availability.items() if available)
    weights = {key: round(base_weights[key] / available_weight, 4) if component_availability[key] else 0.0 for key in components}
    score = round(sum(components[key] * weights[key] for key in components), 4)
    confidence = round(min(0.95, (0.55 * stock["confidence"] + 0.45 * user["provenance"]["confidence"]) * available_weight), 4)
    supporting = [key.replace("_", " ") for key, value in components.items() if component_availability[key] and value >= 0.35]
    conflicting = [key.replace("_", " ") for key, value in components.items() if component_availability[key] and value < -0.15]
    favourability = "HIGH" if score >= 0.35 else "MODERATE" if score >= -0.05 else "LOW"
    limitations = ["Stock reference data has no verified birth time; nakshatra alignment is excluded from the score."]
    if not solar_sign_available:
        limitations.append("Stock reference date crosses a solar sign boundary; Sun-dependent alignment components are excluded.")
    return {"direction": "favourable" if score >= 0 else "unfavourable", "score": score, "confidence": confidence, "favourability": favourability, "components": components, "component_availability": component_availability, "weights": weights, "supporting_factors": supporting, "conflicting_factors": conflicting, "limitations": limitations, "method": "weighted sum of normalized deterministic research components; unavailable components are excluded and remaining weights normalized", "ruleset_version": RULESET_VERSION, "numerology_version": NUMEROLOGY_VERSIONS[user["numerology"]["system"]]}

@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "engine": "deterministic-vedic", "ruleset_version": RULESET_VERSION}

@app.post("/v1/technical")
def technical(request: TechnicalRequest) -> dict[str, Any]:
    signal = technical_signal(request)
    cleaned, _ = sanitize_candles(request.candles)
    data_timestamp = datetime.fromtimestamp(cleaned[-1].time, tz=timezone.utc).isoformat() if cleaned else None
    first_timestamp = datetime.fromtimestamp(cleaned[0].time, tz=timezone.utc).date().isoformat() if cleaned else None
    last_timestamp = datetime.fromtimestamp(cleaned[-1].time, tz=timezone.utc).date().isoformat() if cleaned else None
    return {"symbol": request.symbol.upper(), "signal": signal, "provenance": {"source": "Yahoo Finance chart OHLCV", "calculation_version": TECHNICAL_VERSION, "data_timestamp": data_timestamp, "input_window": f"{first_timestamp} to {last_timestamp}", "confidence": signal["confidence"]}}

@app.post("/v1/ml")
def ml(request: TechnicalRequest) -> dict[str, Any]:
    signal = ml_signal(request)
    cleaned, _ = sanitize_candles(request.candles)
    first_timestamp = datetime.fromtimestamp(cleaned[0].time, tz=timezone.utc).date().isoformat() if cleaned else None
    last_timestamp = datetime.fromtimestamp(cleaned[-1].time, tz=timezone.utc).date().isoformat() if cleaned else None
    return {"symbol": request.symbol.upper(), "signal": signal, "provenance": {"source": "Yahoo Finance chart OHLCV", "calculation_version": ML_VERSION, "data_timestamp": signal["data_timestamp"], "input_window": f"{first_timestamp} to {last_timestamp}"}}

@app.post("/v1/news-sentiment")
def news_sentiment_endpoint(request: NewsRequest) -> dict[str, Any]:
    signal = news_sentiment(request)
    return {"symbol": request.symbol.upper(), "signal": signal, "items": [{"title": item.title, "publisher": item.publisher, "url": item.url, "publishedAt": item.published_at, "sourceUrl": item.source_url} for item in request.items[:12]], "provenance": {"source": "Google News RSS search results", "query": request.query, "fetchedAt": datetime.now(timezone.utc).isoformat(), "calculationVersion": NEWS_VERSION}}

@app.post("/v1/fusion")
def fusion(request: FusionRequest) -> dict[str, Any]:
    return fusion_signal(request)

@app.post("/v1/kundli")
def kundli(request: BirthInput) -> dict[str, Any]:
    """Deterministic Kundli + numerology from birth inputs only. No stock alignment."""
    latitude, longitude, timezone_name, location_source = resolve_birth_location(request)
    birth_moment = local_datetime(request.birth_date, request.birth_time, timezone_name)
    calculation_moment = datetime.now(timezone.utc).astimezone(ZoneInfo(timezone_name))
    if birth_moment > calculation_moment:
        raise HTTPException(status_code=422, detail="Birth date and time cannot be in the future.")
    user_chart = calculate_chart(birth_moment, latitude, longitude, birth_moment=birth_moment, calculation_moment=calculation_moment)
    transit_positions = planetary_positions(julian_day(calculation_moment))
    numerology = numerology_for_date(request.birth_date, request.numerology_system)
    if request.name:
        numerology.update(numerology_for_name(request.name, request.numerology_system))
    lagna = user_chart["houses"].get("ascendant")
    dasha = user_chart.get("dasha") or {}
    return {
        "rashi": user_chart["moon"]["rashi"],
        "nakshatra": user_chart["moon"]["nakshatra"],
        "nakshatra_pada": user_chart["moon"]["nakshatra_pada"],
        "lagna": lagna,
        "planetary_positions": user_chart["planetary_positions"],
        "houses": user_chart["houses"],
        "transits": {
            "as_of": calculation_moment.astimezone(timezone.utc).isoformat(),
            "planetary_positions": transit_positions,
            "source": "Swiss Ephemeris",
        },
        "dasha": dasha,
        "numerology": numerology,
        "life_path": numerology.get("life_path"),
        "provenance": {
            "source": "Swiss Ephemeris",
            "calculation_version": "research-engine-0.1.0",
            "ruleset_version": RULESET_VERSION,
            "numerology_version": NUMEROLOGY_VERSIONS[request.numerology_system],
            "ephemeris_version": EPHEMERIS_VERSION,
            "sidereal_mode": SIDEREAL_MODE,
            "house_system": user_chart["houses"]["method"],
            "calculation_timestamp": calculation_moment.astimezone(timezone.utc).isoformat(),
            "timezone": timezone_name,
            "location": {"place": request.place, "latitude": latitude, "longitude": longitude},
            "location_source": location_source,
            "input_precision": {"birth_time": "minute" if len(request.birth_time.split(":")) == 2 else "second"},
            "confidence": 0.94 if location_source == "known_place_directory" else 0.82,
        },
        "label": "CALCULATED BY ASTRO ENGINE",
    }


@app.post("/v1/alignment")
def alignment(request: AlignmentRequest) -> dict[str, Any]:
    symbol = request.symbol.upper()
    latitude, longitude, timezone_name, location_source = resolve_birth_location(request.birth)
    birth_moment = local_datetime(request.birth.birth_date, request.birth.birth_time, timezone_name)
    local_now = datetime.now(timezone.utc).astimezone(ZoneInfo(timezone_name))
    if request.calculation_date and request.calculation_date > local_now.date():
        raise HTTPException(status_code=422, detail="Calculation date cannot be in the future.")
    calculation_moment = local_now if request.calculation_date is None else datetime(request.calculation_date.year, request.calculation_date.month, request.calculation_date.day, 12, 0, tzinfo=ZoneInfo(timezone_name))
    calculation_date = calculation_moment.date()
    if birth_moment > calculation_moment:
        raise HTTPException(status_code=422, detail="Birth date cannot be after calculation date.")
    user_chart = calculate_chart(birth_moment, latitude, longitude, birth_moment=birth_moment, calculation_moment=calculation_moment)
    current_chart = calculate_chart(calculation_moment, latitude, longitude)
    numerology_system = request.numerology_system or request.birth.numerology_system
    numerology = numerology_for_date(request.birth.birth_date, numerology_system)
    if request.birth.name:
        numerology.update(numerology_for_name(request.birth.name, numerology_system))
    user = {**user_chart, "numerology": numerology, "dasha": user_chart.get("dasha", {}), "provenance": {"confidence": 0.94 if location_source == "known_place_directory" else 0.82, "location_source": location_source}}
    stock = stock_profile(symbol, calculation_date, numerology_system)
    result = personal_alignment(user, stock, current_chart)
    return {"symbol": symbol, "personal_alignment": result, "user_profile": {"rashi": user_chart["moon"]["rashi"], "nakshatra": user_chart["moon"]["nakshatra"], "nakshatra_pada": user_chart["moon"]["nakshatra_pada"], "lagna": user_chart["houses"]["ascendant"], "dasha": user_chart.get("dasha"), "numerology": numerology}, "stock_profile": {"ticker": stock["ticker"], "company": stock["company"], "sector": stock["sector"], "reference_date": stock["reference_date"], "reference_type": stock["reference_type"], "reference_precision": stock["reference_precision"], "reference_time": stock["reference_time"], "chart_reference_time": stock["chart_reference_time"], "confidence": stock["confidence"], "numerology": stock["numerology"], "source": stock["source"]}, "provenance": {"signal_id": f"astro-{symbol.lower()}-{calculation_date.isoformat()}", "source": "Swiss Ephemeris + configured stock reference dataset", "calculation_version": "research-engine-0.1.0", "ruleset_version": RULESET_VERSION, "numerology_version": NUMEROLOGY_VERSIONS[numerology_system], "ephemeris_version": EPHEMERIS_VERSION, "calculation_timestamp": datetime.now(timezone.utc).isoformat(), "data_timestamp": calculation_date.isoformat(), "timezone": timezone_name, "location": {"place": request.birth.place, "latitude": latitude, "longitude": longitude}, "input_precision": {"birth_time": "minute" if len(request.birth.birth_time.split(":")) == 2 else "second", "stock_reference": stock["reference_precision"]}, "confidence": result["confidence"]}}
