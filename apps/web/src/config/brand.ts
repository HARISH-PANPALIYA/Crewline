/** Centralized brand identity — rebrand here without touching feature code. */
export const BRAND = {
  name: process.env.NEXT_PUBLIC_APP_NAME || "Crewline",
  tagline:
    process.env.NEXT_PUBLIC_APP_TAGLINE ||
    "Verified skilled professionals, booked directly.",
  defaultCurrency: process.env.NEXT_PUBLIC_DEFAULT_CURRENCY || "INR",
  apiUrl: process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1",
  supportEmail: "support@crewline.local",
} as const;
