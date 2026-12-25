"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  Briefcase,
  MapPin,
  Clock,
  CheckCircle2,
  Loader2,
  Send,
  ShieldCheck,
  AlertCircle,
} from "lucide-react";

interface PublicOpening {
  id: string;
  slug: string;
  title: string;
  department: string;
  location: string;
  type: string;
  summary: string;
  flierUrl?: string | null;
  requirements: string[];
  benefits: string[];
  screeningQuestions: Array<{ id: string; question: string }>;
  maxApplicants: number;
  currentApplicantsCount: number;
  remainingSlots: number | null;
  isClosed: boolean;
}

export default function PublicJobApplyPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug;

  const [loading, setLoading] = useState(true);
  const [opening, setOpening] = useState<PublicOpening | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    applicantName: "",
    applicantEmail: "",
    applicantPhone: "",
    yearsExperience: "2",
    resumeUrl: "",
    portfolioUrl: "",
    coverLetter: "",
  });
  const [screeningAnswers, setScreeningAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    fetch(`/api/apply/${encodeURIComponent(slug)}`, { cache: "no-store" })
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (!ok) setError(d.error || "Job opening not found");
        else setOpening(d.opening);
      })
      .catch(() => setError("Unable to load job details"))
      .finally(() => setLoading(false));
  }, [slug]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slug) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/apply/${encodeURIComponent(slug)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          yearsExperience: Number(form.yearsExperience) || 0,
          screeningAnswers,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Submission failed");
      setSubmittedRef(data.referenceId);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not submit application");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-6">
        <Loader2 className="w-8 h-8 animate-spin text-red-600" />
      </div>
    );
  }

  if (!opening) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-3xl border border-zinc-200 p-8 text-center space-y-3">
          <Briefcase className="w-10 h-10 text-red-600 mx-auto" />
          <h1 className="text-lg font-extrabold text-zinc-900">Role Unavailable</h1>
          <p className="text-sm text-zinc-500">{error || "This job opening could not be found."}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Role Details & E-Flier */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white rounded-3xl border border-zinc-200 overflow-hidden shadow-xs">
            <div className="bg-zinc-900 text-white p-6 border-b-4 border-red-600">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-red-400">
                DEXTA AFRICA CAREERS
              </p>
              <h1 className="text-2xl font-extrabold tracking-tight mt-1">{opening.title}</h1>
              <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-300 mt-3">
                <span className="inline-flex items-center gap-1">
                  <Briefcase className="w-3.5 h-3.5 text-red-400" /> {opening.department}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-red-400" /> {opening.location}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-red-400" /> {opening.type}
                </span>
              </div>
            </div>

            {opening.flierUrl && (
              <div className="p-4 bg-zinc-50 border-b border-zinc-200">
                <img
                  src={opening.flierUrl}
                  alt={`${opening.title} Job E-Flier`}
                  className="w-full rounded-2xl border border-zinc-200 object-cover max-h-96"
                />
              </div>
            )}

            <div className="p-6 space-y-5 text-sm text-zinc-700">
              {opening.maxApplicants > 0 && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-bold text-red-700 flex items-center justify-between">
                  <span>Application Capacity</span>
                  <span>
                    {opening.isClosed
                      ? "Closed (Cap Reached)"
                      : `${opening.remainingSlots} of ${opening.maxApplicants} slots left`}
                  </span>
                </div>
              )}

              <div>
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-zinc-900 mb-1.5">
                  Role Overview
                </h2>
                <p className="text-xs leading-relaxed text-zinc-600">{opening.summary}</p>
              </div>

              {opening.requirements.length > 0 && (
                <div>
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-zinc-900 mb-2">
                    Key Requirements
                  </h2>
                  <ul className="space-y-1.5 text-xs text-zinc-600 list-disc pl-4">
                    {opening.requirements.map((req, idx) => (
                      <li key={idx}>{req}</li>
                    ))}
                  </ul>
                </div>
              )}

              {opening.benefits.length > 0 && (
                <div>
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-zinc-900 mb-2">
                    Benefits &amp; Perks
                  </h2>
                  <ul className="space-y-1.5 text-xs text-zinc-600 list-disc pl-4">
                    {opening.benefits.map((b, idx) => (
                      <li key={idx}>{b}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Greenhouse-style Application Form */}
        <div className="lg:col-span-7">
          <div className="bg-white rounded-3xl border border-zinc-200 p-6 sm:p-8 shadow-xs">
            {submittedRef ? (
              <div className="py-10 text-center space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600" />
                </div>
                <h2 className="text-xl font-extrabold text-zinc-900">Application Received!</h2>
                <p className="text-sm text-zinc-600 max-w-md mx-auto">
                  Thank you for applying for <strong>{opening.title}</strong>. A confirmation email has been sent to{" "}
                  <strong>{form.applicantEmail}</strong>.
                </p>
                <p className="text-xs font-mono font-bold text-zinc-500">
                  Reference: {submittedRef}
                </p>
              </div>
            ) : opening.isClosed ? (
              <div className="py-12 text-center space-y-3">
                <AlertCircle className="w-10 h-10 text-red-600 mx-auto" />
                <h2 className="text-lg font-extrabold text-zinc-900">Applications Closed</h2>
                <p className="text-sm text-zinc-500 max-w-md mx-auto">
                  This role has reached its maximum number of applicants and is no longer accepting new submissions.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="flex items-center justify-between border-b border-zinc-200 pb-4">
                  <div>
                    <h2 className="text-lg font-extrabold text-zinc-900">Apply for this Position</h2>
                    <p className="text-xs text-zinc-500">
                      Complete your profile below. Instant email confirmation upon submission.
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                    <ShieldCheck className="w-3.5 h-3.5" /> Verified Portal
                  </span>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
                    {error}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <label className="block space-y-1.5">
                    <span className="font-bold text-zinc-700">Full Name *</span>
                    <input
                      type="text"
                      required
                      value={form.applicantName}
                      onChange={(e) => setForm((p) => ({ ...p, applicantName: e.target.value }))}
                      className="w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 text-sm"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="font-bold text-zinc-700">Email Address *</span>
                    <input
                      type="email"
                      required
                      value={form.applicantEmail}
                      onChange={(e) => setForm((p) => ({ ...p, applicantEmail: e.target.value }))}
                      className="w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 text-sm"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="font-bold text-zinc-700">Phone Number *</span>
                    <input
                      type="tel"
                      required
                      value={form.applicantPhone}
                      onChange={(e) => setForm((p) => ({ ...p, applicantPhone: e.target.value }))}
                      className="w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 text-sm"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="font-bold text-zinc-700">Years of Relevant Experience *</span>
                    <input
                      type="number"
                      min={0}
                      max={40}
                      required
                      value={form.yearsExperience}
                      onChange={(e) => setForm((p) => ({ ...p, yearsExperience: e.target.value }))}
                      className="w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 text-sm"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <label className="block space-y-1.5">
                    <span className="font-bold text-zinc-700">CV / Resume Link (Google Drive / PDF URL) *</span>
                    <input
                      type="url"
                      required
                      placeholder="https://..."
                      value={form.resumeUrl}
                      onChange={(e) => setForm((p) => ({ ...p, resumeUrl: e.target.value }))}
                      className="w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 text-sm"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="font-bold text-zinc-700">LinkedIn / Portfolio URL</span>
                    <input
                      type="url"
                      placeholder="https://..."
                      value={form.portfolioUrl}
                      onChange={(e) => setForm((p) => ({ ...p, portfolioUrl: e.target.value }))}
                      className="w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 text-sm"
                    />
                  </label>
                </div>

                {opening.screeningQuestions.length > 0 && (
                  <div className="space-y-3 pt-2 border-t border-zinc-100">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-red-600">
                      Role Verification Questions
                    </h3>
                    {opening.screeningQuestions.map((q) => (
                      <label key={q.id} className="block space-y-1.5 text-xs">
                        <span className="font-bold text-zinc-700">{q.question} *</span>
                        <textarea
                          rows={2}
                          required
                          value={screeningAnswers[q.id] || ""}
                          onChange={(e) =>
                            setScreeningAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                          }
                          className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm"
                        />
                      </label>
                    ))}
                  </div>
                )}

                <label className="block space-y-1.5 text-xs">
                  <span className="font-bold text-zinc-700">Why are you a great fit for Dexta Africa? *</span>
                  <textarea
                    rows={3}
                    required
                    value={form.coverLetter}
                    onChange={(e) => setForm((p) => ({ ...p, coverLetter: e.target.value }))}
                    className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm"
                  />
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 disabled:opacity-60 inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  Submit Application
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
