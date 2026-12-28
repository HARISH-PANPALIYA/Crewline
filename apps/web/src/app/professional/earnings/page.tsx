"use client";

import { useEffect, useState } from "react";
import { EmptyState, LoadingState, NoticeBanner, Panel } from "@/design-system/components";
import { apiFetch } from "@/lib/api";

interface PaymentStatus {
  enabled: boolean;
  provider: string;
  currency: string;
  platform_fee_bps: number;
  message: string;
}

export default function EarningsPage() {
  const [status, setStatus] = useState<PaymentStatus | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<PaymentStatus>("/payments/status", { skipAuth: true })
      .then(setStatus)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border-default)] pb-4"><p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">Professional Console</p><h1 className="mt-1 font-editorial text-3xl">Earnings &amp; Billing</h1></div>
      {status && !status.enabled && (
        <NoticeBanner title="Payment provider not yet configured">
          {status.message} No simulated payouts or fabricated earnings are displayed.
        </NoticeBanner>
      )}
      <Panel title="Transaction Ledger">
        <EmptyState
          title="No payment transactions recorded"
          description="Real transaction records and invoices will appear here once a payment provider (Stripe or Razorpay) is configured and bookings are settled."
        />
      </Panel>
    </div>
  );
}
