import math
from datetime import datetime, timedelta

EARTH_RADIUS_KM = 6371.0
MILES_TO_KM = 1.609344


def calculate_distance(point1, point2):
    lon1, lat1 = point1
    lon2, lat2 = point2

    lat1 = math.radians(lat1)
    lat2 = math.radians(lat2)

    delta_lat = math.radians(lat2 - lat1)
    delta_lon = math.radians(lon2 - lon1)

    a = (
        math.sin(delta_lat / 2) ** 2
        + math.cos(lat1)
        * math.cos(lat2)
        * math.sin(delta_lon / 2) ** 2
    )

    return 2 * EARTH_RADIUS_KM * math.asin(math.sqrt(a))


def interpolate_point(point1, point2, fraction):
    lon = point1[0] + (point2[0] - point1[0]) * fraction
    lat = point1[1] + (point2[1] - point1[1]) * fraction

    return [lon, lat]


def generate_checkpoints(
    route,
    departure_datetime,
    interval_miles=25
):
    if interval_miles not in [10, 25, 50]:
        raise ValueError("Interval must be 10, 25, or 50 miles.")

    coordinates = route["geometry"]["coordinates"]

    if len(coordinates) < 2:
        raise ValueError(
            "Route geometry must contain at least two points."
        )

    # Calculate cumulative geometry distance.
    segments = []
    geometry_distance = 0.0

    for index in range(len(coordinates) - 1):

        point1 = coordinates[index]
        point2 = coordinates[index + 1]

        segment_distance = calculate_distance(point1, point2)

        if segment_distance <= 0:
            continue

        segments.append({
            "start": geometry_distance,
            "end": geometry_distance + segment_distance,
            "point1": point1,
            "point2": point2
        })

        geometry_distance += segment_distance

    if geometry_distance <= 0:
        raise ValueError("Invalid route geometry.")

    # Use Mapbox distance as the actual route distance.
    actual_route_distance = route.get("distance_km")

    if actual_route_distance is None or actual_route_distance <= 0:
        raise ValueError("Invalid Mapbox route distance.")

    # Convert actual route distance into geometry scale.
    scale_factor = actual_route_distance / geometry_distance

    route_duration_minutes = route["duration_minutes"]

    departure = datetime.fromisoformat(
        departure_datetime.replace("Z", "+00:00")
    )

    interval_km = interval_miles * MILES_TO_KM

    # Generate checkpoint distances using Mapbox distance.
    checkpoint_distances = []

    distance = interval_km

    while distance < actual_route_distance:

        checkpoint_distances.append(distance)
        distance += interval_km

    # Always include destination.
    checkpoint_distances.append(actual_route_distance)

    checkpoints = []

    for index, target_distance in enumerate(checkpoint_distances):

        # Convert actual route distance into geometry distance.
        geometry_target = target_distance / scale_factor

        selected_segment = None

        for segment in segments:

            if (
                segment["start"] <= geometry_target
                <= segment["end"]
            ):
                selected_segment = segment
                break

        if selected_segment is None:
            selected_segment = segments[-1]

        segment_length = (
            selected_segment["end"]
            - selected_segment["start"]
        )

        fraction = (
            (geometry_target - selected_segment["start"])
            / segment_length
            if segment_length > 0 else 0
        )

        fraction = max(0.0, min(1.0, fraction))

        location = interpolate_point(
            selected_segment["point1"],
            selected_segment["point2"],
            fraction
        )

        # Estimate arrival using actual route distance.
        distance_fraction = target_distance / actual_route_distance

        estimated_minutes = (
            route_duration_minutes * distance_fraction
        )

        arrival_time = departure + timedelta(
            minutes=estimated_minutes
        )

        checkpoints.append({
            "checkpoint_number": index + 1,

            "distance_from_origin_miles": round(
                target_distance / MILES_TO_KM, 2
            ),

            "latitude": round(location[1], 6),

            "longitude": round(location[0], 6),

            "estimated_arrival": arrival_time.isoformat()
        })

    return checkpoints