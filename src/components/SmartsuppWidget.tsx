"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

declare global {
  interface Window {
    _smartsupp: Record<string, unknown>;
    smartsupp: (...args: unknown[]) => void;
  }
}

import {
  BRAND_PRIMARY,
  SMARTSUPP_MOBILE_OFFSET_Y,
  SMARTSUPP_OFFSET_X,
} from "@/lib/brand";

/** Official Smartsupp site key — override with NEXT_PUBLIC_SMARTSUPP_KEY in .env.local */
const SMARTSUPP_KEY =
  process.env.NEXT_PUBLIC_SMARTSUPP_KEY ??
  "0bdb3fb9e0920fff6f5fa54237b5821e00ff112f";

const SMARTSUPP_BOOTSTRAP = `
var _smartsupp = _smartsupp || {};
_smartsupp.key = '${SMARTSUPP_KEY}';
_smartsupp.color = '${BRAND_PRIMARY}';
if (window.innerWidth < 768) {
  _smartsupp.offsetX = ${SMARTSUPP_OFFSET_X};
  _smartsupp.offsetY = ${SMARTSUPP_MOBILE_OFFSET_Y};
}
window.smartsupp||(function(d) {
  var s,c,o=smartsupp=function(){ o._.push(arguments)};o._=[];
  s=d.getElementsByTagName('script')[0];c=d.createElement('script');
  c.type='text/javascript';c.charset='utf-8';c.async=true;
  c.src='https://www.smartsuppchat.com/loader.js?';s.parentNode.insertBefore(c,s);
})(document);
`;

function isExcludedRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  return (
    /^\/(admin|dashboard|emails-preview)(?:\/|$)/i.test(pathname) ||
    /\/(admin|dashboard)(?:\/|$)/i.test(pathname)
  );
}

export default function SmartsuppWidget() {
  const pathname = usePathname();

  const isAdminPage = isExcludedRoute(pathname);

  const shouldLoad = !isAdminPage;

  useEffect(() => {
    if (!shouldLoad) return;

    const placeChat = () => {
      if (window.innerWidth >= 768) return;
      const bottom = `${SMARTSUPP_MOBILE_OFFSET_Y}px`;

      document.querySelectorAll<HTMLElement>("[data-smartsupp-id]").forEach((node) => {
        if (getComputedStyle(node).position !== "fixed") return;
        const height = node.getBoundingClientRect().height;
        if (height === 0 || height > 140) return;
        if (node.style.bottom === bottom) return;
        node.style.bottom = bottom;
        node.style.top = "auto";
      });
    };

    placeChat();
    const observer = new MutationObserver(placeChat);
    observer.observe(document.documentElement, { childList: true, subtree: true });
    const interval = window.setInterval(placeChat, 1000);
    const stop = window.setTimeout(() => window.clearInterval(interval), 8000);

    return () => {
      observer.disconnect();
      window.clearInterval(interval);
      window.clearTimeout(stop);
    };
  }, [shouldLoad]);

  useEffect(() => {
    if (!shouldLoad) return;

    window._smartsupp = window._smartsupp || {};
    window._smartsupp.color = BRAND_PRIMARY;

    if (window.innerWidth < 768) {
      window._smartsupp.offsetX = SMARTSUPP_OFFSET_X;
      window._smartsupp.offsetY = SMARTSUPP_MOBILE_OFFSET_Y;
    }
  }, [shouldLoad]);

  useEffect(() => {
    if (typeof document === "undefined") return;

    if (isAdminPage) {
      document.documentElement.setAttribute("data-hide-smartsupp", "true");
      if (typeof window.smartsupp === "function") {
        try {
          window.smartsupp("chat:close");
          window.smartsupp("chat:hide");
        } catch {
          /* not initialized */
        }
      }
      return;
    }

    document.documentElement.removeAttribute("data-hide-smartsupp");

    const showChat = () => {
      if (typeof window.smartsupp === "function") {
        try {
          window.smartsupp("chat:show");
        } catch {
          /* not initialized */
        }
      }
    };

    showChat();
    const interval = setInterval(showChat, 500);
    const timeout = setTimeout(() => clearInterval(interval), 3000);
    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [pathname, isAdminPage, shouldLoad]);

  if (!shouldLoad) return null;

  return (
    <>
      <Script
        id="smartsupp-live-chat"
        strategy="lazyOnload"
        dangerouslySetInnerHTML={{ __html: SMARTSUPP_BOOTSTRAP }}
      />
      <noscript>
        Powered by{" "}
        <a href="https://www.smartsupp.com" target="_blank" rel="noopener noreferrer">
          Smartsupp
        </a>
      </noscript>
    </>
  );
}
