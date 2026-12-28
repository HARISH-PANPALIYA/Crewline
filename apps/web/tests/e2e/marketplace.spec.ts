import { expect, test } from "@playwright/test";

const API_URL = process.env.E2E_API_URL || "http://localhost:8000";
const MAILPIT_URL = process.env.E2E_MAILPIT_URL || "http://localhost:8025";
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || "e2e-admin@example.com";
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || "E2eAdminPass!2026";
const E2E_LAT = 12.9716;
const E2E_LNG = 77.5946;

async function extractVerifyLink(email: string): Promise<string> {
  for (let attempt = 0; attempt < 15; attempt++) {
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
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`No verification email found in Mailpit for ${email}`);
}

test.describe.serial("Crewline Full Marketplace E2E Journeys", () => {
  const tag = Date.now().toString();
  const proEmail = `e2e-pro-${tag}@example.com`;
  const custEmail = `e2e-cust-${tag}@example.com`;
  const password = "E2eStrongPassword!9";
  const categoryName = `E2E Electrical ${tag}`;
  const serviceName = `Panel Inspection ${tag}`;

  test("public landing, services, discover render honest empty states", async ({ page }) => {
    const health = await fetch(`${API_URL}/health/ready`);
    expect(health.status).toBe(200);

    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.getByRole("link", { name: "Services" }).first().click();
    await expect(page).toHaveURL(/\/services/);
    await expect(page.getByRole("heading", { name: "Service Directory" })).toBeVisible();
    await expect(page.getByText(/No services match/i)).toBeVisible();

    await page.goto("/discover");
    await expect(
      page.getByRole("heading", { name: "Find Skilled Workers Near You" })
    ).toBeVisible();
    await expect(
      page.getByText(/Pick your domain and location to match workers/i)
    ).toBeVisible();
  });

  test("admin signs in and publishes service category, service, and skill", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email address").fill(ADMIN_EMAIL);
    await page.getByLabel("Password").fill(ADMIN_PASSWORD);
    await page.getByRole("main").getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/admin/);
    await expect(
      page.getByRole("heading", { name: "Admin Operations & Analytics" })
    ).toBeVisible();

    await page.goto("/admin/catalog");
    // Create Category
    const catPanel = page.locator("section", { hasText: "New Category" });
    await catPanel.getByLabel("Name").fill(categoryName);
    await catPanel.getByLabel("Slug").fill(`e2e-cat-${tag}`);
    await catPanel.getByRole("button", { name: "Create category" }).click();
    await expect(page.getByText("Category created.")).toBeVisible();

    // Create Service
    const svcPanel = page.locator("section", { hasText: "New Service" });
    await svcPanel.getByLabel("Category").selectOption({ label: categoryName });
    await svcPanel.getByLabel("Name").fill(serviceName);
    await svcPanel.getByLabel("Slug").fill(`e2e-svc-${tag}`);
    await svcPanel.getByRole("button", { name: "Create service" }).click();
    await expect(page.getByText("Service created.")).toBeVisible();

    // Create Skill
    const skillPanel = page.locator("section", { hasText: "New Skill" });
    await skillPanel.getByLabel("Name").fill(`Breaker Testing ${tag}`);
    await skillPanel.getByLabel("Slug").fill(`e2e-skill-${tag}`);
    await skillPanel.getByRole("button", { name: "Create skill" }).click();
    await expect(page.getByText("Skill created.")).toBeVisible();
  });

  test("professional registers, verifies via Mailpit, onboards, uploads PDF, and is blocked from admin", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: E2E_LAT, longitude: E2E_LNG });

    await page.goto("/register?role=professional");
    await page.getByLabel("Full name").fill("E2E Professional");
    await page.getByLabel("Email address").fill(proEmail);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: categoryName }).click();
    await page.getByRole("button", { name: serviceName }).click();
    await page.getByRole("button", { name: /Create (worker|professional) account/i }).click();
    await expect(page.getByText(/Check your inbox/i)).toBeVisible();

    await page.goto(await extractVerifyLink(proEmail));
    await expect(page.getByRole("heading", { name: /Email verified/i })).toBeVisible();

    await page.goto("/login");
    await page.getByLabel("Email address").fill(proEmail);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("main").getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/professional/);

    // Verify admin RBAC denial for professional
    await page.goto("/admin");
    await expect(page.getByText(/Permission required/i)).toBeVisible();

    // Create profile with current GPS location + offered service
    await page.goto("/professional/profile");
    await page.getByLabel("Display Name").fill(`E2E Pro ${tag}`);
    await page.getByLabel("Headline").fill("Verified test electrician");
    await page.getByLabel("City").fill("Bengaluru");
    await page.getByLabel("Country (ISO-2)").fill("IN");
    await page.getByRole("button", { name: /Use my current location/i }).click();
    await expect(page.getByText(/Detected current location:/i)).toBeVisible({ timeout: 15000 });
    await page.getByRole("button", { name: "Save Profile", exact: true }).click();
    await expect(page.getByText(/Profile saved at/i).first()).toBeVisible();

    await page.getByLabel("Broad trade domain").selectOption({ label: categoryName });
    await page.getByLabel("Sub-task you can repair / perform").selectOption({ label: serviceName });
    await page.getByRole("button", { name: "Add service" }).click();
    await expect(page.getByText("Service added.").first()).toBeVisible();

    // Add PostGIS service area (via current GPS location) & availability rule
    await page.goto("/professional/coverage");
    await page.getByRole("button", { name: /Use my current location/i }).click();
    await expect(page.getByText(/Detected current location:/i)).toBeVisible({ timeout: 15000 });
    await page.getByLabel("Zone label").fill("Primary Service Zone");
    await page.getByRole("button", { name: "Add service area" }).click();
    await expect(page.getByText("Primary Service Zone")).toBeVisible();
    await page.getByRole("button", { name: "Add hours" }).click();
    await expect(page.locator("strong", { hasText: "Mon" })).toBeVisible();

    // Upload valid minimal PDF verification document
    await page.goto("/professional/verification");
    await page.locator('input[type="file"]').setInputFiles({
      name: "license.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.7 e2e verification document"),
    });
    await page.getByRole("button", { name: "Submit for Review" }).click();
    await expect(page.getByText(/queued for administrator review/i)).toBeVisible();
  });

  test("admin approves professional verification", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email address").fill(ADMIN_EMAIL);
    await page.getByLabel("Password").fill(ADMIN_PASSWORD);
    await page.getByRole("main").getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/admin/);

    await page.goto("/admin/verifications");
    await expect(page.getByRole("button", { name: "Approve" }).first()).toBeVisible();
    await page.getByRole("button", { name: "Approve" }).first().click();
    await expect(page.getByText("APPROVED").first()).toBeVisible();
  });

  test("customer registers, discovers professional via PostGIS, books, and is blocked from admin", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: E2E_LAT, longitude: E2E_LNG });

    await page.goto("/register?role=customer");
    await page.getByLabel("Full name").fill("E2E Customer");
    await page.getByLabel("Email address").fill(custEmail);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: /Create customer account/i }).click();
    await expect(page.getByText(/Check your inbox/i)).toBeVisible();

    await page.goto(await extractVerifyLink(custEmail));
    await expect(page.getByRole("heading", { name: /Email verified/i })).toBeVisible();

    await page.goto("/login");
    await page.getByLabel("Email address").fill(custEmail);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("main").getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/customer/);

    // Verify admin RBAC denial for customer
    await page.goto("/admin");
    await expect(page.getByText(/Permission required/i)).toBeVisible();

    // Discover via real PostGIS broad domain + sub-task search
    await page.goto("/discover");
    await expect(page.getByText(/Pinned location:/i)).toBeVisible({ timeout: 15000 });
    await page.getByRole("button", { name: categoryName }).click();
    await page.getByRole("button", { name: serviceName }).click();
    await page.getByRole("button", { name: /Find Workers Within/i }).click();
    await expect(page.getByText(`E2E Pro ${tag}`)).toBeVisible();

    // Direct booking
    await page.getByRole("link", { name: /View & Book/i }).first().click();
    await expect(page).toHaveURL(/\/professionals\//);
    await page.getByLabel("Street Address").fill("100 MG Road");
    await page.getByRole("button", { name: /Use my location/i }).click();
    await expect(page.getByText(/Pinned location:/i)).toBeVisible({ timeout: 15000 });
    await page.getByLabel("Job Details").fill("E2E panel inspection booking");
    await page.getByRole("button", { name: "Submit Booking Request" }).click();
    await expect(page.getByText(/Booking CL-.* submitted/i)).toBeVisible();

    await page.goto("/customer/bookings");
    await expect(page.getByText("OFFERED").first()).toBeVisible();
  });

  test("professional accepts, starts, and completes booking", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email address").fill(proEmail);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("main").getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/professional/);

    await page.getByRole("button", { name: "Accept" }).first().click();
    await expect(page.getByRole("button", { name: "Start Work" }).first()).toBeVisible();
    await page.getByRole("button", { name: "Start Work" }).first().click();
    await expect(page.getByRole("button", { name: "Mark Completed" }).first()).toBeVisible();
    await page.getByRole("button", { name: "Mark Completed" }).first().click();
    await expect(page.getByText(/Completed History/i)).toBeVisible();
  });
});
