RISK_SCORES = {
    "Low": 1,
    "Moderate": 2,
    "High": 3,
    "Severe": 4,
    "No Travel": 5,
    "Unknown": 6,
}

RISK_INDEX = {
    "Low": 0,
    "Moderate": 25,
    "High": 50,
    "Severe": 75,
    "No Travel": 100,
}

# These thresholds follow the project's current rule-based risk policy.
# They are operational screening rules, not official road-closure rules.
WIND_THRESHOLDS = {
    "moderate_mph": 25,
    "high_mph": 35,
    "severe_mph": 45,
    "no_travel_mph": 55,
    "heavy_load_lbs": 40000,
    "loaded_truck_lbs": 30000,
}

RAIN_THRESHOLDS = {
    "moderate_in_hr": 0.10,
    "high_in_hr": 0.25,
    "severe_in_hr": 0.50,
    "no_travel_in_hr": 1.00,
}

SNOW_THRESHOLDS = {
    "moderate_in_hr": 0.50,
    "high_in_hr": 1.00,
    "severe_in_hr": 2.00,
    "no_travel_in_hr": 3.00,
}


# --------------------------------------------------
# HAZARD CLASSIFICATION
# --------------------------------------------------

def classify_wind(wind, load_weight):
    """Classify wind risk while accounting for truck load."""
    if wind is None:
        return "Unknown"

    if wind >= WIND_THRESHOLDS["no_travel_mph"]:
        return "No Travel"

    if wind >= WIND_THRESHOLDS["severe_mph"]:
        if load_weight > WIND_THRESHOLDS["loaded_truck_lbs"]:
            return "No Travel"
        return "Severe"

    if wind >= WIND_THRESHOLDS["high_mph"]:
        if load_weight > WIND_THRESHOLDS["heavy_load_lbs"]:
            return "Severe"
        return "High"

    if wind >= WIND_THRESHOLDS["moderate_mph"]:
        return "Moderate"

    return "Low"


def classify_rain(rain):
    if rain is None:
        return "Unknown"
    if rain > RAIN_THRESHOLDS["no_travel_in_hr"]:
        return "No Travel"
    if rain >= RAIN_THRESHOLDS["severe_in_hr"]:
        return "Severe"
    if rain >= RAIN_THRESHOLDS["high_in_hr"]:
        return "High"
    if rain >= RAIN_THRESHOLDS["moderate_in_hr"]:
        return "Moderate"
    return "Low"


def classify_snow(snow):
    if snow is None:
        return "Unknown"
    if snow > SNOW_THRESHOLDS["no_travel_in_hr"]:
        return "No Travel"
    if snow >= SNOW_THRESHOLDS["severe_in_hr"]:
        return "Severe"
    if snow >= SNOW_THRESHOLDS["high_in_hr"]:
        return "High"
    if snow >= SNOW_THRESHOLDS["moderate_in_hr"]:
        return "Moderate"
    return "Low"


# --------------------------------------------------
# EXPLAINABLE HAZARD DETAILS
# --------------------------------------------------

def get_wind_explanation(wind, load_weight, risk=None):
    if wind is None:
        return {
            "value": None,
            "unit": "mph",
            "threshold": None,
            "reason": "Wind forecast is unavailable.",
            "load_impact": "Load impact cannot be evaluated without wind data.",
        }

    if wind >= 55:
        threshold = "No Travel at 55 mph or above"
        reason = "Wind speed has reached the 55 mph no-travel threshold."
    elif wind >= 45 and load_weight > 30000:
        threshold = "No Travel at 45 mph or above when load exceeds 30,000 lbs"
        reason = (
            "Wind from 45 to below 55 mph combined with a load above "
            "30,000 lbs triggers the project's no-travel rule."
        )
    elif wind >= 45:
        threshold = "Severe at 45 mph or above"
        reason = "Wind speed is at least 45 mph; severe wind risk applies."
    elif wind >= 35 and load_weight > 40000:
        threshold = "Severe at 35 mph or above when load exceeds 40,000 lbs"
        reason = (
            "Wind from 35 to below 45 mph combined with a load above "
            "40,000 lbs triggers severe risk."
        )
    elif wind >= 35:
        threshold = "High at 35 mph or above"
        reason = "Wind speed is between 35 and below 45 mph."
    elif wind >= 25:
        threshold = "Moderate at 25 mph or above"
        reason = "Moderate wind conditions detected."
    else:
        threshold = "Low below 25 mph"
        reason = "Wind conditions are within the low-risk range."

    if load_weight > 40000:
        load_impact = "Heavy load: above 40,000 lbs; higher wind sensitivity applies."
    elif load_weight > 30000:
        load_impact = "Load exceeds 30,000 lbs; the 45 mph no-travel rule applies."
    else:
        load_impact = "Load is 30,000 lbs or less; no load-based wind escalation applies."

    return {
        "value": round(float(wind), 2),
        "unit": "mph",
        "threshold": threshold,
        "reason": reason,
        "load_impact": load_impact,
    }


def get_rain_explanation(rain):
    if rain is None:
        return {
            "value": None,
            "unit": "in/hr",
            "threshold": None,
            "reason": "Rain forecast is unavailable.",
        }

    if rain > 1.00:
        threshold = "No Travel above 1.00 in/hr"
        reason = "Rainfall exceeds 1.00 inch per hour."
    elif rain >= 0.50:
        threshold = "Severe at 0.50 in/hr or above"
        reason = "Heavy rainfall creates severe driving risk."
    elif rain >= 0.25:
        threshold = "High at 0.25 in/hr or above"
        reason = "Moderate-to-heavy rainfall may reduce road safety."
    elif rain >= 0.10:
        threshold = "Moderate at 0.10 in/hr or above"
        reason = "Rainfall may reduce visibility and road traction."
    else:
        threshold = "Low below 0.10 in/hr"
        reason = "Rainfall is within the low-risk range."

    return {
        "value": round(float(rain), 3),
        "unit": "in/hr",
        "threshold": threshold,
        "reason": reason,
    }


def get_snow_explanation(snow):
    if snow is None:
        return {
            "value": None,
            "unit": "in/hr",
            "threshold": None,
            "reason": "Snowfall forecast is unavailable.",
        }

    if snow > 3.00:
        threshold = "No Travel above 3.00 in/hr"
        reason = "Snowfall exceeds 3 inches per hour."
    elif snow >= 2.00:
        threshold = "Severe at 2.00 in/hr or above"
        reason = "Heavy snowfall creates severe driving conditions."
    elif snow >= 1.00:
        threshold = "High at 1.00 in/hr or above"
        reason = "Snowfall creates high driving risk."
    elif snow >= 0.50:
        threshold = "Moderate at 0.50 in/hr or above"
        reason = "Snowfall may affect road traction."
    else:
        threshold = "Low below 0.50 in/hr"
        reason = "Snowfall is within the low-risk range."

    return {
        "value": round(float(snow), 3),
        "unit": "in/hr",
        "threshold": threshold,
        "reason": reason,
    }


# --------------------------------------------------
# CHECKPOINT RISK ENGINE
# --------------------------------------------------

def calculate_checkpoint_risk(checkpoint, load_weight):
    """
    Add backward-compatible 'risk' fields and detailed 'risk_details'.

    Important: a missing individual weather variable is ignored when
    selecting the worst known hazard. It must not automatically turn
    otherwise-known conditions into Unknown.
    """
    weather = checkpoint.get("weather") or {}

    wind = weather.get("wind_speed_mph")
    rain = weather.get("rain_inches_per_hour")
    snow = weather.get("snow_inches_per_hour")

    wind_risk = classify_wind(wind, load_weight)
    rain_risk = classify_rain(rain)
    snow_risk = classify_snow(snow)

    hazard_values = {
        "wind": wind_risk,
        "rain": rain_risk,
        "snow": snow_risk,
    }

    available_hazards = [
        (name, level)
        for name, level in hazard_values.items()
        if level != "Unknown"
    ]

    coverage = round((len(available_hazards) / 3) * 100, 2)

    if not available_hazards:
        overall_risk = "Unknown"
        primary_risk_factor = "Unknown"
        confidence = "No weather data"
        explanation = "Weather data is unavailable for this checkpoint."
    else:
        primary_risk_factor, overall_risk = max(
            available_hazards,
            key=lambda item: RISK_SCORES[item[1]],
        )

        if coverage == 100:
            confidence = "High"
        elif coverage >= 66:
            confidence = "Medium"
        else:
            confidence = "Low"

        explanation_parts = []
        for hazard_name, hazard_level in available_hazards:
            if hazard_level != "Low":
                explanation_parts.append(
                    f"{hazard_name.title()}: "
                    f"{_hazard_reason(hazard_name, wind, rain, snow, load_weight)}"
                )

        if explanation_parts:
            explanation = " ".join(explanation_parts)
        else:
            explanation = (
                "All available weather conditions are within low-risk ranges."
            )

        if coverage < 100:
            explanation += " Some weather variables are unavailable."

    wind_details = get_wind_explanation(wind, load_weight, wind_risk)
    rain_details = get_rain_explanation(rain)
    snow_details = get_snow_explanation(snow)

    checkpoint["risk"] = {
        "overall": overall_risk,
        "wind": wind_risk,
        "rain": rain_risk,
        "snow": snow_risk,
        "risk_score": RISK_SCORES[overall_risk],
    }

    checkpoint["risk_details"] = {
        "explanation": explanation,
        "primary_risk_factor": primary_risk_factor,
        "hazards": {
            "wind": {"risk": wind_risk, **wind_details},
            "rain": {"risk": rain_risk, **rain_details},
            "snow": {"risk": snow_risk, **snow_details},
        },
        "confidence": confidence,
        "weather_coverage": coverage,
        "load_weight_lbs": load_weight,
        "risk_policy": "Rule-based weather and load thresholds",
    }

    return checkpoint


def _hazard_reason(hazard_name, wind, rain, snow, load_weight):
    if hazard_name == "wind":
        return get_wind_explanation(wind, load_weight)["reason"]
    if hazard_name == "rain":
        return get_rain_explanation(rain)["reason"]
    return get_snow_explanation(snow)["reason"]


# --------------------------------------------------
# ROUTE RISK ANALYSIS
# --------------------------------------------------

def calculate_route_risk(route, load_weight):
    checkpoints = route.get("checkpoints", [])

    risk_miles = {
        "Low": 0.0,
        "Moderate": 0.0,
        "High": 0.0,
        "Severe": 0.0,
        "No Travel": 0.0,
        "Unknown": 0.0,
    }

    total_weighted_score = 0.0
    total_miles = 0.0
    known_weather_miles = 0.0
    previous_distance = 0.0
    highest_risk = "Unknown" if not checkpoints else "Low"

    for checkpoint in checkpoints:
        calculate_checkpoint_risk(checkpoint, load_weight)

        current_distance = float(
            checkpoint.get("distance_from_origin_miles", previous_distance)
        )
        segment_miles = max(0.0, current_distance - previous_distance)
        previous_distance = current_distance

        risk_level = checkpoint["risk"]["overall"]
        risk_score = checkpoint["risk"]["risk_score"]

        risk_miles[risk_level] += segment_miles
        total_miles += segment_miles

        if risk_level != "Unknown":
            known_weather_miles += segment_miles
            total_weighted_score += risk_score * segment_miles

        if (
            highest_risk == "Unknown"
            or RISK_SCORES[risk_level] > RISK_SCORES[highest_risk]
        ):
            highest_risk = risk_level

    average_risk = (
        total_weighted_score / known_weather_miles
        if known_weather_miles > 0
        else 0.0
    )

    # A score of 1 maps to 20 and a score of 5 maps to 100.
    # Unknown segments are excluded from this average and reported separately.
    risk_index = round((average_risk / 5) * 100, 2)

    weather_coverage = (
        (known_weather_miles / total_miles) * 100
        if total_miles > 0
        else 0.0
    )

    risk_distribution = {}
    for level, miles in risk_miles.items():
        percentage = (miles / total_miles) * 100 if total_miles > 0 else 0.0
        risk_distribution[level] = {
            "miles": round(miles, 2),
            "percentage": round(percentage, 2),
        }

    severe_and_above = risk_miles["Severe"] + risk_miles["No Travel"]
    no_travel_detected = risk_miles["No Travel"] > 0
    weather_complete = risk_miles["Unknown"] == 0 and total_miles > 0

    if not checkpoints or total_miles <= 0:
        route_explanation = "Route risk cannot be evaluated because checkpoint distance data is unavailable."
    elif no_travel_detected:
        route_explanation = (
            "This route contains one or more No Travel segments and is excluded "
            "from recommendation."
        )
    elif risk_miles["Severe"] > 0:
        route_explanation = (
            "This route contains severe weather segments. Review these checkpoints "
            "and consider changing the departure time."
        )
    elif risk_miles["High"] > 0:
        route_explanation = "This route contains high-risk weather segments."
    elif not weather_complete:
        route_explanation = (
            "No No Travel segment was detected in the available data, but some "
            "route segments have unknown weather. Treat the assessment as incomplete."
        )
    else:
        route_explanation = (
            "All evaluated route segments are within low or moderate "
            "weather-risk ranges."
        )

    route["risk_summary"] = {
        "risk_miles": {
            level: round(miles, 2)
            for level, miles in risk_miles.items()
        },
        "risk_distribution": risk_distribution,
        "average_risk_score": round(average_risk, 2),
        "risk_index": risk_index,
        "highest_risk": highest_risk,
        "total_checkpoint_miles": round(total_miles, 2),
        "weather_coverage_percentage": round(weather_coverage, 2),
        "weather_complete": weather_complete,
        "known_weather_miles": round(known_weather_miles, 2),
        "unknown_weather_miles": round(risk_miles["Unknown"], 2),
        "severe_or_no_travel_miles": round(severe_and_above, 2),
        "no_travel_detected": no_travel_detected,
        "safe_to_recommend": (
            not no_travel_detected and weather_complete and total_miles > 0
        ),
        "route_explanation": route_explanation,
        "risk_method": "Distance-weighted, rule-based weather risk",
    }

    return route


# --------------------------------------------------
# INTELLIGENT ROUTE RECOMMENDATION
# --------------------------------------------------

def recommend_best_route(routes):
    if not routes:
        return None

    for route in routes:
        route["recommended"] = False

    eligible_routes = [
        route for route in routes
        if route.get("risk_summary", {}).get("risk_miles", {}).get("No Travel", 0) == 0
        and route.get("risk_summary", {}).get("total_checkpoint_miles", 0) > 0
    ]

    if not eligible_routes:
        for route in routes:
            route["recommendation_status"] = (
                "Not Recommended - No Travel conditions detected"
                if route.get("risk_summary", {}).get("no_travel_detected")
                else "Not Recommended - Insufficient route/weather data"
            )
            route["recommendation_explanation"] = (
                "No route passed the current rule-based eligibility checks. "
                "Do not interpret the result as a safe-to-travel clearance."
            )
        return None

    # Complete weather coverage is preferred over incomplete coverage.
    complete_routes = [
        route for route in eligible_routes
        if route["risk_summary"].get("weather_complete", False)
    ]
    routes_to_rank = complete_routes if complete_routes else eligible_routes

    def route_score(route):
        summary = route["risk_summary"]
        risk = summary["risk_miles"]
        return (
            risk["Severe"],
            risk["High"],
            summary["average_risk_score"],
            risk["Moderate"],
            float(route.get("duration_minutes", float("inf"))),
            risk["Unknown"],
        )

    ranked_routes = sorted(routes_to_rank, key=route_score)
    best_route = ranked_routes[0]
    best_route["recommended"] = True

    if best_route["risk_summary"]["weather_complete"]:
        best_route["recommendation_status"] = (
            "Recommended - Best evaluated weather-risk profile"
        )
        best_route["recommendation_explanation"] = (
            "Ranked using severe-risk miles, high-risk miles, "
            "distance-weighted average risk, moderate-risk miles, and travel time. "
            "All sampled route segments have weather data."
        )
    else:
        best_route["recommendation_status"] = (
            "Provisional - Weather data incomplete"
        )
        best_route["recommendation_explanation"] = (
            "This is the best-ranked eligible option among the available data, "
            "but weather coverage is incomplete. Verify conditions before travel."
        )

    for route in routes:
        if route.get("route_id") == best_route.get("route_id"):
            continue

        summary = route.get("risk_summary", {})
        risk_miles = summary.get("risk_miles", {})

        if risk_miles.get("No Travel", 0) > 0:
            route["recommendation_status"] = (
                "Not Recommended - No Travel conditions detected"
            )
            route["recommendation_explanation"] = (
                "At least one sampled segment crossed a No Travel threshold."
            )
        elif summary.get("total_checkpoint_miles", 0) <= 0:
            route["recommendation_status"] = (
                "Not Ranked - Insufficient checkpoint data"
            )
            route["recommendation_explanation"] = (
                "The route does not contain enough checkpoint distance data "
                "for a meaningful comparison."
            )
        elif not summary.get("weather_complete", False):
            route["recommendation_status"] = (
                "Alternative - Weather data incomplete"
            )
            route["recommendation_explanation"] = (
                "Some sampled segments have unknown weather. This route was "
                "not selected over the available comparison."
            )
        else:
            route["recommendation_status"] = "Alternative Route"
            route["recommendation_explanation"] = (
                "This route ranked below the selected route under the current "
                "multi-factor weather-risk ranking."
            )

    return best_route.get("route_id")
