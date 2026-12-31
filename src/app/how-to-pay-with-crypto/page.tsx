import type { Metadata } from "next";
import { CRYPTO_DISCOUNT_PERCENT } from "@/config/payments";
import { buildPageMetadata } from "@/lib/seo";
import HowToPayCryptoClient from "./HowToPayCryptoClient";

export const metadata: Metadata = buildPageMetadata({
  title: `How to Buy & Pay with Crypto (Save ${CRYPTO_DISCOUNT_PERCENT}%)`,
  description: `Step-by-step guide to buying and paying with Bitcoin (BTC), Ethereum (ETH), or Bitcoin Cash (BCH) on BioLongevity Labs using MoonPay, buy.bitcoin.com, or Coinbase and saving ${CRYPTO_DISCOUNT_PERCENT}% automatically at checkout.`,
  path: "/how-to-pay-with-crypto",
});

export default function HowToPayWithCryptoPage() {
  return <HowToPayCryptoClient />;
}
