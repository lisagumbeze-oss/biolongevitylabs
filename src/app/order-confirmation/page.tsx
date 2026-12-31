"use client";

import React, { useEffect, useState, Suspense } from "react";
import { CheckCircle2, ArrowRight, ShoppingBag, Mail, ExternalLink, Copy, Check, Wallet, Info } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCart } from "@/store/useCart";
import { trackPurchaseFromSession } from "@/lib/analytics";
import { CRYPTO_PAYMENT_LABEL, CRYPTO_WALLETS, CRYPTO_DISCOUNT_PERCENT } from "@/config/payments";
import type { CryptoQuote } from "@/lib/crypto-quotes";
import ContactChannelIcons from "@/components/contact/ContactChannelIcons";
import { useContactContext } from "@/store/useContactContext";

interface OrderPaymentInfo {
    paymentMethod: string;
    paymentType?: string;
    walletAddress?: string;
    wholesaleSavings?: number;
    total: string;
    cryptoQuotes?: CryptoQuote[];
}

function OrderConfirmationContent() {
    const { clearCart } = useCart();
    const searchParams = useSearchParams();
    const [orderId, setOrderId] = useState("");
    const [paymentInfo, setPaymentInfo] = useState<OrderPaymentInfo | null>(null);
    const [copiedId, setCopiedId] = useState<string | null>(null);
    const [paymentSubmitted, setPaymentSubmitted] = useState(false);
    const [submittingPayment, setSubmittingPayment] = useState(false);
    const [cryptoQuotes, setCryptoQuotes] = useState<CryptoQuote[] | null>(null);
    const [quotesLoading, setQuotesLoading] = useState(false);
    const [quotesError, setQuotesError] = useState(false);
    const [quoteAttempt, setQuoteAttempt] = useState(0);
    const [orderToken, setOrderToken] = useState<string | null>(null);

    useEffect(() => {
        if (!orderId) return;
        let cancelled = false;
        fetch(`/api/contact/order-token?id=${encodeURIComponent(orderId.replace(/^#/, ""))}`)
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (!cancelled && data?.token) {
                    setOrderToken(data.token);
                    useContactContext.getState().setActiveOrderToken(data.token);
                }
            })
            .catch(() => {
                // fallback to general contact link if token request fails
            });
        return () => {
            cancelled = true;
            useContactContext.getState().setActiveOrderToken(null);
        };
    }, [orderId]);

    useEffect(() => {
        clearCart();
    }, [clearCart]);

    useEffect(() => {
        const id = searchParams.get("id");
        if (id) {
            setOrderId(id);
            trackPurchaseFromSession(id);

            try {
                const stored = sessionStorage.getItem(`order_payment_${id}`);
                if (stored) {
                    setPaymentInfo(JSON.parse(stored));
                }
            } catch {
                // ignore parse errors
            }
        } else {
            const randomId = Math.floor(100000000 + Math.random() * 900000000);
            setOrderId(`#ORD-${randomId}`);
        }
    }, [searchParams]);

    const isCryptoPayment = paymentInfo?.paymentType === "crypto"
        || /crypto|bitcoin/i.test(paymentInfo?.paymentMethod || "");

    useEffect(() => {
        if (!isCryptoPayment || !paymentInfo?.total) return;

        if (paymentInfo.cryptoQuotes?.length) {
            setCryptoQuotes(paymentInfo.cryptoQuotes);
            setQuotesLoading(false);
            setQuotesError(false);
            return;
        }

        const usd = Number(paymentInfo.total);
        if (!Number.isFinite(usd) || usd <= 0) return;

        let cancelled = false;
        setQuotesLoading(true);
        setQuotesError(false);

        fetch(`/api/crypto-quotes?usd=${encodeURIComponent(usd.toFixed(2))}`)
            .then(async (res) => {
                if (!res.ok) throw new Error("quote failed");
                return res.json();
            })
            .then((data) => {
                if (!cancelled) setCryptoQuotes(data.quotes);
            })
            .catch(() => {
                if (!cancelled) {
                    setCryptoQuotes(null);
                    setQuotesError(true);
                }
            })
            .finally(() => {
                if (!cancelled) setQuotesLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [isCryptoPayment, paymentInfo, quoteAttempt]);

    const handleCopyAddress = async (id: string, address: string) => {
        try {
            await navigator.clipboard.writeText(address);
            setCopiedId(id);
            setTimeout(() => setCopiedId(null), 2000);
        } catch {
            // address remains selectable in the panel
        }
    };

    const handlePaymentSubmitted = async () => {
        if (!orderId || submittingPayment || paymentSubmitted) return;

        setSubmittingPayment(true);
        try {
            const res = await fetch("/api/orders", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    id: orderId,
                    status: "Pending Payments",
                    payment_status: "PENDING",
                }),
            });

            if (!res.ok) {
                throw new Error("Failed to notify payment");
            }

            setPaymentSubmitted(true);
        } catch {
            alert("Could not submit payment notification. Please contact support with your order ID.");
        } finally {
            setSubmittingPayment(false);
        }
    };

    return (
        <div className="min-h-[80vh] flex items-center justify-center p-4 bg-background transition-colors">
            <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl overflow-hidden border border-slate-100 dark:border-slate-800 animate-in fade-in zoom-in duration-500">
                <div className="h-2 w-full bg-primary shadow-[0_0_15px_rgba(19,127,236,0.4)]"></div>

                <div className="flex flex-col items-center px-8 py-12 md:py-16 text-center">
                    <div className="mb-8 relative">
                        <div className="absolute inset-0 bg-green-500/20 blur-2xl rounded-full"></div>
                        <div className="relative flex items-center justify-center w-24 h-24 rounded-full bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400">
                            <CheckCircle2 className="w-12 h-12" />
                        </div>
                    </div>

                    <h1 className="text-3xl md:text-4xl font-black text-slate-900 dark:text-white mb-3 tracking-tight">
                        Order Successfully Placed!
                    </h1>

                    <div className="mb-8 inline-flex items-center gap-2 px-4 py-2 bg-slate-50 dark:bg-slate-800 rounded-full border border-slate-100 dark:border-slate-700">
                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Order ID</span>
                        <span className="text-sm font-black text-primary">{orderId}</span>
                    </div>

                    {paymentInfo?.wholesaleSavings && paymentInfo.wholesaleSavings > 0 ? (
                        <div className="mb-8 w-full max-w-lg rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-3.5 text-sm font-bold text-emerald-800">
                            Bulk Volume Discount Applied: You saved ${paymentInfo.wholesaleSavings.toFixed(2)} on this order.
                        </div>
                    ) : null}

                    {isCryptoPayment && (
                        <div className="w-full max-w-lg mb-8 text-left border-2 border-primary rounded-2xl overflow-hidden bg-primary/5 animate-in slide-in-from-top-2 duration-500">
                            <div className="flex items-center gap-3 px-5 py-4">
                                <div className="w-5 h-5 rounded-full border-[5px] border-primary bg-white shrink-0" />
                                <span className="font-bold text-slate-900 dark:text-white">{CRYPTO_PAYMENT_LABEL}</span>
                            </div>
                            <div className="px-5 pb-5">
                                <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-primary/10 shadow-inner">
                                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
                                        A {CRYPTO_DISCOUNT_PERCENT}% cryptocurrency discount is included in this total. Send the exact amount shown for one currency. Each amount equals {paymentInfo?.total ? `$${paymentInfo.total}` : "your order total"}. Include your order number in the transaction memo if your wallet supports it.
                                    </p>
                                    {quotesLoading && (
                                        <p className="mt-3 text-xs font-bold uppercase tracking-widest text-slate-400">Calculating exact amounts...</p>
                                    )}
                                    {quotesError && (
                                        <button
                                            type="button"
                                            onClick={() => setQuoteAttempt((attempt) => attempt + 1)}
                                            className="mt-3 text-xs font-bold text-primary hover:text-primary/80"
                                        >
                                            Couldn&apos;t calculate amounts. Try again.
                                        </button>
                                    )}
                                    <div className="mt-4 space-y-3">
                                        {CRYPTO_WALLETS.map((wallet) => (
                                            <div key={wallet.id} className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
                                                <div className="flex items-center gap-2 mb-3">
                                                    <Wallet className="w-3.5 h-3.5 text-slate-400" />
                                                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                                        {wallet.name} ({wallet.symbol})
                                                    </p>
                                                </div>
                                                {(() => {
                                                    const quote = cryptoQuotes?.find((item) => item.id === wallet.id);
                                                    if (!quote) return null;
                                                    return (
                                                        <div className="mb-4">
                                                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Send exactly</p>
                                                            <p className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
                                                                {quote.amount} {wallet.symbol}
                                                            </p>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleCopyAddress(`${wallet.id}-amount`, quote.amount)}
                                                                className="mt-2 inline-flex items-center gap-2 text-xs font-bold text-primary hover:text-primary/80 transition-colors"
                                                            >
                                                                {copiedId === `${wallet.id}-amount` ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                                                {copiedId === `${wallet.id}-amount` ? "Amount copied!" : "Copy Amount"}
                                                            </button>
                                                        </div>
                                                    );
                                                })()}
                                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Wallet address</p>
                                                {wallet.qrSrc && (
                                                    <img
                                                        src={wallet.qrSrc}
                                                        alt={`${wallet.name} wallet QR code`}
                                                        className="w-40 h-40 mb-4 rounded-xl bg-white p-2 border border-slate-200 dark:border-slate-700"
                                                    />
                                                )}
                                                <p className="text-sm font-mono font-bold text-slate-900 dark:text-white break-all select-all text-left">
                                                    {wallet.address}
                                                </p>
                                                <button
                                                    type="button"
                                                    onClick={() => handleCopyAddress(wallet.id, wallet.address)}
                                                    className="mt-3 inline-flex items-center gap-2 text-xs font-bold text-primary hover:text-primary/80 transition-colors"
                                                >
                                                    {copiedId === wallet.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                                    {copiedId === wallet.id ? "Copied!" : "Copy Address"}
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                    <div className="flex items-center gap-2 mt-4 text-[10px] font-black text-amber-500 uppercase tracking-widest border-t border-slate-100 dark:border-slate-700 pt-3">
                                        <Info className="w-3 h-3 shrink-0" /> Note: Order processes only after manual confirmation.
                                    </div>
                                    <div className="mt-4">
                                        {paymentSubmitted ? (
                                            <div className="flex items-center justify-center gap-2 py-4 bg-emerald-50 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-400">
                                                <CheckCircle2 className="w-5 h-5" />
                                                <span className="text-sm font-black uppercase tracking-wider">Payment notification received — thank you!</span>
                                            </div>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={handlePaymentSubmitted}
                                                disabled={submittingPayment}
                                                className="w-full py-4 rounded-xl bg-primary hover:bg-primary/95 text-white font-black uppercase tracking-widest text-sm transition-all shadow-lg shadow-primary/20 active:scale-[0.98] disabled:opacity-70 disabled:cursor-not-allowed"
                                            >
                                                {submittingPayment ? "Submitting..." : "I Have Paid"}
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="max-w-md mx-auto space-y-6 mb-12 w-full">
                        <p className="text-lg text-slate-600 dark:text-slate-300 font-medium leading-relaxed">
                            Thank you for your purchase! We&apos;ve received your order and it&apos;s currently{" "}
                            <span className="text-primary font-bold italic">awaiting manual payment confirmation</span>.
                        </p>

                        {paymentInfo && !isCryptoPayment && (
                            <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-6 rounded-2xl text-left w-full">
                                <p className="text-sm font-bold text-slate-900 dark:text-white mb-1">
                                    Payment method: {paymentInfo.paymentMethod}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mb-5">
                                    Amount due: ${paymentInfo.total}
                                </p>

                                {paymentSubmitted ? (
                                    <div className="flex items-center justify-center gap-2 py-4 bg-emerald-50 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-400">
                                        <CheckCircle2 className="w-5 h-5" />
                                        <span className="text-sm font-black uppercase tracking-wider">Payment notification received — thank you!</span>
                                    </div>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={handlePaymentSubmitted}
                                        disabled={submittingPayment}
                                        className="w-full py-4 rounded-xl bg-primary hover:bg-primary/95 text-white font-black uppercase tracking-widest text-sm transition-all shadow-lg shadow-primary/20 active:scale-[0.98] disabled:opacity-70 disabled:cursor-not-allowed"
                                    >
                                        {submittingPayment ? "Submitting..." : "I Have Paid"}
                                    </button>
                                )}
                            </div>
                        )}

                        <div className="bg-primary/5 border border-primary/10 p-6 rounded-2xl text-left flex gap-4">
                            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary shrink-0">
                                <Mail className="w-5 h-5" />
                            </div>
                            <div>
                                <h2 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider mb-1">Check Your Inbox</h2>
                                <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">
                                    We sent a confirmation email with detailed instructions for your selected payment method.
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-4 w-full max-w-lg">
                        <Link
                            href="/shop"
                            className="flex-1 h-16 flex items-center justify-center rounded-2xl bg-primary hover:bg-primary/95 text-white font-black transition-all shadow-xl shadow-primary/20 hover:shadow-primary/30 active:scale-95 group uppercase tracking-widest text-sm"
                        >
                            Continue Shopping
                            <ArrowRight className="ml-2 w-5 h-5 group-hover:translate-x-1 transition-transform" />
                        </Link>
                        <Link
                            href="/support"
                            className="flex-1 h-16 flex items-center justify-center rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-black transition-all active:scale-95 uppercase tracking-widest text-sm"
                        >
                            Contact Support
                        </Link>
                    </div>

                    <div className="mt-8 pt-6 border-t border-slate-100 dark:border-slate-800 w-full max-w-lg flex justify-center">
                        <ContactChannelIcons
                            location="order"
                            variant="compact"
                            caption="Questions about your order?"
                            pageType="order"
                            params={
                                orderToken
                                    ? {
                                          ctx: "order",
                                          orderToken,
                                          page: "/order-confirmation",
                                          title: "Order Confirmation",
                                      }
                                    : {
                                          ctx: "general",
                                          page: "/order-confirmation",
                                          title: "Order Confirmation",
                                      }
                            }
                        />
                    </div>

                    <div className="mt-12 flex items-center justify-center gap-6">
                        <div className="flex flex-col items-center gap-1">
                            <ShoppingBag className="w-5 h-5 text-slate-300" />
                            <span className="text-[9px] font-black text-slate-400 uppercase tracking-tighter">Lab-Grade Purity</span>
                        </div>
                        <div className="w-px h-8 bg-slate-200 dark:bg-slate-800"></div>
                        <div className="flex flex-col items-center gap-1">
                            <ExternalLink className="w-5 h-5 text-slate-300" />
                            <span className="text-[9px] font-black text-slate-400 uppercase tracking-tighter">Tracking Provided</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default function OrderConfirmationPage() {
    return (
        <Suspense fallback={<div className="min-h-screen flex items-center justify-center font-black animate-pulse text-slate-400">Loading Order Confirmation...</div>}>
            <OrderConfirmationContent />
        </Suspense>
    );
}
