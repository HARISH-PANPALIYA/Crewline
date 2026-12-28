"use client";

import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import {
  Button,
  EmptyState,
  ErrorBanner,
  Field,
  inputClass,
  LoadingState,
  Panel,
} from "@/design-system/components";
import { apiFetch, formatDateTime } from "@/lib/api";
import type { PageResponse, ProProfile, ReviewItem } from "@/lib/types";

export default function ProfessionalReviewsPage() {
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const pro = await apiFetch<ProProfile>("/professionals/me");
      const res = await apiFetch<PageResponse<ReviewItem>>(
        `/reviews/professionals/${pro.id}?page_size=50`
      );
      setReviews(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create your professional profile first.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function submitReply(e: React.FormEvent) {
    e.preventDefault();
    if (!replyingId) return;
    setError(null);
    setMsg(null);
    try {
      await apiFetch(`/reviews/${replyingId}/response`, {
        method: "POST",
        body: JSON.stringify({ response_text: replyText }),
      });
      setMsg("Reply published.");
      setReplyingId(null);
      setReplyText("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish reply.");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="border-b border-[var(--border-default)] pb-4"><p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">Professional Console</p><h1 className="mt-1 font-editorial text-3xl">Reviews &amp; Responses</h1></div>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Verified feedback left by customers on completed bookings.
        </p>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}
      {msg && (
        <div className="rounded-[4px] border border-[#bdd9c7] bg-[var(--success-soft)] px-4 py-3 text-xs text-[var(--success)]">
          {msg}
        </div>
      )}

      <Panel>
        {loading ? (
          <LoadingState />
        ) : reviews.length === 0 ? (
          <EmptyState
            title="No reviews yet"
            description="Reviews submitted by customers after completing bookings will appear here."
          />
        ) : (
          <div className="divide-y divide-[var(--border-default)]">
            {reviews.map((rev) => (
              <div key={rev.id} className="py-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 font-semibold text-[var(--earth)]">
                    <Star className="h-3.5 w-3.5 fill-current" />
                    {rev.rating}.0
                  </span>
                  <span className="text-[var(--ink-muted)]">{formatDateTime(rev.created_at)}</span>
                </div>
                {rev.comment && (
                  <p className="text-sm text-[var(--ink-secondary)]">{rev.comment}</p>
                )}
                {rev.response ? (
                  <div className="ml-4 border-l-2 border-[var(--accent)] pl-3 text-[var(--ink-muted)]">
                    <strong className="text-[var(--ink-secondary)]">Your reply:</strong>{" "}
                    {rev.response.response_text}
                  </div>
                ) : replyingId === rev.id ? (
                  <form onSubmit={submitReply} className="space-y-2 pt-2">
                    <Field label="Public response">
                      <textarea
                        className={inputClass}
                        rows={2}
                        minLength={2}
                        required
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                      />
                    </Field>
                    <div className="flex gap-2">
                      <Button type="submit" size="sm">
                        Publish reply
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setReplyingId(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setReplyingId(rev.id);
                      setReplyText("");
                    }}
                  >
                    Reply
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
