"""Idempotent seed for predefined blue-collar service categories, services, and skills.

Contains ONLY real service taxonomy definitions — ZERO fake users, workers, bookings, or reviews.

Usage:
    D:\\Crewline\\.venv\\Scripts\\python.exe database/seeds/seed_blue_collar_catalog.py
"""

from apps.api.src.infrastructure.db import db_session_scope
from apps.api.src.modules.catalog.models import Service, ServiceCategory, Skill
from sqlalchemy import select

CATALOG: list[dict] = [
    {
        "slug": "electrical",
        "name": "Electrical",
        "description": "Licensed wiring, panel inspection, lighting, inverter, and fault repairs.",
        "sort_order": 1,
        "services": [
            ("wiring-and-rewiring", "Wiring & Rewiring", "Home or shop wiring, short-circuit fixes, and upgrades.", 90, True),
            ("switch-socket-repair", "Switch & Socket Repair", "Switchboard, MCB, socket, and earthing work.", 45, False),
            ("fan-light-installation", "Fan & Light Installation", "Ceiling fans, LED panels, chandeliers, and outdoor lights.", 60, False),
            ("inverter-ups-setup", "Inverter & UPS Setup", "Inverter installation, battery replacement, and load balancing.", 90, True),
            ("electrical-panel-inspection", "Electrical Panel Inspection", "Distribution board safety check and breaker testing.", 60, True),
        ],
        "skills": [
            ("domestic-wiring", "Domestic Wiring"),
            ("breaker-testing", "Breaker Testing"),
            ("inverter-installation", "Inverter Installation"),
            ("earthing-systems", "Earthing Systems"),
        ],
    },
    {
        "slug": "plumbing",
        "name": "Plumbing",
        "description": "Leak repairs, pipefitting, bathroom fixtures, tank cleaning, and drainage.",
        "sort_order": 2,
        "services": [
            ("leak-and-pipe-repair", "Leak & Pipe Repair", "Fix leaking taps, burst pipes, and concealed line drips.", 60, False),
            ("drain-unclogging", "Drain & Blockage Clearing", "Kitchen sink, bathroom drain, and sewer line clearing.", 60, False),
            ("bathroom-fixture-install", "Bathroom Fixture Installation", "Showers, commodes, washbasins, and water heaters.", 90, False),
            ("water-tank-cleaning", "Water Tank Cleaning", "Overhead and underground tank scrubbing and disinfection.", 120, False),
            ("motor-pump-repair", "Water Motor & Pump Repair", "Submersible, borewell, and booster pump service.", 90, True),
        ],
        "skills": [
            ("pipe-fitting", "Pipe Fitting"),
            ("drain-clearing", "Drain Clearing"),
            ("pump-maintenance", "Pump Maintenance"),
            ("sanitary-installation", "Sanitary Installation"),
        ],
    },
    {
        "slug": "carpentry",
        "name": "Carpentry",
        "description": "Door/window repair, modular furniture, locks, shelving, and wood finishes.",
        "sort_order": 3,
        "services": [
            ("door-lock-repair", "Door, Hinge & Lock Repair", "Door alignment, mortise locks, hinges, and latches.", 60, False),
            ("furniture-assembly", "Furniture Assembly & Repair", "Beds, wardrobes, desks, and modular kitchen fittings.", 90, False),
            ("custom-shelving", "Custom Shelving & Cabinets", "Wall shelves, cupboards, and wooden partitions.", 120, False),
            ("window-frame-work", "Window & Frame Repair", "Wooden frame, mesh door, and shutter repairs.", 90, False),
        ],
        "skills": [
            ("woodworking", "Woodworking"),
            ("lock-fitting", "Lock Fitting"),
            ("modular-kitchen", "Modular Kitchen Assembly"),
        ],
    },
    {
        "slug": "ac-hvac",
        "name": "AC & HVAC",
        "description": "Split/window AC service, gas refilling, installation, and cooling repairs.",
        "sort_order": 4,
        "services": [
            ("ac-servicing", "AC Foam Jet Service", "Filter, coil, and drain deep cleaning for cooling efficiency.", 60, False),
            ("ac-gas-refill", "AC Gas Refill & Leak Fix", "Refrigerant check, leak sealing, and gas top-up.", 90, True),
            ("ac-install-uninstall", "AC Installation & Uninstallation", "Mounting, copper piping, and electrical connection.", 120, True),
            ("cooler-exhaust-repair", "Air Cooler & Exhaust Repair", "Desert cooler pump/pad replacement and exhaust fans.", 60, False),
        ],
        "skills": [
            ("split-ac-service", "Split AC Service"),
            ("refrigerant-handling", "Refrigerant Handling"),
            ("copper-brazing", "Copper Piping & Brazing"),
        ],
    },
    {
        "slug": "painting-waterproofing",
        "name": "Painting & Waterproofing",
        "description": "Interior/exterior wall painting, putty, dampness treatment, and polishing.",
        "sort_order": 5,
        "services": [
            ("interior-wall-painting", "Interior Wall Painting", "Room repainting, primer, putty, and smooth emulsion finish.", 240, False),
            ("exterior-painting", "Exterior Painting", "Weather-coat exterior facade painting.", 360, False),
            ("waterproofing-treatment", "Waterproofing & Damp Proofing", "Terrace, roof, and wall seepage remediation.", 240, True),
            ("wood-metal-polishing", "Wood & Metal Polishing", "Melamine, varnish, and enamel gate/door coats.", 180, False),
        ],
        "skills": [
            ("emulsion-painting", "Emulsion Painting"),
            ("waterproofing", "Waterproofing"),
            ("wall-putty", "Wall Putty & Surface Prep"),
        ],
    },
    {
        "slug": "cleaning",
        "name": "Cleaning & Housekeeping",
        "description": "Deep home cleaning, kitchen/bath sanitization, sofa & carpet care.",
        "sort_order": 6,
        "services": [
            ("full-home-deep-cleaning", "Full Home Deep Cleaning", "Floors, bathrooms, kitchen, fans, windows, and dusting.", 240, False),
            ("kitchen-deep-cleaning", "Kitchen & Chimney Cleaning", "Degreasing stove, chimney, tiles, and cabinets.", 120, False),
            ("bathroom-deep-cleaning", "Bathroom Deep Cleaning", "Descaling tiles, taps, glass, and sanitization.", 90, False),
            ("sofa-carpet-shampoo", "Sofa & Carpet Shampooing", "Vacuuming and wet extraction upholstery cleaning.", 90, False),
        ],
        "skills": [
            ("deep-cleaning", "Deep Cleaning"),
            ("upholstery-care", "Upholstery Care"),
            ("sanitization", "Sanitization"),
        ],
    },
    {
        "slug": "appliance-repair",
        "name": "Appliance Repair",
        "description": "Repair and maintenance for refrigerators, washing machines, microwaves, and RO.",
        "sort_order": 7,
        "services": [
            ("refrigerator-repair", "Refrigerator Repair", "Cooling issues, compressor, thermostat, and gasket fixes.", 60, False),
            ("washing-machine-repair", "Washing Machine Repair", "Front/top-load drum, motor, drainage, and PCB faults.", 60, False),
            ("ro-water-purifier-service", "RO Water Purifier Service", "Filter, membrane replacement, and TDS calibration.", 45, False),
            ("geyser-microwave-repair", "Geyser & Microwave Repair", "Heating element, thermostat, and magnetron repairs.", 60, False),
        ],
        "skills": [
            ("appliance-diagnostics", "Appliance Diagnostics"),
            ("ro-maintenance", "RO Maintenance"),
            ("pcb-troubleshooting", "PCB Troubleshooting"),
        ],
    },
    {
        "slug": "welding-masonry",
        "name": "Welding, Masonry & Tiling",
        "description": "Fabrication, gate welding, brickwork, plastering, and floor/wall tiling.",
        "sort_order": 8,
        "services": [
            ("welding-gate-grill", "Welding & Gate/Grill Repair", "Steel gate hinges, window grills, railings, and welding.", 120, True),
            ("masonry-plaster-work", "Masonry & Plaster Repair", "Crack filling, brickwork, concrete patching, and plastering.", 180, False),
            ("tile-marble-fixing", "Tile & Marble Fixing", "Broken tile replacement, grouting, and floor laying.", 180, False),
            ("false-ceiling-drywall", "POP & False Ceiling Work", "Gypsum board, POP repairs, and wall partitions.", 240, False),
        ],
        "skills": [
            ("arc-welding", "Arc Welding"),
            ("brick-masonry", "Brick Masonry"),
            ("tile-laying", "Tile & Stone Laying"),
        ],
    },
    {
        "slug": "auto-mechanic",
        "name": "Mechanic & Roadside Help",
        "description": "Two-wheeler and car doorstep servicing, battery jumpstart, and puncture help.",
        "sort_order": 9,
        "services": [
            ("bike-doorstep-service", "Two-Wheeler Service & Repair", "Oil change, brake tuning, chain lubrication, and clutch work.", 90, False),
            ("car-general-service", "Car Maintenance & Diagnostics", "Battery check, brake pads, oil service, and scanner checks.", 120, True),
            ("puncture-tyre-help", "Tyre Puncture & Replacement", "Tubeless puncture fix and spare tyre change.", 45, False),
            ("battery-jumpstart", "Battery Jumpstart & Replacement", "Emergency dead-battery boost and replacement.", 45, False),
        ],
        "skills": [
            ("two-wheeler-repair", "Two-Wheeler Repair"),
            ("car-diagnostics", "Car Diagnostics"),
            ("tyre-service", "Tyre & Puncture Service"),
        ],
    },
    {
        "slug": "pest-and-outdoor",
        "name": "Pest Control & Gardening",
        "description": "Cockroach/termite control, lawn maintenance, pruning, and terrace gardens.",
        "sort_order": 10,
        "services": [
            ("general-pest-control", "General Pest Control", "Cockroach, ant, and spider gel/spray treatment.", 90, True),
            ("termite-treatment", "Termite & Wood Borer Treatment", "Drilling, barrier chemical treatment, and inspection.", 180, True),
            ("garden-lawn-maintenance", "Gardening & Lawn Maintenance", "Pruning, weeding, potting, and soil fertilization.", 120, False),
            ("moving-loading-helper", "Shifting & Loading Helper", "Packing, furniture moving, and heavy lifting assistance.", 180, False),
        ],
        "skills": [
            ("pest-management", "Pest Management"),
            ("horticulture", "Gardening & Pruning"),
            ("packing-moving", "Packing & Heavy Lifting"),
        ],
    },
]


def main() -> int:
    cat_added = svc_added = skill_added = 0
    with db_session_scope() as db:
        for cat_def in CATALOG:
            cat = db.execute(
                select(ServiceCategory).where(ServiceCategory.slug == cat_def["slug"])
            ).scalar_one_or_none()
            if cat is None:
                cat = ServiceCategory(
                    slug=cat_def["slug"],
                    name=cat_def["name"],
                    description=cat_def["description"],
                    sort_order=cat_def["sort_order"],
                    is_active=True,
                )
                db.add(cat)
                db.flush()
                cat_added += 1

            for slug, name, desc, duration, req_ver in cat_def["services"]:
                exists = db.execute(select(Service).where(Service.slug == slug)).scalar_one_or_none()
                if exists is None:
                    db.add(
                        Service(
                            category_id=cat.id,
                            slug=slug,
                            name=name,
                            description=desc,
                            default_duration_minutes=duration,
                            requires_verification=req_ver,
                            is_active=True,
                        )
                    )
                    svc_added += 1

            for slug, name in cat_def["skills"]:
                exists = db.execute(select(Skill).where(Skill.slug == slug)).scalar_one_or_none()
                if exists is None:
                    db.add(Skill(slug=slug, name=name, category_id=cat.id, is_active=True))
                    skill_added += 1

    print(
        f"Blue-collar catalog seeded idempotently: "
        f"+{cat_added} categories, +{svc_added} services, +{skill_added} skills."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
