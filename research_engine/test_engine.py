from datetime import date, datetime, timedelta, timezone
import unittest
from unittest.mock import patch

from fastapi import HTTPException
from pydantic import ValidationError

from app import AlignmentRequest, BirthInput, FusionRequest, NewsItemInput, NewsRequest, TechnicalCandle, TechnicalRequest, alignment, fusion, houses_for, kundli, local_datetime, ml, ml_features, news_sentiment, news_sentiment_endpoint, normalize_place_key, numerology_for_name, resolve_birth_location, rsi, technical


def recent_publication(days_ago=0):
    return (datetime.now(timezone.utc) - timedelta(days=days_ago)).strftime("%a, %d %b %Y %H:%M:%S GMT")


class DeterministicEngineTests(unittest.TestCase):
    def setUp(self):
        self.request = AlignmentRequest(
            symbol="TCS",
            birth=BirthInput(birth_date=date(1999, 5, 12), birth_time="07:42", place="Chandigarh"),
            calculation_date=date(2026, 10, 7),
        )

    def test_same_inputs_reproduce_same_alignment(self):
        first = alignment(self.request)
        second = alignment(self.request)
        self.assertEqual(first["user_profile"], second["user_profile"])
        self.assertEqual(first["personal_alignment"], second["personal_alignment"])
        self.assertEqual(first["stock_profile"], second["stock_profile"])
        self.assertEqual(first["provenance"]["ruleset_version"], "vedic_v1.1")
        self.assertEqual(first["provenance"]["numerology_version"], "pythagorean_v1.0")

    def test_reference_case_has_structured_kundli_facts(self):
        result = alignment(self.request)
        self.assertEqual(result["user_profile"]["rashi"], "Pisces")
        self.assertEqual(result["user_profile"]["nakshatra"], "Uttara Bhadrapada")
        self.assertEqual(result["user_profile"]["lagna"]["sign"], "Gemini")
        self.assertEqual(result["user_profile"]["dasha"]["system"], "Vimshottari")
        self.assertIn("components", result["personal_alignment"])
        self.assertEqual(set(result["personal_alignment"]["components"]), {"natal_compatibility", "planetary_relationship", "transit_support", "dasha_support", "nakshatra_alignment", "numerology_alignment"})

    def test_unknown_place_does_not_get_fabricated_coordinates(self):
        request = self.request.model_copy(update={"birth": self.request.birth.model_copy(update={"place": "Unknown Planet"})})
        with self.assertRaises(HTTPException):
            alignment(request)

    def test_kundli_returns_house_cusps_nine_planets_and_current_transits(self):
        result = kundli(BirthInput(birth_date=date(1999, 5, 12), birth_time="07:42", place="Chandigarh"))
        self.assertEqual(len(result["houses"]["cusps"]), 12)
        self.assertEqual(len(result["planetary_positions"]), 9)
        self.assertEqual(len(result["transits"]["planetary_positions"]), 9)
        self.assertEqual(result["transits"]["source"], "Swiss Ephemeris")
        self.assertEqual(result["transits"]["as_of"], result["provenance"]["calculation_timestamp"])
        self.assertTrue(all("longitude" in position for position in result["planetary_positions"].values()))

    def test_technical_signal_is_reproducible_and_structured(self):
        candles = [TechnicalCandle(time=1728000000 + index * 86400, open=100 + index * 0.2, high=101 + index * 0.2, low=99 + index * 0.2, close=100 + index * 0.2, volume=1000 + index * 4) for index in range(90)]
        request = TechnicalRequest(symbol="TCS", candles=candles)
        first = technical(request)
        second = technical(request)
        self.assertEqual(first["signal"]["indicators"], second["signal"]["indicators"])
        self.assertIn(first["signal"]["direction"], {"positive", "neutral", "negative", "insufficient_evidence"})
        self.assertIsNotNone(first["signal"]["indicators"]["rsi_14"])
        self.assertIsNotNone(first["signal"]["indicators"]["ema_26"])

    def test_technical_signal_refuses_short_history_as_certain(self):
        candles = [TechnicalCandle(time=1728000000 + index * 86400, open=100, high=101, low=99, close=100, volume=1000) for index in range(12)]
        result = technical(TechnicalRequest(symbol="TCS", candles=candles))
        self.assertEqual(result["signal"]["direction"], "insufficient_evidence")
        self.assertEqual(result["signal"]["confidence"], 0)

    def test_technical_twenty_session_momentum_needs_twenty_one_closes(self):
        candles = [TechnicalCandle(time=1728000000 + index * 86400, open=100 + index * 0.2, high=101 + index * 0.2, low=99 + index * 0.2, close=100 + index * 0.2, volume=1000) for index in range(21)]
        result = technical(TechnicalRequest(symbol="TCS", candles=candles))
        self.assertAlmostEqual(result["signal"]["indicators"]["momentum_20d"], 0.04)

    def test_ml_baseline_reports_walk_forward_validation(self):
        candles = [TechnicalCandle(time=1728000000 + index * 86400, open=100 + index * 0.08 + (index % 5) * 0.4, high=101 + index * 0.08 + (index % 5) * 0.4, low=99 + index * 0.08, close=100 + index * 0.08 + (index % 5) * 0.4, volume=1000 + index * 6) for index in range(100)]
        first = ml(TechnicalRequest(symbol="TCS", candles=candles))
        second = ml(TechnicalRequest(symbol="TCS", candles=candles))
        self.assertEqual(first["signal"]["probability_up"], second["signal"]["probability_up"])
        self.assertGreaterEqual(first["signal"]["validation_points"], 15)
        self.assertIsNotNone(first["signal"]["validation_accuracy"])
        self.assertIsNotNone(first["signal"]["benchmark_accuracy"])
        self.assertIsNotNone(first["signal"]["benchmark_brier_score"])
        self.assertIsInstance(first["signal"]["beats_benchmark"], bool)
        self.assertTrue(any("Majority-rate benchmark" in item for item in first["signal"]["evidence"]))
        self.assertIn(first["signal"]["direction"], {"positive", "neutral", "negative"})

    def test_ml_baseline_refuses_short_history(self):
        candles = [TechnicalCandle(time=1728000000 + index * 86400, open=100, high=101, low=99, close=100, volume=1000) for index in range(40)]
        result = ml(TechnicalRequest(symbol="TCS", candles=candles))
        self.assertEqual(result["signal"]["direction"], "insufficient_evidence")
        self.assertEqual(result["signal"]["confidence"], 0)
        self.assertIsNone(result["signal"]["benchmark_accuracy"])
        self.assertIsNone(result["signal"]["beats_benchmark"])

    def test_ml_baseline_handles_empty_history(self):
        result = ml(TechnicalRequest(symbol="TCS", candles=[]))
        self.assertEqual(result["signal"]["direction"], "insufficient_evidence")
        self.assertEqual(result["signal"]["features"], {})
        self.assertIsNone(result["signal"]["data_timestamp"])
        self.assertIsNone(result["signal"]["benchmark_brier_score"])

    def test_ml_sanitizes_and_orders_the_same_candles_as_technical(self):
        candles = [TechnicalCandle(time=1728000000 + index * 86400, open=100 + index * 0.08 + (index % 5) * 0.4, high=102 + index * 0.08 + (index % 5) * 0.4, low=99 + index * 0.08, close=100 + index * 0.08 + (index % 5) * 0.4, volume=1000 + index * 6) for index in range(100)]
        messy = list(candles)
        messy[5], messy[6] = messy[6], messy[5]
        messy.append(candles[10])
        clean_result = ml(TechnicalRequest(symbol="TCS", candles=candles))["signal"]
        messy_result = ml(TechnicalRequest(symbol="TCS", candles=messy))["signal"]
        self.assertEqual(clean_result["probability_up"], messy_result["probability_up"])
        self.assertEqual(clean_result["features"], messy_result["features"])
        self.assertTrue(any("duplicate" in item for item in messy_result["limitations"]))
        self.assertTrue(any("reordered" in item for item in messy_result["limitations"]))

    def test_ml_features_accept_a_valid_zero_rsi(self):
        candles = [TechnicalCandle(time=1728000000 + index * 86400, open=100 - index, high=101 - index, low=99 - index, close=100 - index, volume=1000) for index in range(31)]
        features = ml_features(candles, 30)
        self.assertIsNotNone(features)
        self.assertEqual(features["rsi_14_scaled"], -1)

    def test_ml_features_preserve_zero_volume_ratio(self):
        candles = [TechnicalCandle(time=1728000000 + index * 86400, open=100 + index, high=101 + index, low=99 + index, close=100 + index, volume=0 if index == 30 else 1000) for index in range(31)]
        self.assertEqual(ml_features(candles, 30)["volume_ratio_delta"], -1)

    def test_ml_volume_ratio_uses_only_prior_sessions_as_baseline(self):
        candles = [TechnicalCandle(time=1728000000 + index * 86400, open=100 + index, high=101 + index, low=99 + index, close=100 + index, volume=2000 if index == 30 else 1000) for index in range(31)]
        self.assertEqual(ml_features(candles, 30)["volume_ratio_delta"], 1)

    def test_technical_volume_ratio_uses_only_prior_sessions_as_baseline(self):
        candles = [TechnicalCandle(time=1728000000 + index * 86400, open=100 + index, high=101 + index, low=99 + index, close=100 + index, volume=2000 if index == 29 else 1000) for index in range(30)]
        result = technical(TechnicalRequest(symbol="TCS", candles=candles))
        self.assertEqual(result["signal"]["indicators"]["volume_ratio_20d"], 2)

    def test_flat_rsi_is_neutral(self):
        self.assertEqual(rsi([100.0] * 20), 50)

    def test_news_sentiment_is_source_attributed_and_versioned(self):
        request = NewsRequest(symbol="TCS", query="TCS India stock", items=[NewsItemInput(title="TCS reports strong profit growth and upgrade", publisher="Example Finance", url="https://example.com/a", published_at=recent_publication(), source_url="https://example.com"), NewsItemInput(title="TCS faces concern over weak demand", publisher="Example Wire", url="https://example.com/b", published_at=recent_publication(), source_url="https://example.com")])
        first = news_sentiment_endpoint(request)
        second = news_sentiment_endpoint(request)
        self.assertEqual(first["signal"], second["signal"])
        self.assertEqual(first["signal"]["itemCount"], 2)
        self.assertEqual(first["signal"]["calculationVersion"], "news_lexicon_v1.0")
        self.assertEqual(first["items"][0]["sourceUrl"], "https://example.com")

    def test_news_sentiment_refuses_empty_feed(self):
        result = news_sentiment_endpoint(NewsRequest(symbol="TCS", query="TCS India stock", items=[]))
        self.assertEqual(result["signal"]["label"], "no_signal")
        self.assertEqual(result["signal"]["confidence"], 0)

    def test_news_sentiment_rejects_future_headlines(self):
        now = datetime.now(timezone.utc)
        future = (now + timedelta(hours=1)).strftime("%a, %d %b %Y %H:%M:%S GMT")
        request = NewsRequest(symbol="TCS", query="TCS", items=[NewsItemInput(title="TCS reports strong profit growth", publisher="Example", url="https://example.com", published_at=future)])
        self.assertEqual(news_sentiment(request, now)["label"], "no_signal")

    def test_fusion_exposes_contributions_and_excludes_vedic_overlay(self):
        base = FusionRequest(symbol="TCS", market_change_percent=1.2, technical_score=0.4, technical_confidence=0.7, ml_probability_up=0.62, ml_confidence=0.55, news_score=-0.2, news_confidence=0.5, astro_score=0.9, astro_direction="favourable", astro_confidence=0.8)
        alternate = base.model_copy(update={"astro_score": -0.9, "astro_direction": "unfavourable"})
        first = fusion(base)
        second = fusion(alternate)
        self.assertEqual(first["quantitative"], second["quantitative"])
        self.assertEqual(len(first["quantitative"]["contributions"]), 4)
        self.assertEqual(first["personalizedOverlay"]["basis"], "belief_based")
        self.assertTrue(any("Vedic overlay is shown separately" in item for item in first["quantitative"]["limitations"]))

    def test_fusion_excludes_zero_confidence_components(self):
        result = fusion(FusionRequest(symbol="TCS", technical_score=0, technical_confidence=0))
        self.assertEqual(result["quantitative"]["availableCount"], 0)
        self.assertIsNone(result["quantitative"]["score"])
        technical_lens = next(lens for lens in result["lenses"] if lens["key"] == "technical")
        self.assertFalse(technical_lens["available"])
        self.assertEqual(technical_lens["direction"], "unavailable")

    def test_fusion_rejects_scores_outside_normalized_ranges(self):
        with self.assertRaises(ValidationError):
            FusionRequest(symbol="TCS", ml_probability_up=1.1)


    def test_chandigarh_place_normalization(self):
        for place in ("Chandigarh", "Chandigarh, India", "chandigarh", "  Chandigarh, India  "):
            birth = BirthInput(birth_date=date(1999, 5, 12), birth_time="07:42", place=place)
            lat, lon, tz, source = resolve_birth_location(birth)
            self.assertAlmostEqual(lat, 30.7333, places=3)
            self.assertAlmostEqual(lon, 76.7794, places=3)
            self.assertEqual(tz, "Asia/Kolkata")
            self.assertEqual(source, "known_place_directory")
        self.assertEqual(normalize_place_key("Chandigarh, India"), "chandigarh")

    def test_kundli_endpoint_deterministic(self):
        birth = BirthInput(birth_date=date(1999, 5, 12), birth_time="07:42", place="Chandigarh, India")
        first = kundli(birth)
        second = kundli(birth)
        self.assertEqual(first["rashi"], second["rashi"])
        self.assertEqual(first["nakshatra"], second["nakshatra"])
        self.assertEqual(first["nakshatra_pada"], second["nakshatra_pada"])
        self.assertEqual(first["life_path"], second["life_path"])
        self.assertEqual(first["rashi"], "Pisces")
        self.assertEqual(first["nakshatra"], "Uttara Bhadrapada")
        self.assertEqual(first["label"], "CALCULATED BY ASTRO ENGINE")
        self.assertIn("provenance", first)
        self.assertIn("dasha", first)
        self.assertIn("planetary_positions", first)

    def test_kundli_honors_chaldean_numerology_selection(self):
        birth = BirthInput(birth_date=date(1999, 5, 12), birth_time="07:42", place="Chandigarh", name="F", numerology_system="Chaldean")
        result = kundli(birth)
        self.assertEqual(result["numerology"]["system"], "Chaldean")
        self.assertEqual(result["numerology"]["expression"], 8)
        self.assertEqual(result["numerology"]["ruleset_version"], "chaldean_v1.0")
        self.assertEqual(result["provenance"]["numerology_version"], "chaldean_v1.0")

    def test_pythagorean_and_chaldean_letter_values_are_distinct(self):
        self.assertEqual(numerology_for_name("F", "Pythagorean")["expression"], 6)
        self.assertEqual(numerology_for_name("F", "Chaldean")["expression"], 8)

    def test_future_birth_datetime_is_rejected(self):
        birth = BirthInput(birth_date=date.today() + timedelta(days=1), birth_time="07:42", place="Chandigarh")
        with self.assertRaises(HTTPException) as ctx:
            kundli(birth)
        self.assertEqual(ctx.exception.status_code, 422)

    def test_future_alignment_calculation_date_is_rejected(self):
        future_request = self.request.model_copy(update={"calculation_date": date.today() + timedelta(days=1)})
        with self.assertRaises(HTTPException) as ctx:
            alignment(future_request)
        self.assertEqual(ctx.exception.status_code, 422)

    def test_nonexistent_daylight_saving_birth_time_is_rejected(self):
        with self.assertRaises(HTTPException) as ctx:
            local_datetime(date(2026, 3, 8), "02:30", "America/New_York")
        self.assertEqual(ctx.exception.status_code, 422)

    def test_ambiguous_daylight_saving_birth_time_is_rejected(self):
        with self.assertRaises(HTTPException) as ctx:
            local_datetime(date(2026, 11, 1), "01:30", "America/New_York")
        self.assertEqual(ctx.exception.status_code, 422)

    def test_whole_sign_houses_are_a_real_fallback(self):
        with patch("app.swe.houses_ex", side_effect=[RuntimeError("Placidus unavailable"), ([], [35.0])]) as houses:
            result = houses_for(2451545.0, 75.0, 0.0)
        self.assertEqual(result["method"], "Whole Sign (Placidus fallback)")
        self.assertEqual(result["ascendant"]["sign"], "Taurus")
        self.assertEqual(result["cusps"][:2], [30.0, 60.0])
        self.assertEqual(houses.call_count, 2)

    def test_house_calculation_failure_is_not_silently_reported_as_a_fallback(self):
        with patch("app.swe.houses_ex", side_effect=RuntimeError("house calculation failed")):
            with self.assertRaisesRegex(RuntimeError, "Both Placidus and Whole Sign"):
                houses_for(2451545.0, 75.0, 0.0)

    def test_invalid_birthplace_raises_truthful_error(self):
        birth = BirthInput(birth_date=date(1999, 5, 12), birth_time="07:42", place="Atlantis Ocean Floor")
        with self.assertRaises(HTTPException) as ctx:
            kundli(birth)
        self.assertEqual(ctx.exception.status_code, 422)
        self.assertIn("resolve", str(ctx.exception.detail).lower())

    def test_personal_alignment_shape_from_engine(self):
        result = alignment(self.request)
        pa = result["personal_alignment"]
        for key in ("direction", "score", "confidence", "favourability", "components", "weights", "supporting_factors", "conflicting_factors", "ruleset_version", "numerology_version"):
            self.assertIn(key, pa)
        self.assertIn(pa["direction"], ("favourable", "unfavourable"))
        self.assertIn(pa["favourability"], ("LOW", "MODERATE", "HIGH"))
        self.assertEqual(result["provenance"]["ruleset_version"], "vedic_v1.1")
        self.assertIn("calculation_timestamp", result["provenance"])
        self.assertFalse(pa["component_availability"]["nakshatra_alignment"])
        self.assertEqual(pa["weights"]["nakshatra_alignment"], 0)
        self.assertAlmostEqual(sum(pa["weights"].values()), 1, places=3)
        self.assertTrue(any("verified birth time" in item for item in pa["limitations"]))

    def test_alignment_applies_selected_numerology_system_to_stock_name_score(self):
        base_birth = self.request.birth.model_copy(update={"name": "F"})
        pythagorean = alignment(self.request.model_copy(update={"birth": base_birth.model_copy(update={"numerology_system": "Pythagorean"})}))
        chaldean = alignment(self.request.model_copy(update={"birth": base_birth.model_copy(update={"numerology_system": "Chaldean"})}))
        self.assertEqual(pythagorean["provenance"]["numerology_version"], "pythagorean_v1.0")
        self.assertEqual(chaldean["provenance"]["numerology_version"], "chaldean_v1.0")
        self.assertEqual(pythagorean["stock_profile"]["numerology"]["ticker"]["expression"], 6)
        self.assertEqual(chaldean["stock_profile"]["numerology"]["ticker"]["expression"], 1)
        self.assertNotEqual(pythagorean["personal_alignment"]["score"], chaldean["personal_alignment"]["score"])

    def test_fusion_shows_lens_disagreement_and_n_of_4(self):
        request = FusionRequest(
            symbol="TCS",
            market_change_percent=1.2,
            technical_score=0.4,
            technical_confidence=0.7,
            ml_probability_up=0.62,
            ml_confidence=0.55,
            news_score=-0.5,
            news_confidence=0.5,
            astro_score=0.9,
            astro_direction="favourable",
            astro_confidence=0.8,
        )
        result = fusion(request)
        self.assertIn("lenses", result)
        self.assertIn("consensus", result)
        self.assertEqual(len(result["lenses"]), 5)  # market, technical, ml, news, personal_astro
        self.assertIn("/", result["consensus"]["summary"])
        self.assertIn("lenses favourable", result["consensus"]["summary"])
        self.assertGreaterEqual(result["consensus"]["available"], 1)

    def test_empty_ohlcv_produces_insufficient_evidence(self):
        result = technical(TechnicalRequest(symbol="TCS", candles=[]))
        self.assertEqual(result["signal"]["direction"], "insufficient_evidence")
        self.assertEqual(result["signal"]["confidence"], 0)

    def test_invalid_ohlc_bounds_and_negative_volume_are_dropped(self):
        invalid = [
            TechnicalCandle(time=1728000000, open=100, high=99, low=98, close=100, volume=100),
            TechnicalCandle(time=1728086400, open=100, high=102, low=99, close=101, volume=-1),
        ]
        result = technical(TechnicalRequest(symbol="TCS", candles=invalid))
        self.assertEqual(result["signal"]["direction"], "insufficient_evidence")
        self.assertEqual(result["signal"]["data_points"], 0)
        self.assertTrue(any("Dropped invalid OHLC bounds" in item for item in result["signal"]["limitations"]))

    def test_duplicate_and_unordered_candles_are_sanitized(self):
        base = [TechnicalCandle(time=1728000000 + index * 86400, open=100 + index * 0.2, high=101 + index * 0.2, low=99 + index * 0.2, close=100 + index * 0.2, volume=1000) for index in range(90)]
        # add duplicate and reverse a pair
        messy = list(base) + [base[10]]
        messy[5], messy[6] = messy[6], messy[5]
        result = technical(TechnicalRequest(symbol="TCS", candles=messy))
        self.assertNotEqual(result["signal"]["direction"], "insufficient_evidence")
        self.assertTrue(any("duplicate" in lim.lower() or "reorder" in lim.lower() or "invalid" in lim.lower() for lim in result["signal"].get("limitations", [])) or result["signal"]["data_points"] <= 90)

    def test_stale_and_duplicate_news_dropped(self):
        items = [
            NewsItemInput(title="TCS reports strong profit growth", publisher="A", url="https://example.com/a", published_at=recent_publication(), source_url="https://example.com"),
            NewsItemInput(title="TCS reports strong profit growth", publisher="A", url="https://example.com/a", published_at=recent_publication(), source_url="https://example.com"),  # duplicate
            NewsItemInput(title="Old TCS news profit", publisher="B", url="https://example.com/b", published_at="Mon, 01 Jan 2020 08:00:00 GMT", source_url="https://example.com"),  # stale
            NewsItemInput(title="Unparseable time article gain", publisher="C", url="https://example.com/c", published_at="not-a-date", source_url="https://example.com"),
        ]
        result = news_sentiment_endpoint(NewsRequest(symbol="TCS", query="TCS", items=items))
        self.assertEqual(result["signal"]["itemCount"], 1)
        self.assertGreater(result["signal"]["confidence"], 0)

    def test_llm_confidence_not_source_of_truth_architecture(self):
        """Architectural guard: fusion and alignment expose engine confidence; agent must not invent it."""
        result = alignment(self.request)
        self.assertIsInstance(result["personal_alignment"]["confidence"], (int, float))
        fused = fusion(FusionRequest(symbol="TCS", market_change_percent=0.5, technical_score=0.2, technical_confidence=0.6, ml_probability_up=0.55, ml_confidence=0.5, news_score=0.1, news_confidence=0.4, astro_score=result["personal_alignment"]["score"], astro_direction=result["personal_alignment"]["direction"], astro_confidence=result["personal_alignment"]["confidence"]))
        self.assertIsInstance(fused["quantitative"]["confidence"], (int, float))
        # Lenses carry per-engine confidence — this is what the agent must summarize, not invent
        for lens in fused["lenses"]:
            self.assertIn("confidence", lens)



if __name__ == "__main__":
    unittest.main()
