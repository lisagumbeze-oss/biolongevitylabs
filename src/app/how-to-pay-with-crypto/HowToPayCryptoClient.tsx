"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  ExternalLink,
  Mail,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import { CRYPTO_DISCOUNT_PERCENT, CRYPTO_WALLETS } from "@/config/payments";
import { SITE_HOST } from "@/lib/site";

type ProviderKey = "moonpay" | "bitcoincom" | "coinbase";

interface CryptoProviderGuide {
  id: ProviderKey;
  optionLabel: string;
  name: string;
  tagline: string;
  url: string;
  urlLabel: string;
  bestFor: string;
  steps: string[];
}

const SUPPORT_EMAIL = "support@biolongevitylabss.com";

const ACCEPTED_COINS_SLASH = CRYPTO_WALLETS.map((w) => w.symbol).join(" / ");
const ACCEPTED_COINS_DOT = CRYPTO_WALLETS.map((w) => w.symbol).join(" · ");

const PROVIDERS: CryptoProviderGuide[] = [
  {
    id: "moonpay",
    optionLabel: "Option #1",
    name: "MoonPay",
    tagline: "Fast card, Apple Pay & bank-to-crypto checkout in minutes.",
    url: "https://www.moonpay.com/buy",
    urlLabel: "Open MoonPay.com",
    bestFor: "Fastest for first-time buyers",
    steps: [
      `Place your order at ${SITE_HOST}/checkout and select Cryptocurrency to automatically receive ${CRYPTO_DISCOUNT_PERCENT}% OFF your product total.`,
      "Copy the exact USD/crypto amount and BioLongevity Labs wallet address displayed on your order confirmation page (and sent in your confirmation email).",
      "Visit MoonPay.com, select Bitcoin (BTC), Ethereum (ETH), or Bitcoin Cash (BCH), and enter your discounted order total in USD.",
      "Paste our BioLongevity Labs wallet address as the destination wallet (double-check every character).",
      "Complete quick verification and pay with your debit/credit card, Apple Pay, or bank transfer.",
      `Once MoonPay shows the status as "Completed", click "I Have Paid" on your confirmation page and email a screenshot with your order number (#ORD-...) to ${SUPPORT_EMAIL}.`,
    ],
  },
  {
    id: "bitcoincom",
    optionLabel: "Option #2",
    name: "buy.bitcoin.com",
    tagline: "Simple direct Bitcoin & Bitcoin Cash purchases sent straight to our wallet.",
    url: "https://buy.bitcoin.com/",
    urlLabel: "Open buy.bitcoin.com",
    bestFor: "Direct BTC / BCH transfers",
    steps: [
      `Complete checkout on ${SITE_HOST} selecting Cryptocurrency (${CRYPTO_DISCOUNT_PERCENT}% discount applied automatically to your product total).`,
      "Note your unique order ID (#ORD-...) and copy our receiving wallet address from the order confirmation screen or confirmation email.",
      "Go to buy.bitcoin.com, choose your cryptocurrency (BTC, ETH, or BCH), and enter your discounted order total in USD.",
      "Enter our BioLongevity Labs wallet address as the receiving address.",
      "Follow the on-screen payment prompts to confirm your purchase.",
      `When the transaction status shows "Completed", click "I Have Paid" and email us a screenshot along with your order number (#ORD-...) at ${SUPPORT_EMAIL}.`,
    ],
  },
  {
    id: "coinbase",
    optionLabel: "Option #3",
    name: "Coinbase.com",
    tagline: "Trusted US exchange for instant crypto purchases and wallet transfers.",
    url: "https://www.coinbase.com/",
    urlLabel: "Open Coinbase.com",
    bestFor: "Existing crypto wallet users",
    steps: [
      `Place your order at ${SITE_HOST}/checkout and select Cryptocurrency to lock in your automatic ${CRYPTO_DISCOUNT_PERCENT}% OFF product discount.`,
      "Sign in to your Coinbase account (or create one) and purchase BTC, ETH, or BCH for your discounted USD order amount.",
      'Select "Send & Receive" → "Send" in Coinbase.',
      "Paste the exact BioLongevity Labs wallet address shown on your order confirmation page and enter the quoted crypto amount.",
      'Review the network fee and click "Send Now" to broadcast the transaction (include your #ORD-... number in the memo if supported).',
      `Take a screenshot once the transfer is marked "Completed" and email it to ${SUPPORT_EMAIL} with your order number for prompt dispatch.`,
    ],
  },
];

export default function HowToPayCryptoClient() {
  const [activeProvider, setActiveProvider] = useState<ProviderKey>("moonpay");
  const currentGuide =
    PROVIDERS.find((p) => p.id === activeProvider) ?? PROVIDERS[0];

  const mailtoScreenshotHref = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
    "Crypto Payment Screenshot — BioLongevity Labs"
  )}&body=${encodeURIComponent(
    "Hi BioLongevity Labs Support,\n\nI have completed my cryptocurrency payment. Attached is my screenshot showing the status as Completed.\n\nOrder ID: #ORD-\n"
  )}`;

  return (
    <div className="bg-white">
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 lg:py-16">
        {/* Hero Banner */}
        <section className="rounded-3xl border border-slate-200 bg-gradient-to-br from-slate-50 via-white to-primary/5 p-6 shadow-sm sm:p-10">
          {CRYPTO_DISCOUNT_PERCENT > 0 && (
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1 text-[11px] font-black tracking-wider text-emerald-800 uppercase">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Automatic {CRYPTO_DISCOUNT_PERCENT}% OFF · No Coupon Code Needed
              </span>
            </div>
          )}

          <h1 className="mt-4 text-3xl leading-tight font-black tracking-tight text-slate-900 sm:text-5xl">
            How to Buy &amp; Pay with{" "}
            <span className="text-primary">Crypto</span>
            {CRYPTO_DISCOUNT_PERCENT > 0 && (
              <> (Save {CRYPTO_DISCOUNT_PERCENT}%)</>
            )}
          </h1>

          <p className="mt-3 max-w-2xl text-sm leading-relaxed font-medium text-slate-600 sm:text-base">
            Paying with Cryptocurrency (
            <strong className="text-slate-900">{ACCEPTED_COINS_SLASH}</strong>)
            on <strong className="text-slate-900">BioLongevity Labs</strong>{" "}
            automatically deducts{" "}
            <strong className="text-emerald-700">
              {CRYPTO_DISCOUNT_PERCENT}% off your product total in USD
            </strong>{" "}
            at checkout (shipping excluded). Don&apos;t have crypto yet? Follow
            one of our 3 easy payment options below.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              href="/shop"
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-primary px-6 text-sm font-bold text-white shadow-lg shadow-primary/20 transition-all hover:bg-primary/90"
            >
              <span>Shop &amp; Save {CRYPTO_DISCOUNT_PERCENT}%</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/support"
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-sm font-bold text-slate-800 shadow-xs transition-all hover:border-primary/40 hover:text-primary"
            >
              <MessageSquare className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Need Help? Contact Support</span>
            </Link>
          </div>
        </section>

        {/* 3 Payment Option Selector Cards */}
        <section className="mt-10">
          <p className="text-xs font-black tracking-widest text-primary uppercase">
            Payment Instructions — Choose Your Provider
          </p>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            {PROVIDERS.map((provider) => {
              const selected = provider.id === activeProvider;
              return (
                <button
                  key={provider.id}
                  type="button"
                  onClick={() => setActiveProvider(provider.id)}
                  className={`flex cursor-pointer flex-col justify-between rounded-2xl border p-5 text-left transition-all ${
                    selected
                      ? "border-primary bg-primary/5 shadow-sm ring-1 ring-primary/25"
                      : "border-slate-200 bg-slate-50/70 hover:border-primary/40 hover:bg-white"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-black text-primary">
                        {provider.optionLabel}
                      </span>
                      <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-slate-600 ring-1 ring-slate-200">
                        {provider.bestFor}
                      </span>
                    </div>
                    <h2 className="mt-2 text-xl font-black tracking-tight text-slate-900">
                      {provider.name}
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed font-medium text-slate-600">
                      {provider.tagline}
                    </p>
                  </div>

                  <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-primary">
                    {selected
                      ? "Viewing Instructions"
                      : "View Step-by-Step Guide →"}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Active Step-by-Step Guide Card */}
        <section className="mt-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3.5">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Wallet className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="font-mono text-xs font-black text-primary uppercase">
                  {currentGuide.optionLabel} · Step-by-Step
                </p>
                <h2 className="text-2xl font-black tracking-tight text-slate-900">
                  How to Pay with {currentGuide.name}
                </h2>
              </div>
            </div>

            <a
              href={currentGuide.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-4 text-xs font-bold text-primary transition-colors hover:bg-primary hover:text-white"
            >
              <span>{currentGuide.urlLabel}</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>

          <ol className="mt-6 space-y-4">
            {currentGuide.steps.map((stepText, idx) => (
              <li
                key={stepText}
                className="flex items-start gap-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary font-mono text-xs font-black text-white shadow-xs shadow-primary/30">
                  {idx + 1}
                </span>
                <p className="pt-0.5 text-sm leading-relaxed font-medium text-slate-700">
                  {stepText}
                </p>
              </li>
            ))}
          </ol>
        </section>

        {/* Important Screenshot Notice */}
        <section className="mt-8 rounded-3xl border border-emerald-200 bg-emerald-50/70 p-6 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <div className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-emerald-700 shadow-xs ring-1 ring-emerald-200">
                <Camera className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-black tracking-wider text-emerald-800 uppercase">
                  Important Final Step
                </p>
                <h2 className="mt-1 text-xl font-black tracking-tight text-slate-900">
                  Send Your Screenshot Once &ldquo;Completed&rdquo;
                </h2>
                <p className="mt-1.5 max-w-xl text-sm leading-relaxed font-medium text-slate-600">
                  After payment is made, click{" "}
                  <strong className="text-slate-900">&ldquo;I Have Paid&rdquo;</strong>{" "}
                  on your order confirmation screen and email us a screenshot
                  once the status shows{" "}
                  <strong className="text-slate-900">&ldquo;Completed&rdquo;</strong>{" "}
                  along with your order ID (
                  <code className="rounded bg-white px-1.5 py-0.5 font-mono text-xs font-bold text-slate-800 ring-1 ring-emerald-200">
                    #ORD-...
                  </code>
                  ) to{" "}
                  <a
                    href={`mailto:${SUPPORT_EMAIL}`}
                    className="font-bold text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
                  >
                    {SUPPORT_EMAIL}
                  </a>{" "}
                  for immediate verification and dispatch.
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap gap-2.5">
              <a
                href={mailtoScreenshotHref}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-700 px-5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-emerald-800"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                <span>Email Screenshot</span>
              </a>
              <Link
                href="/support"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-emerald-300 bg-white px-5 text-xs font-bold text-emerald-900 transition-colors hover:bg-emerald-100"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>Contact Support</span>
              </Link>
            </div>
          </div>
        </section>

        {/* Trust strip */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-6 text-xs font-semibold text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
            Automatic {CRYPTO_DISCOUNT_PERCENT}% OFF Product Total
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
            {ACCEPTED_COINS_DOT} Accepted
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
            Instant Email Updates on Payment &amp; Dispatch
          </span>
        </div>
      </div>
    </div>
  );
}
