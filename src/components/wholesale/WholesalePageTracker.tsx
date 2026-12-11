"use client";

import { useEffect } from "react";
import { trackWholesalePageView } from "@/lib/analytics";

export default function WholesalePageTracker() {
    useEffect(() => {
        trackWholesalePageView();
    }, []);
    return null;
}
