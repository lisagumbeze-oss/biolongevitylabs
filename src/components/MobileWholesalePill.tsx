"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Layers } from "lucide-react";
import { useSettings } from "@/store/useSettings";
import { getWholesaleConfig } from "@/lib/wholesale";
import { trackWholesaleNavClick } from "@/lib/analytics";

export default function MobileWholesalePill() {
    const pathname = usePathname();
    const settings = useSettings((state) => state.settings);
    const wholesaleConfig = getWholesaleConfig(settings);

    const isKeyShoppingPage =
        pathname === "/" ||
        pathname === "/shop" ||
        pathname?.startsWith("/shop/");

    if (!wholesaleConfig.enabled || !isKeyShoppingPage) return null;

    const maxDiscount = wholesaleConfig.tiers.length
        ? Math.max(...wholesaleConfig.tiers.map((t) => t.discountPercent))
        : 15;

    return (
        <Link
            href="/wholesale"
            onClick={() => trackWholesaleNavClick("mobile_floating_pill")}
            className="md:hidden fixed bottom-24 left-[76px] z-40 inline-flex items-center gap-2 rounded-full bg-slate-900/95 text-white px-4 py-2.5 text-xs font-black uppercase tracking-wider shadow-xl border border-white/10 backdrop-blur-md min-h-[44px]"
        >
            <Layers className="w-3.5 h-3.5 text-primary" />
            Bulk · -{maxDiscount}%
        </Link>
    );
}
