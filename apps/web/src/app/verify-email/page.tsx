"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { AuthSplitShell } from "@/components/AuthSplitShell";
import { Button, ErrorBanner, LoadingState, Panel } from "@/design-system/components";
import { apiFetch } from "@/lib/api";

function VerifyContent() {
  const sp = useSearchParams();
  const token = sp.get("token");
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setState("error");
      setError("Verification token is missing from the link.");
      return;
    }
    apiFetch("/auth/verify-email", {
      method: "POST",
      skipAuth: true,
      body: JSON.stringify({ token }),
    })
      .then(() => setState("ok"))
      .catch((err) => {
        setState("error");
        setError(err instanceof Error ? err.message : "Verification failed.");
      });
  }, [token]);

  return (
    <AuthSplitShell
      eyebrow="Email Verification"
      title="Confirming your account"
      subtitle="We are verifying the link sent to your email address."
    >
      <Panel>
        {state === "loading" && <LoadingState label="Verifying your email..." />}
        {state === "ok" && (
          <div className="text-center space-y-4 py-4">
            <CheckCircle2 className="h-9 w-9 text-[var(--accent)] mx-auto" />
            <h1 className="font-editorial text-2xl">Email verified</h1>
            <p className="text-xs text-[var(--ink-secondary)]">
              Your account is now active. You can sign in to access your workspace.
            </p>
            <Link href="/login">
              <Button className="w-full">Sign in</Button>
            </Link>
          </div>
        )}
        {state === "error" && (
          <div className="space-y-4">
            <ErrorBanner message={error || "Invalid verification link."} />
            <Link href="/login">
              <Button variant="secondary" className="w-full">
                Return to Sign in
              </Button>
            </Link>
          </div>
        )}
      </Panel>
    </AuthSplitShell>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <VerifyContent />
    </Suspense>
  );
}
