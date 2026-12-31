"use client";

import React from "react";
import {
  buildContactHref,
  contactChannelsConfig,
  getAccessibleChannelLabel,
  getEnabledChannels,
  type ContactChannel,
  type ContactLocation,
  type ContactUrlParams,
} from "@/lib/contact-channels";
import { trackContactClick } from "@/lib/analytics";

export interface ContactChannelIconsProps {
  location: ContactLocation;
  params: ContactUrlParams;
  productName?: string;
  productId?: string;
  category?: string;
  pageType?: string;
  variant?: "card" | "pdp" | "footer" | "buttons" | "compact";
  caption?: string;
  darkSurface?: boolean;
  className?: string;
}

function getBrandColors(channel: ContactChannel, darkSurface = false): string {
  const style = contactChannelsConfig.iconStyle;
  if (style === "mono") {
    return darkSurface
      ? "bg-white/10 text-white hover:bg-white/20 border border-white/15"
      : "bg-slate-900 text-white hover:bg-slate-700";
  }
  if (style === "themed") {
    return "bg-primary text-white hover:bg-sky-600";
  }
  // Default: "brand" — official WhatsApp green and Telegram blue with contrasting white glyph
  if (channel === "whatsapp") {
    return "bg-[#25D366] text-white hover:bg-[#1ebe5d]";
  }
  return "bg-[#229ED9] text-white hover:bg-[#1b8cc2]";
}

export default function ContactChannelIcons({
  location,
  params,
  productName,
  productId,
  category,
  pageType,
  variant = "compact",
  caption,
  darkSurface = false,
  className = "",
}: ContactChannelIconsProps) {
  const channels = getEnabledChannels();
  if (!contactChannelsConfig.enabled || channels.length === 0) {
    return null;
  }

  const handleClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    channel: ContactChannel
  ) => {
    // Prevent card <Link> wrappers from intercepting clicks
    e.stopPropagation();
    trackContactClick({
      channel,
      location,
      productId: productId || params.productId,
      category: category || params.category,
      pageType: pageType || params.ctx || "general",
    });
  };

  if (variant === "buttons") {
    return (
      <div className={`flex flex-wrap items-center gap-3 ${className}`}>
        {channels.map((channel) => {
          const href = buildContactHref(channel, params);
          const label = getAccessibleChannelLabel(channel, productName);
          const text =
            channel === "whatsapp" ? "Chat on WhatsApp" : "Message on Telegram";
          return (
            <a
              key={channel}
              href={href}
              target="_blank"
              rel="noopener noreferrer nofollow"
              aria-label={label}
              title={label}
              onClick={(e) => handleClick(e, channel)}
              className={`inline-flex items-center justify-center gap-2.5 min-h-[44px] px-5 py-3 rounded-2xl text-xs font-black uppercase tracking-wider shadow-sm transition-transform duration-150 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${getBrandColors(
                channel,
                darkSurface
              )}`}
            >
              <svg className="w-5 h-5 shrink-0" aria-hidden="true">
                <use href={`#icon-${channel}`} />
              </svg>
              <span>{text}</span>
            </a>
          );
        })}
      </div>
    );
  }

  if (variant === "card") {
    return (
      <div
        className={`flex items-center justify-between gap-2 min-h-[44px] ${className}`}
        onClick={(e) => e.stopPropagation()}
      >
        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
          {caption || "Ask about item"}
        </span>
        <div className="flex items-center gap-1">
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
                onClick={(e) => handleClick(e, channel)}
                className="inline-flex items-center justify-center w-11 h-11 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 group/ci"
              >
                <span
                  className={`inline-flex items-center justify-center w-9 h-9 rounded-full shadow-sm transition-transform duration-150 group-hover/ci:-translate-y-0.5 motion-reduce:transition-none motion-reduce:group-hover/ci:translate-y-0 ${getBrandColors(
                    channel,
                    darkSurface
                  )}`}
                >
                  <svg className="w-5 h-5" aria-hidden="true">
                    <use href={`#icon-${channel}`} />
                  </svg>
                </span>
              </a>
            );
          })}
        </div>
      </div>
    );
  }

  if (variant === "pdp") {
    return (
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/50 px-4 py-2.5 min-h-[56px] ${className}`}
      >
        <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
          {caption || "Ask about this product"}
        </span>
        <div className="flex items-center gap-2">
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
                onClick={(e) => handleClick(e, channel)}
                className={`inline-flex items-center justify-center w-11 h-11 rounded-full shadow-sm transition-transform duration-150 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${getBrandColors(
                  channel,
                  darkSurface
                )}`}
              >
                <svg className="w-5 h-5" aria-hidden="true">
                  <use href={`#icon-${channel}`} />
                </svg>
              </a>
            );
          })}
        </div>
      </div>
    );
  }

  if (variant === "footer") {
    return (
      <>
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
              onClick={(e) => handleClick(e, channel)}
              className={`w-10 h-10 rounded-full flex items-center justify-center shadow-sm transition-transform duration-150 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${getBrandColors(
                channel,
                darkSurface
              )}`}
            >
              <svg className="w-5 h-5" aria-hidden="true">
                <use href={`#icon-${channel}`} />
              </svg>
            </a>
          );
        })}
      </>
    );
  }

  // Default "compact" (used in cart, wholesale summary, order confirmation, 404, empty search)
  return (
    <div className={`flex flex-wrap items-center gap-3 ${className}`}>
      {caption && (
        <span
          className={`text-xs font-bold ${
            darkSurface ? "text-slate-300" : "text-slate-600 dark:text-slate-300"
          }`}
        >
          {caption}
        </span>
      )}
      <div className="flex items-center gap-2">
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
              onClick={(e) => handleClick(e, channel)}
              className={`inline-flex items-center justify-center w-11 h-11 rounded-full shadow-sm transition-transform duration-150 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${getBrandColors(
                channel,
                darkSurface
              )}`}
            >
              <svg className="w-5 h-5" aria-hidden="true">
                <use href={`#icon-${channel}`} />
              </svg>
            </a>
          );
        })}
      </div>
    </div>
  );
}
