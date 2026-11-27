LEFT = set("qwertasdfgzxcvb")
RIGHT = set("yuiophjklnm")

LIMITS = {
    "dwell_min": 20,
    "dwell_max": 1000,
    "flight_max": 2000,
    "correction_ms": 400,
    "min_keys": 25,
    "min_side": 5,
    "max_pause_rate": 0.4,
}

REFERENCE = {
    "cvDwell": {"good": 0.2, "bad": 0.6},
    "cvFlight": {"good": 0.4, "bad": 1.2},
    "asymDwell": {"good": 5, "bad": 35},
    "asymFlight": {"good": 8, "bad": 50},
    "recoil": {"good": 0, "bad": -0.6},
    "correction": {"good": 2, "bad": 15},
    "tremor": {"good": 0.12, "bad": 0.45},
}

WEIGHTS = {
    "cvDwell": 0.2,
    "cvFlight": 0.15,
    "asymDwell": 0.15,
    "asymFlight": 0.1,
    "recoil": 0.15,
    "correction": 0.1,
    "tremor": 0.15,
}

CAL_FEATURES = ["cvDwell", "cvFlight", "asymDwell", "asymFlight"]
