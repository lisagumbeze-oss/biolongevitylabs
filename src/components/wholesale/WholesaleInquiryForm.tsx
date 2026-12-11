"use client";

import React, { useState } from "react";
import { Send, Loader2, CheckCircle2, MessageCircle } from "lucide-react";
import { toast } from "react-hot-toast";
import { trackWholesaleInquirySubmit } from "@/lib/analytics";

interface WholesaleInquiryFormProps {
    whatsappNumber?: string;
    storeName?: string;
}

export default function WholesaleInquiryForm({
    whatsappNumber = "",
    storeName = "BioLongevity Labs",
}: WholesaleInquiryFormProps) {
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);

    const cleanWhatsapp = whatsappNumber.replace(/[^0-9]/g, "");
    const whatsappHref = cleanWhatsapp
        ? `https://wa.me/${cleanWhatsapp}?text=${encodeURIComponent(
              `Hello ${storeName}, I would like a custom wholesale quote for a bulk research order.`
          )}`
        : "";

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (submitting) return;
        setSubmitting(true);

        const form = e.currentTarget;
        const formData = new FormData(form);
        const payload = {
            name: String(formData.get("name") || ""),
            company: String(formData.get("company") || ""),
            email: String(formData.get("email") || ""),
            phone: String(formData.get("phone") || ""),
            productInterest: String(formData.get("productInterest") || ""),
            estimatedQuantity: String(formData.get("estimatedQuantity") || ""),
            message: String(formData.get("message") || ""),
            website: String(formData.get("website") || ""),
        };

        try {
            const res = await fetch("/api/wholesale", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });

            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                throw new Error(data?.error || "Failed to submit inquiry");
            }

            trackWholesaleInquirySubmit(payload.estimatedQuantity);
            toast.success("Wholesale inquiry submitted. We will respond within 24 hours.");
            setSubmitted(true);
            form.reset();
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : "Submission failed. Please try again.");
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="bg-white rounded-3xl p-8 md:p-10 text-slate-900 shadow-xl border border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                <div>
                    <h3 className="text-2xl font-black tracking-tight">Request a Large-Order Quote</h3>
                    <p className="text-sm text-slate-500 mt-1">
                        For 500+ units, custom batch reservations, or institutional purchase orders.
                    </p>
                </div>
                {whatsappHref && (
                    <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-black uppercase tracking-wider text-white hover:bg-emerald-700 transition-colors min-h-[44px]"
                    >
                        <MessageCircle className="w-4 h-4" />
                        WhatsApp Desk
                    </a>
                )}
            </div>

            {submitted && (
                <div className="mb-6 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-bold text-emerald-800">
                    <CheckCircle2 className="w-5 h-5 shrink-0" />
                    Inquiry received! Our wholesale team has sent a confirmation email and will reply shortly.
                </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
                {/* Honeypot anti-spam field */}
                <div className="hidden" aria-hidden="true">
                    <label htmlFor="wholesale-website">Website</label>
                    <input
                        id="wholesale-website"
                        name="website"
                        type="text"
                        tabIndex={-1}
                        autoComplete="off"
                    />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                        <label htmlFor="wh-name" className="text-[11px] font-black uppercase tracking-widest text-slate-600">
                            Full Name *
                        </label>
                        <input
                            id="wh-name"
                            name="name"
                            type="text"
                            required
                            placeholder="Dr. Jane Smith"
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-semibold text-slate-900 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                        />
                    </div>
                    <div className="space-y-1.5">
                        <label htmlFor="wh-company" className="text-[11px] font-black uppercase tracking-widest text-slate-600">
                            Company / Laboratory *
                        </label>
                        <input
                            id="wh-company"
                            name="company"
                            type="text"
                            required
                            placeholder="Pacific BioResearch Institute"
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-semibold text-slate-900 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                        />
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                        <label htmlFor="wh-email" className="text-[11px] font-black uppercase tracking-widest text-slate-600">
                            Email Address *
                        </label>
                        <input
                            id="wh-email"
                            name="email"
                            type="email"
                            required
                            placeholder="procurement@lab.org"
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-semibold text-slate-900 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                        />
                    </div>
                    <div className="space-y-1.5">
                        <label htmlFor="wh-phone" className="text-[11px] font-black uppercase tracking-widest text-slate-600">
                            Phone Number
                        </label>
                        <input
                            id="wh-phone"
                            name="phone"
                            type="tel"
                            placeholder="+1 (555) 234-5678"
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-semibold text-slate-900 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                        />
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                        <label htmlFor="wh-product" className="text-[11px] font-black uppercase tracking-widest text-slate-600">
                            Product Interest
                        </label>
                        <input
                            id="wh-product"
                            name="productInterest"
                            type="text"
                            placeholder="e.g. BPC-157, Epithalon, Bioregulators"
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-semibold text-slate-900 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                        />
                    </div>
                    <div className="space-y-1.5">
                        <label htmlFor="wh-qty" className="text-[11px] font-black uppercase tracking-widest text-slate-600">
                            Estimated Quantity
                        </label>
                        <select
                            id="wh-qty"
                            name="estimatedQuantity"
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-semibold text-slate-900 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none"
                        >
                            <option value="10 - 49 units">10 – 49 units</option>
                            <option value="50 - 99 units">50 – 99 units</option>
                            <option value="100 - 499 units">100 – 499 units</option>
                            <option value="500+ units">500+ units (Custom Quote)</option>
                        </select>
                    </div>
                </div>

                <div className="space-y-1.5">
                    <label htmlFor="wh-message" className="text-[11px] font-black uppercase tracking-widest text-slate-600">
                        Project &amp; Logistics Notes
                    </label>
                    <textarea
                        id="wh-message"
                        name="message"
                        rows={3}
                        placeholder="Share preferred delivery schedule, batch COA requirements, or compound list..."
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-medium text-slate-900 focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none resize-none"
                    />
                </div>

                <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[52px] flex items-center justify-center gap-2 py-4 bg-primary text-white font-black text-xs uppercase tracking-widest rounded-xl hover:bg-sky-500 transition-all shadow-xl shadow-primary/20 disabled:opacity-50"
                >
                    {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-4 h-4" />}
                    {submitting ? "Submitting Inquiry..." : "Submit Wholesale Inquiry"}
                </button>
            </form>
        </div>
    );
}
