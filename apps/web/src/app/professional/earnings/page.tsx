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
      <h1 className="font-editorial text-3xl">Earnings & Billing</h1>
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
