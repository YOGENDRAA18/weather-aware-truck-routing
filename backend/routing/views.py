from datetime import datetime

from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework import status

from .services.mapbox_service import get_routes
from .services.checkpoint_service import generate_checkpoints
from .services.weather_service import get_weather_for_checkpoints

from .services.risk_service import (
    calculate_route_risk,
    recommend_best_route
)


@api_view(["GET"])
def home(request):
    return Response({
        "message": "Weather-Aware Truck Routing API",
        "status": "Running",
        "version": "1.0"
    })


@api_view(["POST"])
def generate_routes(request):

    origin = request.data.get("origin")
    destination = request.data.get("destination")
    departure_datetime = request.data.get("departure_datetime")

    interval_miles = request.data.get("interval_miles", 25)
    load_weight = request.data.get("load_weight_lbs")

    # Validate required fields
    if not origin or not destination:
        return Response(
            {"error": "Origin and destination are required."},
            status=status.HTTP_400_BAD_REQUEST
        )

    if not departure_datetime:
        return Response(
            {"error": "Departure date and time are required."},
            status=status.HTTP_400_BAD_REQUEST
        )

    if load_weight is None:
        return Response(
            {"error": "Truck load weight is required."},
            status=status.HTTP_400_BAD_REQUEST
        )

    try:

        interval_miles = int(interval_miles)

        if interval_miles not in [10, 25, 50]:
            return Response(
                {"error": "Interval must be 10, 25, or 50 miles."},
                status=status.HTTP_400_BAD_REQUEST
            )

        load_weight = float(load_weight)

        if load_weight <= 0:
            return Response(
                {"error": "Load weight must be greater than zero."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Parse departure date and time
        departure = datetime.fromisoformat(
            departure_datetime.replace("Z", "+00:00")
        )

        if departure.tzinfo is None:
            return Response(
                {"error": "Departure time must include a timezone."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Generate route alternatives
        routes = get_routes(origin, destination)

        if not routes:
            return Response(
                {"error": "No routes found for the given locations."},
                status=status.HTTP_404_NOT_FOUND
            )

        # Generate checkpoints and retrieve weather
        for route in routes:

            checkpoints = generate_checkpoints(
                route=route,
                departure_datetime=departure.isoformat(),
                interval_miles=interval_miles
            )

            weather_results = get_weather_for_checkpoints(
                checkpoints
            )

            if len(weather_results) != len(checkpoints):
                raise ValueError(
                    "Weather data count does not match checkpoint count."
                )

            for checkpoint, weather in zip(
                checkpoints,
                weather_results
            ):
                checkpoint["weather"] = weather

            route["checkpoints"] = checkpoints

        # Calculate weather risk for each route
        for route in routes:
            calculate_route_risk(
                route=route,
                load_weight=load_weight
            )

        # Select the safest eligible route
        recommended_route_id = recommend_best_route(routes)

        if recommended_route_id is not None:
            recommendation_message = (
                "A recommended route is available. "
                "Review weather conditions before departure."
            )
        else:
            recommendation_message = (
                "No route is currently safe to recommend. "
                "Check weather conditions or choose another departure time."
            )

        # API response
        return Response({

            "origin": origin,

            "destination": destination,

            "departure_datetime": departure.isoformat(),

            "interval_miles": interval_miles,

            "load_weight_lbs": load_weight,

            "total_routes": len(routes),

            "recommended_route_id": recommended_route_id,

            "recommendation_message": recommendation_message,

            "routes": routes

        }, status=status.HTTP_200_OK)

    except ValueError as error:

        return Response(
            {"error": str(error)},
            status=status.HTTP_400_BAD_REQUEST
        )

    except Exception as error:

        print("Weather routing error:", str(error))

        return Response(
            {
                "error": (
                    "Unable to generate routes or retrieve weather data."
                )
            },
            status=status.HTTP_502_BAD_GATEWAY
        )