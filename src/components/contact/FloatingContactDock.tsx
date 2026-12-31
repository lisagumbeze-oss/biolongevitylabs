"use client";

import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { usePathname } from "next/navigation";
import { ChevronUp } from "lucide-react";
import {
  buildContactHref,
  contactChannelsConfig,
  getAccessibleChannelLabel,
  getEnabledChannels,
  isPathExcluded,
  type ContactChannel,
  type ContactUrlParams,
} from "@/lib/contact-channels";
import { useContactContext } from "@/store/useContactContext";
import { useCart } from "@/store/useCart";
import { trackContactClick } from "@/lib/analytics";

function getDockButtonColor(channel: ContactChannel): string {
  const style = contactChannelsConfig.iconStyle;
  if (style === "mono") {
    return "bg-slate-900 text-white hover:bg-slate-700";
  }
  if (style === "themed") {
    return "bg-primary text-white hover:bg-sky-600";
  }
  if (channel === "whatsapp") {
    return "bg-[#25D366] text-white hover:bg-[#1ebe5d]";
  }
  return "bg-[#229ED9] text-white hover:bg-[#1b8cc2]";
}

export default function FloatingContactDock() {
  const pathname = usePathname() || "/";
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [pageTitle, setPageTitle] = useState("");

  const activeProduct = useContactContext((s) => s.activeProduct);
  const activeWholesale = useContactContext((s) => s.activeWholesale);
  const activeOrderToken = useContactContext((s) => s.activeOrderToken);
  const overlayCount = useContactContext((s) => s.overlayCount);
  const isCartOpen = useCart((s) => s.isCartOpen);
  const cartItems = useCart((s) => s.items);

  const excluded =
    !contactChannelsConfig.enabled || isPathExcluded(pathname);
  const channels = getEnabledChannels();
  const hasOverlayOpen = overlayCount > 0 || isCartOpen;

  // Capture current page title for general context messages
  useEffect(() => {
    if (excluded || typeof document === "undefined") return;
    setPageTitle(document.title.replace(/\s*\|\s*BioLongevity Labs.*$/i, "").trim());
  }, [pathname, excluded]);

  // IntersectionObserver on a top sentinel (no scroll listener)
  useEffect(() => {
    if (excluded || !contactChannelsConfig.dock.backToTop) return;
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setShowBackToTop(!entry.isIntersecting);
        }
      },
      { threshold: 0 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [excluded]);

  const handleBackToTop = useCallback(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    window.scrollTo({
      top: 0,
      behavior: prefersReduced ? "instant" : "smooth",
    });

    // Move keyboard focus sensibly to top of main content
    const main = document.querySelector("main");
    if (main instanceof HTMLElement) {
      if (!main.hasAttribute("tabindex")) {
        main.setAttribute("tabindex", "-1");
      }
      main.focus({ preventScroll: true });
    }
  }, []);

  const { params, productName, productId, category, pageType } = useMemo<{
    params: ContactUrlParams;
    productName?: string;
    productId?: string;
    category?: string;
    pageType: string;
  }>(() => {
    if (pathname.startsWith("/product/") && activeProduct) {
      return {
        params: {
          ctx: "product",
          productId: activeProduct.productId,
          variant: activeProduct.variant,
          qty: activeProduct.qty,
        },
        productName: activeProduct.productName,
        productId: activeProduct.productId,
        category: activeProduct.category,
        pageType: "product",
      };
    }

    if (pathname === "/cart") {
      return {
        params: {
          ctx: "cart",
          items: cartItems.map((i) => ({ id: i.id, qty: i.quantity })),
          page: pathname,
          title: "Shopping Cart",
        },
        pageType: "cart",
      };
    }

    if (pathname === "/wholesale") {
      return {
        params: {
          ctx: "wholesale",
          items: activeWholesale?.items,
          category: activeWholesale?.category,
          page: pathname,
          title: "Wholesale & Bulk Ordering",
        },
        category: activeWholesale?.category,
        pageType: "wholesale",
      };
    }

    if (pathname === "/order-confirmation" && activeOrderToken) {
      return {
        params: {
          ctx: "order",
          orderToken: activeOrderToken,
          page: pathname,
          title: "Order Confirmation",
        },
        pageType: "order",
      };
    }

    return {
      params: {
        ctx: "general",
        page: pathname,
        title: pageTitle || "BioLongevity Labs",
      },
      pageType: pathname === "/" ? "home" : "general",
    };
  }, [pathname, activeProduct, activeWholesale, activeOrderToken, cartItems, pageTitle]);

  if (excluded || (channels.length === 0 && !contactChannelsConfig.dock.backToTop)) {
    return null;
  }

  const side = contactChannelsConfig.dock.side === "right" ? "right" : "left";
  const sentinelHeight = contactChannelsConfig.dock.showAfterScrollPx || 300;

  return (
    <>
      {/* Top sentinel observed by IntersectionObserver to toggle Back to top without scroll listeners */}
      {contactChannelsConfig.dock.backToTop && (
        <div
          ref={sentinelRef}
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 w-px"
          style={{ height: `${sentinelHeight}px` }}
        />
      )}

      <aside
        aria-label="Chat with us and back to top"
        aria-hidden={hasOverlayOpen || undefined}
        className={`fixed z-[45] flex flex-col items-center gap-2.5 transition-opacity duration-200 motion-reduce:transition-none ${
          hasOverlayOpen
            ? "opacity-0 pointer-events-none"
            : "opacity-100 pointer-events-auto"
        }`}
        style={{
          [side]: "var(--floating-dock-side-offset, 16px)",
          bottom:
            "calc(var(--floating-bottom-offset, 20px) + env(safe-area-inset-bottom, 0px))",
        }}
      >
        {channels.map((channel) => {
          const href = buildContactHref(channel, params);
          const label = getAccessibleChannelLabel(channel, productName);
          return (
            <a
              key={channel}
              href={href}
              target="_blank"
              rel="noopener noreferrer nofollow"
              aria-label={label}
              title={label}
              tabIndex={hasOverlayOpen ? -1 : 0}
              onClick={() =>
                trackContactClick({
                  channel,
                  location: "dock",
                  productId,
                  category,
                  pageType,
                })
              }
              className={`inline-flex items-center justify-center w-12 h-12 rounded-full shadow-lg shadow-slate-900/15 transition-transform duration-150 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${getDockButtonColor(
                channel
              )}`}
            >
              <svg className="w-6 h-6" aria-hidden="true">
                <use href={`#icon-${channel}`} />
              </svg>
            </a>
          );
        })}

        {/* Reserved slot for Back to top so dock never jumps when it appears/disappears */}
        {contactChannelsConfig.dock.backToTop && (
          <div className="w-12 h-12 flex items-center justify-center">
            <button
              type="button"
              onClick={handleBackToTop}
              aria-label="Back to top"
              title="Back to top"
              tabIndex={showBackToTop && !hasOverlayOpen ? 0 : -1}
              aria-hidden={!showBackToTop || hasOverlayOpen || undefined}
              className={`inline-flex items-center justify-center w-12 h-12 rounded-full bg-slate-900 dark:bg-slate-800 text-white border border-white/15 shadow-lg shadow-slate-900/20 hover:bg-primary transition-all duration-200 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${
                showBackToTop
                  ? "opacity-100 pointer-events-auto scale-100"
                  : "opacity-0 pointer-events-none scale-90"
              }`}
            >
              <ChevronUp className="w-5 h-5" strokeWidth={2.5} />
            </button>
          </div>
        )}
      </aside>
    </>
  );
}
