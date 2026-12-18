import requests
import json

from django.conf import settings
from urllib.parse import quote


MAPBOX_BASE_URL = "https://api.mapbox.com"


def geocode_location(location):

    url = (
        f"{MAPBOX_BASE_URL}/geocoding/v5/"
        f"mapbox.places/{quote(location, safe='')}.json"
    )

    params = {
        "access_token": settings.MAPBOX_ACCESS_TOKEN,
        "limit": 1
    }

    response = requests.get(url, params=params, timeout=20)
    response.raise_for_status()

    data = response.json()

    if not data.get("features"):
        raise ValueError(f"Location not found: {location}")

    return data["features"][0]["center"]


def fetch_routes(coordinates, exclude=None):

    url = (
        f"{MAPBOX_BASE_URL}/directions/v5/"
        f"mapbox/driving/{coordinates}"
    )

    params = {
        "access_token": settings.MAPBOX_ACCESS_TOKEN,
        "alternatives": "true",
        "geometries": "geojson",
        "overview": "full",
        "steps": "false"
    }

    if exclude:
        params["exclude"] = exclude

    response = requests.get(url, params=params, timeout=30)
    response.raise_for_status()

    data = response.json()

    if data.get("code") != "Ok":
        raise ValueError(
            data.get("message", "Unable to generate routes")
        )

    return data.get("routes", [])


def get_routes(origin, destination):

    if not settings.MAPBOX_ACCESS_TOKEN:
        raise ValueError("Mapbox access token is not configured.")

    origin_coordinates = geocode_location(origin)

    destination_coordinates = geocode_location(destination)

    coordinates = (
        f"{origin_coordinates[0]},{origin_coordinates[1]};"
        f"{destination_coordinates[0]},{destination_coordinates[1]}"
    )

    # Generate candidates using different road preferences.
    routing_variants = [
        {"name": "Fastest Route", "exclude": None},
        {"name": "Avoid Toll Roads", "exclude": "toll"},
        {"name": "Avoid Motorways", "exclude": "motorway"}
    ]

    unique_routes = {}
    
    for variant in routing_variants:

        try:
            candidate_routes = fetch_routes(
                coordinates,
                variant["exclude"]
            )

        except requests.RequestException:
            continue

        for route in candidate_routes:

            geometry = route.get("geometry")

            if not geometry:
                continue

            # Identify duplicate geometries.
            geometry_key = json.dumps(
                geometry["coordinates"],
                separators=(",", ":")
            )

            if geometry_key in unique_routes:
                continue

            unique_routes[geometry_key] = {
                "route_id": len(unique_routes) + 1,
                "route_name": variant["name"],
                "distance_km": round(
                    route["distance"] / 1000, 2
                ),
                "duration_minutes": round(
                    route["duration"] / 60, 2
                ),
                "geometry": geometry
            }

            if len(unique_routes) == 3:
                break

        if len(unique_routes) == 3:
            break

    routes = list(unique_routes.values())

    if not routes:
        raise ValueError(
            "No routes could be generated. Check your locations and Mapbox API."
        )

    return routes