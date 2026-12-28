import Link from "next/link";
import { BRAND } from "@/config/brand";

export function BrandMark({ inverse = false }: { inverse?: boolean }) {
  return (
    <span
      className={`relative inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[5px] ${
        inverse
          ? "bg-[#f6f2ea] text-[#173c2e]"
          : "bg-[var(--accent)] text-[#f6f2ea] shadow-[0_2px_6px_rgba(20,54,41,0.24)]"
      }`}
    >
      <span
        className={`h-2 w-2 rounded-[2px] ${inverse ? "bg-[#173c2e]" : "bg-[#f6f2ea]"}`}
      />
      <span
        className={`absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[var(--earth)] ring-2 ${
          inverse ? "ring-[var(--bg-forest)]" : "ring-[var(--bg-canvas)]"
        }`}
      />
    </span>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-[var(--border-default)] bg-[var(--bg-forest-deep)] text-[#e8e3d9]">
      <div className="mx-auto max-w-7xl px-6 py-14 lg:py-16">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-5 space-y-4">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <BrandMark inverse />
              <span className="font-editorial text-2xl font-normal text-[#f6f2ea]">
                {BRAND.name}
              </span>
            </Link>
            <p className="max-w-sm text-sm leading-relaxed text-[#b9c5be]">
              A direct workforce service marketplace connecting households and businesses with
              independent skilled professionals — transparent discovery, structured bookings, and
              accountable verification.
            </p>
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#8fa096]">
              Prices displayed in Indian Rupee (₹ INR)
            </p>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#e0b886]">
              Customers
            </h3>
            <ul className="space-y-2.5 text-sm text-[#cbd4ce]">
              <li>
                <Link href="/discover" className="hover:text-white transition-colors">
                  Find a Professional
                </Link>
              </li>
              <li>
                <Link href="/services" className="hover:text-white transition-colors">
                  Service Directory
                </Link>
              </li>
              <li>
                <Link href="/register?role=customer" className="hover:text-white transition-colors">
                  Create Account
                </Link>
              </li>
              <li>
                <Link href="/customer" className="hover:text-white transition-colors">
                  Customer Workspace
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#e0b886]">
              Professionals
            </h3>
            <ul className="space-y-2.5 text-sm text-[#cbd4ce]">
              <li>
                <Link
                  href="/register?role=professional"
                  className="hover:text-white transition-colors"
                >
                  Join as a Professional
                </Link>
              </li>
              <li>
                <Link href="/professional" className="hover:text-white transition-colors">
                  Jobs &amp; Requests
                </Link>
              </li>
              <li>
                <Link
                  href="/professional/verification"
                  className="hover:text-white transition-colors"
                >
                  Verification Process
                </Link>
              </li>
              <li>
                <Link href="/professional/profile" className="hover:text-white transition-colors">
                  Manage Profile &amp; Rates
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#e0b886]">
              Platform
            </h3>
            <ul className="space-y-2.5 text-sm text-[#cbd4ce]">
              <li>
                <Link href="/login" className="hover:text-white transition-colors">
                  Sign in
                </Link>
              </li>
              <li>
                <Link href="/admin" className="hover:text-white transition-colors">
                  Operations Console
                </Link>
              </li>
              <li>
                <a
                  href={`mailto:${BRAND.supportEmail}`}
                  className="hover:text-white transition-colors"
                >
                  Support
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6 text-xs text-[#8fa096]">
          <span>
            © {new Date().getFullYear()} {BRAND.name}. Built for real listings — no fabricated
            users, reviews, or metrics.
          </span>
          <span className="font-mono text-[11px]">{BRAND.supportEmail}</span>
        </div>
      </div>
    </footer>
  );
}
