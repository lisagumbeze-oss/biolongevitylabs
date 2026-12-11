"use client";

import React, { useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { X, Layers } from "lucide-react";
import { useSettings } from "@/store/useSettings";
import { getWholesaleConfig } from "@/lib/wholesale";
import { trackWholesaleNavClick } from "@/lib/analytics";

const DISMISS_KEY = "bll_wholesale_banner_dismissed";
const DISMISS_EVENT = "bll_wholesale_banner_change";

function subscribeDismissed(callback: () => void) {
    if (typeof window === "undefined") return () => {};
    const handler = () => callback();
    window.addEventListener("storage", handler);
    window.addEventListener(DISMISS_EVENT, handler);
    return () => {
        window.removeEventListener("storage", handler);
        window.removeEventListener(DISMISS_EVENT, handler);
    };
}

function getDismissedSnapshot(): boolean {
    if (typeof window === "undefined") return false;
    try {
        return localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
        return false;
    }
}

function getDismissedServerSnapshot(): boolean {
    return false;
}

export default function WholesaleAnnouncementBar() {
    const pathname = usePathname();
    const settings = useSettings((state) => state.settings);
    const wholesaleConfig = getWholesaleConfig(settings);
    const dismissed = useSyncExternalStore(
        subscribeDismissed,
        getDismissedSnapshot,
        getDismissedServerSnapshot
    );

    const hidden =
        !wholesaleConfig.enabled ||
        dismissed ||
        pathname?.startsWith("/admin") ||
        pathname?.startsWith("/dashboard") ||
        pathname?.startsWith("/emails-preview") ||
        pathname?.startsWith("/wholesale");

    if (hidden) return null;

    const maxDiscount = wholesaleConfig.tiers.length
        ? Math.max(...wholesaleConfig.tiers.map((t) => t.discountPercent))
        : 15;

    const handleDismiss = () => {
        try {
            localStorage.setItem(DISMISS_KEY, "1");
            window.dispatchEvent(new Event(DISMISS_EVENT));
        } catch {
            // ignore storage access issues
        }
    };

    return (
        <div className="bg-primary text-white min-h-[40px] flex items-center">
            <div className="mx-auto max-w-7xl w-full px-4 py-2 flex items-center justify-between gap-3">
                <div className="w-6 shrink-0 hidden sm:block" aria-hidden="true" />
                <p className="text-center text-xs sm:text-sm font-semibold leading-snug flex-1 flex items-center justify-center gap-2 flex-wrap">
                    <Layers className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
                    <span>
                        Bulk orders? Save up to {maxDiscount}% starting at {wholesaleConfig.moq} units.
                    </span>
                    <Link
                        href="/wholesale"
                        onClick={() => trackWholesaleNavClick("announcement_bar")}
                        className="font-black underline underline-offset-2 hover:text-slate-100"
                    >
                        Shop Wholesale →
                    </Link>
                </p>
                <button
                    type="button"
                    onClick={handleDismiss}
                    aria-label="Dismiss bulk ordering announcement"
                    className="p-1.5 rounded-lg hover:bg-white/15 transition-colors shrink-0"
                >
                    <X className="w-4 h-4" />
                </button>
            </div>
        </div>
    );
}
