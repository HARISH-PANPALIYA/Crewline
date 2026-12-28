"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { AuthSplitShell } from "@/components/AuthSplitShell";
import { PENDING_ONBOARDING_KEY, type PendingOnboarding } from "@/components/OAuthButtons";
import { Button, ErrorBanner, LoadingState, Panel } from "@/design-system/components";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { getSupabase } from "@/lib/supabase";
import type { UserSummary } from "@/lib/types";

export default function AuthCallbackPage() {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [message, setMessage] = useState("Completing sign-in...");

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) {
      setStatus("error");
      setMessage("Supabase auth is not configured.");
      return;
    }

    (async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const code = params.get("code");
        const type = params.get("type");
        if (code) {
          const { error } = await sb.auth.exchangeCodeForSession(code);
          if (error) throw error;
        }

        // Apply pending role / blue-collar trade selection from /register OAuth flow
        let pending: PendingOnboarding | null = null;
        try {
          const raw = sessionStorage.getItem(PENDING_ONBOARDING_KEY);
          if (raw) pending = JSON.parse(raw) as PendingOnboarding;
          sessionStorage.removeItem(PENDING_ONBOARDING_KEY);
        } catch {
          pending = null;
        }

        if (pending?.role === "professional") {
          await apiFetch<UserSummary>("/users/me/complete-onboarding", {
            method: "POST",
            body: JSON.stringify(pending),
          });
        }

        await refreshUser();
        if (type === "recovery") {
          router.replace("/reset-password");
          return;
        }

        const me = await apiFetch<UserSummary>("/users/me");
        if (me.roles.includes("admin")) {
          router.replace("/admin");
        } else if (me.roles.includes("professional")) {
          router.replace("/professional");
        } else {
          router.replace("/discover");
        }
        setStatus("ok");
      } catch (err) {
        setStatus("error");
        setMessage(err instanceof Error ? err.message : "Authentication failed or link expired.");
      }
    })();
  }, [refreshUser, router]);

  return (
    <AuthSplitShell
      eyebrow="Single Sign-On"
      title={status === "ok" ? "Signed in" : status === "error" ? "Sign-in interrupted" : "Completing sign-in"}
      subtitle="Redirecting you safely to your Crewline workspace."
    >
      <Panel>
        {status === "loading" && <LoadingState label={message} />}
        {status === "ok" && (
          <div className="text-center space-y-4 py-4">
            <CheckCircle2 className="h-9 w-9 text-[var(--accent)] mx-auto" />
            <h2 className="font-editorial text-2xl">Signed in</h2>
            <p className="text-xs text-[var(--ink-secondary)]">Redirecting to your workspace...</p>
          </div>
        )}
        {status === "error" && (
          <div className="space-y-4">
            <ErrorBanner message={message} />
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
