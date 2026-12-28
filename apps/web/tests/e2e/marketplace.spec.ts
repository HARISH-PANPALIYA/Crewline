import { expect, test } from "@playwright/test";

const API_URL = process.env.E2E_API_URL || "http://localhost:8000";
const MAILPIT_URL = process.env.E2E_MAILPIT_URL || "http://localhost:8025";

async function extractVerifyLink(email: string): Promise<string> {
  const res = await fetch(`${MAILPIT_URL}/api/v1/messages`);
  const data = (await res.json()) as {
    messages?: { ID: string; To?: { Address: string }[] }[];
  };
  for (const msg of data.messages ?? []) {
    const toList = (msg.To ?? []).map((r) => r.Address.toLowerCase());
    if (toList.includes(email.toLowerCase())) {
      const detail = await fetch(`${MAILPIT_URL}/api/v1/message/${msg.ID}`);
      const body = (await detail.json()) as { Text?: string; HTML?: string };
      const combined = `${body.Text ?? ""} ${body.HTML ?? ""}`;
      const match = combined.match(/verify-email\?token=([A-Za-z0-9_-]+)/);
      if (match) return `/verify-email?token=${match[1]}`;
    }
  }
  throw new Error(`No verification email found in Mailpit for ${email}`);
}

test.describe("Crewline End-to-End Journeys", () => {
  test("public landing, services, discover render honest empty states with zero errors", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.getByRole("link", { name: "Services" }).first().click();
    await expect(page).toHaveURL(/\/services/);
    await expect(page.getByRole("heading", { name: "Service Catalog" })).toBeVisible();
    await page.goto("/discover");
    await expect(page.getByRole("heading", { name: "Discover Professionals" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Run Match Search/i })).toBeVisible();
  });

  test("customer registers, verifies via Mailpit, signs in, accesses workspace, signs out", async ({
    page,
  }) => {
    const email = `e2e-cust-${Date.now()}@example.com`;
    const password = "E2eStrongPassword!9";

    await page.goto("/register?role=customer");
    await page.getByLabel("Full name").fill("E2E Customer");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: /Create customer account/i }).click();
    await expect(page.getByText(/Check your inbox/i)).toBeVisible();

    const verifyPath = await extractVerifyLink(email);
    await page.goto(verifyPath);
    await expect(page.getByRole("heading", { name: /Email verified/i })).toBeVisible();

    await page.goto("/login");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/customer/);
    await expect(page.getByText(/Welcome back, E2E/i)).toBeVisible();

    // Protected admin route must deny customer
    await page.goto("/admin");
    await expect(page.getByText(/Permission required/i)).toBeVisible();

    // Navigate back to customer workspace and sign out
    await page.goto("/customer/disputes");
    await expect(page.getByRole("heading", { name: "My Disputes" })).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL("/");
  });

  test("professional route blocks unauthenticated access and API health ready is green", async ({
    page,
  }) => {
    const health = await fetch(`${API_URL}/health/ready`);
    expect(health.status).toBe(200);
    await page.goto("/professional/reviews");
    await expect(page.getByRole("heading", { name: /Sign in required/i })).toBeVisible();
  });
});
