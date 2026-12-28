/** Maps real backend service category names/slugs to local editorial photography. */

export interface CategoryMedia {
  image?: string;
  alt: string;
  accent: string;
  toneClass: string;
}

const MEDIA_MAP: { match: string[]; media: CategoryMedia }[] = [
  {
    match: ["electrical", "electric", "wiring"],
    media: {
      image: "/images/cat-electrical.jpg",
      alt: "Skilled electrician installing a minimalist wall switchboard",
      accent: "#9d6229",
      toneClass: "bg-[var(--earth-soft)] text-[var(--earth)] border-[var(--earth-border)]",
    },
  },
  {
    match: ["plumbing", "plumber", "pipe", "water"],
    media: {
      image: "/images/cat-plumbing.jpg",
      alt: "Plumber tightening a brass pipe fitting beneath a stone basin",
      accent: "#275866",
      toneClass: "bg-[var(--teal-soft)] text-[var(--teal)] border-[var(--teal-border)]",
    },
  },
  {
    match: ["hvac", "ac", "cooling", "air"],
    media: {
      image: "/images/cat-hvac.jpg",
      alt: "Technician servicing a wall-mounted air conditioning unit",
      accent: "#1c4a38",
      toneClass: "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]",
    },
  },
  {
    match: ["carpentry", "carpenter", "wood", "furniture"],
    media: {
      image: "/images/cat-carpentry.jpg",
      alt: "Carpenter planing teak wood on a sunlit workbench",
      accent: "#8c5a32",
      toneClass: "bg-[var(--earth-soft)] text-[var(--earth)] border-[var(--earth-border)]",
    },
  },
  {
    match: ["appliance", "washing", "fridge", "refrigerator", "microwave"],
    media: {
      image: "/images/cat-appliance.jpg",
      alt: "Technician inspecting control wiring of a modern washing machine",
      accent: "#275866",
      toneClass: "bg-[var(--teal-soft)] text-[var(--teal)] border-[var(--teal-border)]",
    },
  },
  {
    match: ["painting", "paint", "waterproof"],
    media: {
      image: "/images/cat-painting.jpg",
      alt: "Painter applying smooth warm ivory matte paint to a plaster wall",
      accent: "#9d6229",
      toneClass: "bg-[var(--earth-soft)] text-[var(--earth)] border-[var(--earth-border)]",
    },
  },
  {
    match: ["mechanic", "roadside", "vehicle", "auto", "car", "bike"],
    media: {
      image: "/images/cat-mechanic.jpg",
      alt: "Mechanic working inside a tidy vehicle engine bay with a chrome wrench",
      accent: "#3d4a44",
      toneClass: "bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-strong)]",
    },
  },
  {
    match: ["pest", "garden", "lawn", "plant"],
    media: {
      image: "/images/cat-gardening.jpg",
      alt: "Sunlit courtyard garden with terracotta planters and pruning tools",
      accent: "#1c4a38",
      toneClass: "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]",
    },
  },
  {
    match: ["welding", "masonry", "tiling", "tile", "mason", "civil"],
    media: {
      image: "/images/cat-masonry.jpg",
      alt: "Artisan aligning cream ceramic floor tiles with a steel trowel and level",
      accent: "#9d6229",
      toneClass: "bg-[var(--earth-soft)] text-[var(--earth)] border-[var(--earth-border)]",
    },
  },
];

export function getCategoryMedia(name: string, slug = ""): CategoryMedia {
  const hay = `${name} ${slug}`.toLowerCase();
  for (const entry of MEDIA_MAP) {
    if (entry.match.some((k) => hay.includes(k))) {
      return entry.media;
    }
  }
  return {
    alt: `${name} trade services`,
    accent: "#1c4a38",
    toneClass: "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]",
  };
}
