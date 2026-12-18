import requests

from datetime import datetime, timezone


OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"


def get_weather_for_checkpoints(checkpoints):

    if not checkpoints:
        return []

    # Group checkpoints by forecast date.
    grouped = {}

    for checkpoint in checkpoints:

        arrival = datetime.fromisoformat(
            checkpoint["estimated_arrival"].replace("Z", "+00:00")
        )

        if arrival.tzinfo is None:
            raise ValueError("Checkpoint arrival time must include a timezone.")

        arrival_utc = arrival.astimezone(timezone.utc)

        date_key = arrival_utc.strftime("%Y-%m-%d")

        grouped.setdefault(date_key, []).append(
            (checkpoint, arrival_utc)
        )

    results = {}

    for date_key, items in grouped.items():

        params = {
            "latitude": ",".join(
                str(item[0]["latitude"]) for item in items
            ),

            "longitude": ",".join(
                str(item[0]["longitude"]) for item in items
            ),

            "hourly": "wind_speed_10m,rain,snowfall",

            "wind_speed_unit": "mph",
            "precipitation_unit": "inch",

            "timezone": "UTC",

            "start_date": date_key,
            "end_date": date_key
        }

        try:

            response = requests.get(
                OPEN_METEO_URL,
                params=params,
                timeout=(10, 45)
            )

            response.raise_for_status()

            data = response.json()

            # Multiple locations return a list of forecast objects.
            if isinstance(data, dict):
                data = [data]

            if len(data) != len(items):
                raise ValueError("Weather response location count mismatch.")

            for (checkpoint, arrival_utc), forecast in zip(items, data):

                hourly = forecast.get("hourly", {})

                times = hourly.get("time", [])

                if not times:
                    raise ValueError("No hourly forecast available.")

                target = arrival_utc.replace(tzinfo=None)

                index = min(
                    range(len(times)),
                    key=lambda i: abs(
                        datetime.fromisoformat(times[i]) - target
                    )
                )

                forecast_time = datetime.fromisoformat(
                    times[index]
                ).replace(tzinfo=timezone.utc)

                difference = abs(
                    (forecast_time - arrival_utc).total_seconds()
                )

                if difference > 30 * 60:
                    weather = {
                        "weather_available": False,
                        "error": "No sufficiently close hourly forecast."
                    }

                else:

                    wind = hourly["wind_speed_10m"][index]
                    rain = hourly["rain"][index]
                    snow_cm = hourly["snowfall"][index]

                    if wind is None or rain is None or snow_cm is None:

                        weather = {
                            "weather_available": False,
                            "error": "Incomplete weather data."
                        }

                    else:

                        weather = {

                            "weather_available": True,

                            "forecast_time": forecast_time.isoformat(),

                            "wind_speed_mph": round(wind, 2),

                            "rain_inches_per_hour": round(rain, 4),

                            "snow_inches_per_hour": round(
                                snow_cm / 2.54, 4
                            )
                        }

                results[id(checkpoint)] = weather

        except requests.RequestException as error:

            raise ValueError(
                f"Open-Meteo API request failed: {error}"
            )

    return [
        results[id(checkpoint)]
        for checkpoint in checkpoints
    ]