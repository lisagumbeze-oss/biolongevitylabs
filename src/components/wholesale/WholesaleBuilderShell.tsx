"use client";

import dynamic from "next/dynamic";
import type { Product } from "@/data/products";
import type { WholesaleConfig } from "@/lib/wholesale";

const BulkOrderBuilder = dynamic(
    () => import("@/components/wholesale/BulkOrderBuilder"),
    {
        ssr: false,
        loading: () => (
            <div className="rounded-3xl border border-slate-200 bg-slate-50 p-10 text-center text-sm font-bold text-slate-500">
                Loading interactive bulk order builder...
            </div>
        ),
    }
);

export default function WholesaleBuilderShell({
    products,
    wholesaleConfig,
    currency = "USD",
}: {
    products: Product[];
    wholesaleConfig: WholesaleConfig;
    currency?: string;
}) {
    return (
        <BulkOrderBuilder
            products={products}
            wholesaleConfig={wholesaleConfig}
            currency={currency}
        />
    );
}
