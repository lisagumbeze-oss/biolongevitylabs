import { NextResponse } from 'next/server';
import React from 'react';
export const dynamic = 'force-dynamic';
import fs from 'fs';
import path from 'path';
import { supabase } from '@/lib/supabase';
import { sendEmail, sendEmailToBoth, isEmailConfigured } from '@/lib/mail';
import OrderReceiptEmail from '@/components/emails/OrderReceiptEmail';
import AdminOrderNotificationEmail from '@/components/emails/AdminOrderNotificationEmail';
import PaymentReceivedEmail1 from '@/components/emails/PaymentReceivedEmail1';
import OrderCancellationEmail from '@/components/emails/OrderCancellationEmail';
import OrderShippedEmail from '@/components/emails/OrderShippedEmail';
import SubmissionReceivedEmail from '@/components/emails/SubmissionReceivedEmail';
import { SITE_URL } from '@/lib/site';
import { cryptoDiscountAmount, roundMoney } from '@/config/payments';
import { getCryptoQuotes, type CryptoQuote } from '@/lib/crypto-quotes';
import { getAllProducts } from '@/lib/catalog-product';
import { getServerStoreSettings } from '@/lib/wholesale-server';
import {
    fromCents,
    getWholesaleConfig,
    priceCartLines,
    toCents,
    type CartLikeItem,
    type WholesaleProductInput,
} from '@/lib/wholesale';
import {
    findMatchingVariation,
    variableProductPriceFallback,
    variationPrice,
} from '@/lib/variation-matching';

const ORDERS_JSON = path.join(process.cwd(), 'src/data/orders.json');
const COUPONS_JSON = path.join(process.cwd(), 'src/data/coupons.json');

function readOrdersLocal() {
    if (!fs.existsSync(ORDERS_JSON)) return [];
    const content = fs.readFileSync(ORDERS_JSON, 'utf-8');
    return JSON.parse(content);
}

function writeOrdersLocal(orders: unknown[]) {
    fs.writeFileSync(ORDERS_JSON, JSON.stringify(orders, null, 4));
}

async function lookupCoupon(code?: string) {
    if (!code) return null;
    const normalized = String(code).trim().toUpperCase();
    if (!normalized) return null;

    if (supabase) {
        try {
            const { data } = await supabase
                .from('coupons')
                .select('*')
                .ilike('code', normalized)
                .single();
            if (data) {
                return {
                    code: data.code,
                    type: data.discount_type as 'percentage' | 'fixed_amount',
                    value: Number(data.discount_value ?? 0),
                    minCartAmount: Number(data.min_amount ?? 0),
                    active: data.is_active ?? true,
                };
            }
        } catch {
            // Fall through to local lookup
        }
    }

    if (fs.existsSync(COUPONS_JSON)) {
        try {
            const list = JSON.parse(fs.readFileSync(COUPONS_JSON, 'utf-8'));
            const found = Array.isArray(list)
                ? list.find((c: any) => String(c.code || '').toUpperCase() === normalized)
                : null;
            if (found) {
                return {
                    code: found.code,
                    type: (found.type || found.discount_type) as 'percentage' | 'fixed_amount',
                    value: Number(found.value ?? found.discount_value ?? 0),
                    minCartAmount: Number(found.minCartAmount ?? found.min_amount ?? 0),
                    active: found.active ?? found.is_active ?? true,
                };
            }
        } catch {
            // Ignore malformed coupons.json
        }
    }
    return null;
}

async function recalculateAuthoritativeOrder(orderData: any) {
    const rawItems = Array.isArray(orderData.full_items) ? orderData.full_items : [];
    const [catalogProducts, settings] = await Promise.all([
        getAllProducts().catch(() => []),
        getServerStoreSettings(),
    ]);

    const wholesaleConfig = getWholesaleConfig(settings as any);
    const productsById: Record<string, any> = {};
    const pricingInputsById: Record<string, WholesaleProductInput> = {};

    for (const prod of catalogProducts) {
        productsById[prod.id] = prod;
        pricingInputsById[prod.id] = {
            id: prod.id,
            name: prod.name,
            price: prod.price,
            minPrice: prod.minPrice,
            maxPrice: prod.maxPrice,
            originalPrice: prod.originalPrice,
            category: prod.category,
            isSale: prod.isSale,
            stockStatus: prod.stockStatus,
        };
    }

    const authoritativeCartItems: CartLikeItem[] = [];
    const catalogMetaByIndex: Array<{ variationId?: number; baseUnitPrice: number }> = [];

    for (const raw of rawItems) {
        const productId = String(raw.product_id || raw.id || '');
        const product = productsById[productId];
        const qty = Math.max(1, Math.floor(Number(raw.quantity) || 1));

        let baseUnitPrice = Number(raw.price) || 0;
        let originalPrice = product?.originalPrice;
        let variationId: number | undefined = raw.variation_id;

        if (product) {
            if (product.isVariable && product.variations?.length) {
                const matched = findMatchingVariation(product, raw.selectedOptions || {});
                baseUnitPrice = variationPrice(matched, variableProductPriceFallback(product));
                if (matched?.originalPrice) originalPrice = matched.originalPrice;
                if (matched?.id) variationId = matched.id;
            } else {
                baseUnitPrice = Number(product.price) || baseUnitPrice;
            }
        }

        // Apply recurring subscription discount (15%) if selected
        if (raw.frequency && raw.frequency !== 'one-time') {
            baseUnitPrice = fromCents(Math.round((toCents(baseUnitPrice) * 85) / 100));
        }

        catalogMetaByIndex.push({ variationId, baseUnitPrice });
        authoritativeCartItems.push({
            id: productId || 'unknown',
            name: product?.name || raw.product_name || raw.name || 'Product',
            price: baseUnitPrice,
            quantity: qty,
            category: product?.category,
            originalPrice,
            isSale: product?.isSale,
            stockStatus: product?.stockStatus,
            selectedOptions: raw.selectedOptions,
            frequency: raw.frequency,
        });
    }

    if (!authoritativeCartItems.length) {
        return applyCryptoPricing(orderData);
    }

    const priced = priceCartLines(authoritativeCartItems, wholesaleConfig, pricingInputsById);

    const stockProblem = priced.lines.find((l) => l.pricing.exceedsStock);
    if (stockProblem) {
        throw new Error(
            `${stockProblem.item.name}: ${stockProblem.pricing.stockMessage || 'Insufficient stock'}`
        );
    }

    const updatedFullItems = rawItems.map((raw: any, idx: number) => {
        const line = priced.lines[idx];
        const meta = catalogMetaByIndex[idx];
        return {
            ...raw,
            product_id: line.item.id,
            product_name: line.item.name,
            variation_id: meta?.variationId ?? raw.variation_id,
            quantity: line.item.quantity,
            price: line.pricing.unitPrice,
            retail_unit_price: fromCents(line.pricing.baseUnitPriceCents),
            line_savings: line.pricing.savings,
            tier_snapshot: {
                tierId: line.pricing.tier?.id ?? null,
                tierLabel: line.pricing.tier?.label ?? 'Retail',
                discountPercent: line.pricing.discountPercent,
                ruleSource: line.pricing.appliedRuleSource,
                baseUnitPrice: fromCents(line.pricing.baseUnitPriceCents),
                discountedUnitPrice: line.pricing.unitPrice,
                lineSavings: line.pricing.savings,
                quantity: line.item.quantity,
                effectiveQuantity: line.pricing.effectiveQuantity,
            },
        };
    });

    const merchandiseCents = priced.subtotalCents;
    const merchandise = fromCents(merchandiseCents);
    const wholesaleSavings = priced.totalWholesaleSavings;

    // Coupon validation & stacking rule
    let couponDiscount = 0;
    const requestedCouponCode = orderData.coupon_code || orderData.applied_coupon?.code;
    if (requestedCouponCode) {
        const coupon = await lookupCoupon(requestedCouponCode);
        if (coupon && coupon.active && merchandise >= coupon.minCartAmount) {
            if (wholesaleSavings === 0 || wholesaleConfig.stackWithCoupons) {
                if (coupon.type === 'percentage') {
                    couponDiscount = fromCents(
                        Math.round((merchandiseCents * Math.max(0, Math.min(100, coupon.value))) / 100)
                    );
                } else {
                    couponDiscount = Math.min(merchandise, Math.max(0, coupon.value));
                }
            }
        }
    } else if (Number(orderData.coupon_discount) > 0 && (wholesaleSavings === 0 || wholesaleConfig.stackWithCoupons)) {
        couponDiscount = Math.min(merchandise, Math.max(0, Number(orderData.coupon_discount) || 0));
    }

    // Shipping calculation using authoritative store settings when shipping_method is present
    let shippingAmount = Math.max(0, Number(orderData.shipping_amount) || 0);
    const shippingSettings = (settings as any)?.shipping;
    if (shippingSettings) {
        const country = String(orderData.shipping_address?.country || 'USA');
        const zone = country === 'USA' ? shippingSettings.usa : shippingSettings.international;
        if (zone) {
            const standardRate = parseFloat(zone.standardRate || '15.00');
            const priorityRate = parseFloat(zone.priorityRate || '45.00');
            const freeThreshold = parseFloat(zone.freeShippingThreshold || '149.00');
            if (orderData.shipping_method === 'express') {
                shippingAmount = Number.isFinite(priorityRate) ? priorityRate : shippingAmount;
            } else if (orderData.shipping_method === 'standard') {
                shippingAmount = merchandise >= freeThreshold ? 0 : (Number.isFinite(standardRate) ? standardRate : shippingAmount);
            }
        }
    }

    const afterCoupon = roundMoney(Math.max(0, merchandise - couponDiscount));
    const cryptoDiscount = orderData.payment_type === 'crypto' ? cryptoDiscountAmount(afterCoupon) : 0;
    const grandTotal = roundMoney(afterCoupon - cryptoDiscount + shippingAmount);

    return {
        ...orderData,
        full_items: updatedFullItems,
        wholesale_savings: wholesaleSavings,
        coupon_discount: couponDiscount,
        shipping_amount: shippingAmount,
        crypto_discount: cryptoDiscount,
        total: `$${grandTotal.toFixed(2)}`,
    };
}

function applyCryptoPricing(orderData: any) {
    const items = Array.isArray(orderData.full_items) ? orderData.full_items : [];
    const merchandise = items.reduce((sum: number, item: any) => {
        return sum + (Number(item.price) || 0) * (Number(item.quantity) || 0);
    }, 0);

    if (!items.length || !Number.isFinite(merchandise) || merchandise <= 0) return orderData;

    const coupon = Math.min(merchandise, Math.max(0, Number(orderData.coupon_discount) || 0));
    const shipping = Math.max(0, Number(orderData.shipping_amount) || 0);
    const afterCoupon = roundMoney(Math.max(0, merchandise - coupon));
    const cryptoDiscount = orderData.payment_type === 'crypto' ? cryptoDiscountAmount(afterCoupon) : 0;

    return {
        ...orderData,
        crypto_discount: cryptoDiscount,
        total: `$${roundMoney(afterCoupon - cryptoDiscount + shipping).toFixed(2)}`,
    };
}

async function attachCryptoQuotes(orderData: any) {
    if (orderData.payment_type !== 'crypto') return orderData;

    const usd = parseFloat(String(orderData.total || '').replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(usd) || usd <= 0) return orderData;

    try {
        const crypto_quotes: CryptoQuote[] = await getCryptoQuotes(usd);
        return { ...orderData, crypto_quotes };
    } catch (error) {
        console.error('Failed to quote cryptocurrency amounts:', error);
        return orderData;
    }
}

interface OrderRow {
    id: string;
    order_number: string;
    created_at: string;
    customer_name: string;
    customer_email: string;
    customer_phone?: string;
    total_amount: number;
    status: string;
    shipping_address: Record<string, unknown>;
    payment_method: string;
    payment_status: string;
    order_items?: OrderItemRow[];
}

interface OrderItemRow {
    id?: string;
    order_id?: string;
    product_id: string;
    variation_id?: string;
    product_name: string;
    quantity: number;
    price: number;
}

export async function GET() {
    try {
        if (supabase) {
            const { data, error } = await supabase
                .from('orders')
                .select('*, order_items(*)')
                .order('created_at', { ascending: false }); // Most recent first as requested

            if (error) throw error;

            // Map Supabase schema back to frontend expected format
            const orders = (data as unknown as OrderRow[]).map((o: OrderRow) => ({
                id: o.order_number,
                db_id: o.id, // Internal UUID
                date: new Date(o.created_at).toISOString().split('T')[0],
                created_at: o.created_at,
                customer: o.customer_name,
                email: o.customer_email,
                phone: o.customer_phone,
                total: `$${o.total_amount.toFixed(2)}`,
                status: o.status.charAt(0).toUpperCase() + o.status.slice(1).toLowerCase(),
                items: o.order_items?.length || 0,
                full_items: o.order_items,
                shipping_address: o.shipping_address,
                payment_method: o.payment_method,
                payment_status: o.payment_status
            }));

            return NextResponse.json(orders);
        } else {
            const orders = readOrdersLocal();
            // Sort local orders as well (earliest first)
            const sortedOrders = [...orders].sort((a, b) => {
                const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
                const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
                return dateB - dateA;
            });
            return NextResponse.json(sortedOrders);
        }
    } catch (error: unknown) {
        console.error('API Error (GET Orders):', error instanceof Error ? error.message : String(error));
        return NextResponse.json({ error: 'Failed to fetch orders' }, { status: 500 });
    }
}

async function sendOrderEmails(orderData: any) {
    if (!isEmailConfigured()) {
        console.warn('RESEND_API_KEY is not set. Skipping emails.');
        return;
    }

    try {
        const totalNum = parseFloat(orderData.total.replace(/[^0-9.]/g, ''));
        const items = (orderData.full_items || orderData.items || []).map((item: any) => {
            let variationString = item.variationString || item.variation_name || '';
            
            if (!variationString && item.selectedOptions) {
                variationString = Object.entries(item.selectedOptions)
                    .map(([key, value]) => `${key}: ${value}`)
                    .join(', ');
            }

            return {
                id: item.product_id || item.id,
                name: item.name || item.product_name || 'Product',
                price: item.price || 0,
                quantity: item.quantity || 1,
                variationString
            };
        });

        const delivery = await sendEmailToBoth({
            customerEmail: orderData.email,
            customerSubject: `Order Confirmation ${orderData.id}`,
            customerReact: React.createElement(OrderReceiptEmail, {
                orderId: orderData.id,
                customerName: orderData.customer,
                customerEmail: orderData.email,
                items,
                total: totalNum,
                wholesaleSavings: Number(orderData.wholesale_savings) || 0,
                paymentMethod: orderData.payment_method || 'Manual Transfer',
                paymentWalletAddress: orderData.payment_wallet_address,
                paymentType: orderData.payment_type,
                cryptoQuotes: orderData.crypto_quotes,
            }),
            adminSubject: `New Order Received ${orderData.id}`,
            adminReact: React.createElement(AdminOrderNotificationEmail, {
                orderId: orderData.id,
                customerName: orderData.customer,
                customerEmail: orderData.email,
                items,
                total: totalNum,
                wholesaleSavings: Number(orderData.wholesale_savings) || 0,
                paymentMethod: orderData.payment_method || 'Manual Transfer',
                paymentWalletAddress: orderData.payment_wallet_address,
                paymentType: orderData.payment_type,
                cryptoQuotes: orderData.crypto_quotes,
                shippingAddress: {
                    addressLine1: orderData.shipping_address?.address || orderData.shipping_address?.street || '',
                    city: orderData.shipping_address?.city || '',
                    state: orderData.shipping_address?.state || '',
                    zipCode: orderData.shipping_address?.zipCode || orderData.shipping_address?.zip || '',
                    country: orderData.shipping_address?.country || 'USA'
                }
            }),
            replyToCustomer: orderData.email,
        });
        console.log(`Order emails for ${orderData.id}: customer=${delivery.customerSent} admin=${delivery.adminSent}`);
    } catch (emailError) {
        console.error('Failed to send order emails:', emailError);
    }
}

export async function POST(request: Request) {
    try {
        const rawOrder = await request.json();
        const recalculated = await recalculateAuthoritativeOrder(rawOrder);
        const orderData = await attachCryptoQuotes(recalculated);

        // Log incoming order for debugging
        console.log('[Orders API] Creating order:', orderData.id, 'email:', orderData.email);

        if (supabase) {
            // 1. Insert order row
            const baseInsertPayload = {
                order_number: orderData.id,
                customer_name: orderData.customer,
                customer_email: orderData.email,
                customer_phone: orderData.phone || null,
                total_amount: parseFloat((orderData.total || '$0').replace('$', '')),
                status: 'PENDING',
                shipping_address: orderData.shipping_address || {},
                payment_method: orderData.payment_method || 'Transfer',
                payment_status: 'PENDING'
            };

            const insertPayloadWithWholesale = {
                ...baseInsertPayload,
                wholesale_savings: Number(orderData.wholesale_savings) || 0,
            };

            console.log('[Orders API] Inserting order payload:', JSON.stringify(insertPayloadWithWholesale));

            let { data: order, error: oError } = await supabase
                .from('orders')
                .insert(insertPayloadWithWholesale)
                .select()
                .single();

            // Graceful fallback if wholesale_savings column has not been migrated yet
            if (oError && /wholesale_savings|column/i.test(oError.message || '')) {
                const retry = await supabase
                    .from('orders')
                    .insert(baseInsertPayload)
                    .select()
                    .single();
                order = retry.data;
                oError = retry.error;
            }

            if (oError) {
                console.error('[Orders API] Supabase order insert error:', JSON.stringify(oError));
                throw new Error(`Supabase order insert failed: ${oError.message} (code: ${oError.code})`);
            }

            // 2. Insert order items (best-effort; don't fail the whole order if this fails)
            if (orderData.full_items?.length) {
                const itemsPayload = orderData.full_items.map((item: any) => {
                    const row: any = {
                        order_id: (order as unknown as OrderRow).id,
                        product_id: String(item.product_id || item.id || 'unknown'),
                        product_name: item.product_name || item.name || 'Product',
                        quantity: Number(item.quantity) || 1,
                        price: Number(item.price) || 0,
                    };
                    if (item.variation_id) {
                        row.variation_id = item.variation_id;
                    }
                    if (item.tier_snapshot) {
                        row.tier_snapshot = item.tier_snapshot;
                    }
                    return row;
                });

                console.log('[Orders API] Inserting items:', JSON.stringify(itemsPayload));

                let { error: itemsError } = await supabase.from('order_items').insert(itemsPayload);
                if (itemsError && /tier_snapshot|column/i.test(itemsError.message || '')) {
                    const strippedPayload = itemsPayload.map(({ tier_snapshot: _omit, ...rest }: any) => rest);
                    const retryItems = await supabase.from('order_items').insert(strippedPayload);
                    itemsError = retryItems.error;
                }
                if (itemsError) {
                    // Log but don't block — order is already saved
                    console.error('[Orders API] Order items insert error (non-fatal):', JSON.stringify(itemsError));
                }
            }

            // 3. Send confirmation emails (non-fatal, non-blocking)
            sendOrderEmails(orderData).catch(emailErr => {
                console.error('[Orders API] Background email failed:', emailErr);
            });
            
            console.log('[Orders API] Order created successfully:', orderData.id);
            return NextResponse.json({
                ...order,
                wholesale_savings: Number(orderData.wholesale_savings) || 0,
                crypto_quotes: orderData.crypto_quotes,
                quoted_total: orderData.total,
            }, { status: 201 });

        } else {
            // Local JSON fallback (development / no Supabase)
            try {
                const orders = readOrdersLocal();
                const orderWithMeta = {
                    ...orderData,
                    created_at: new Date().toISOString()
                };
                orders.push(orderWithMeta);
                writeOrdersLocal(orders);
                console.log('[Orders API] Order saved locally:', orderData.id);

                // Send confirmation emails (non-blocking)
                sendOrderEmails(orderData).catch(emailErr => {
                    console.error('[Orders API] Background email failed (local):', emailErr);
                });

                return NextResponse.json({
                    ...orderWithMeta,
                    wholesale_savings: Number(orderData.wholesale_savings) || 0,
                    crypto_quotes: orderData.crypto_quotes,
                    quoted_total: orderData.total,
                }, { status: 201 });
            } catch (fsError) {
                // Filesystem may be read-only in some environments
                console.error('[Orders API] Local file write failed:', fsError);
                // Return success anyway — email was likely the only goal
                const fallbackOrder = { ...orderData, created_at: new Date().toISOString() };
                try { await sendOrderEmails(orderData); } catch (_) {}
                return NextResponse.json({
                    ...fallbackOrder,
                    wholesale_savings: Number(orderData.wholesale_savings) || 0,
                    crypto_quotes: orderData.crypto_quotes,
                    quoted_total: orderData.total,
                }, { status: 201 });
            }
        }
    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        console.error('[Orders API] CRITICAL ERROR (POST Order):', msg);
        return NextResponse.json({ error: 'Failed to create order', detail: msg }, { status: 500 });
    }
}

export async function DELETE(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const orderId = searchParams.get('id');

        if (!orderId) {
            return NextResponse.json({ error: 'Order ID is required' }, { status: 400 });
        }

        if (supabase) {
            const { error } = await supabase
                .from('orders')
                .delete()
                .eq('order_number', orderId);

            if (error) throw error;
        } else {
            const orders = readOrdersLocal();
            const filteredOrders = orders.filter((o: any) => o.id !== orderId);
            writeOrdersLocal(filteredOrders);
        }

        return NextResponse.json({ success: true });
    } catch (error: unknown) {
        console.error('API Error (DELETE Order):', error instanceof Error ? error.message : String(error));
        return NextResponse.json({ error: 'Failed to delete order' }, { status: 500 });
    }
}

async function sendStatusUpdateEmail(orderData: any) {
    if (!isEmailConfigured()) {
        console.warn('RESEND_API_KEY is not set. Skipping emails.');
        return;
    }

    try {
        if (orderData.status === 'Pending Payments') {
            await sendEmailToBoth({
                customerEmail: orderData.email,
                customerSubject: `Payment notification received - ${orderData.id}`,
                customerReact: React.createElement(SubmissionReceivedEmail, {
                    previewText: `We received your payment notice for ${orderData.id}.`,
                    title: 'Payment Notice Received',
                    subtitle: `Order ${orderData.id} is waiting for manual verification.`,
                    intro: 'Thanks for confirming payment. We will match the transfer and update you when the order moves forward.',
                    details: [
                        { label: 'Order', value: orderData.id },
                        { label: 'Payment method', value: orderData.payment_method || 'Manual transfer' },
                    ],
                    primaryAction: { href: `mailto:support@biolongevitylabss.com?subject=${encodeURIComponent(`Payment receipt ${orderData.id}`)}`, label: 'Send receipt' },
                    secondaryAction: { href: SITE_URL, label: 'Visit the site' },
                }),
                adminSubject: `Customer marked order paid - ${orderData.id}`,
                adminReact: React.createElement(SubmissionReceivedEmail, {
                    previewText: `Payment claimed for ${orderData.id}`,
                    title: 'Payment Claimed',
                    subtitle: `${orderData.customer || 'A customer'} says order ${orderData.id} has been paid.`,
                    intro: 'Check the transfer, then update the order status once it is verified.',
                    details: [
                        { label: 'Order', value: orderData.id },
                        { label: 'Customer', value: orderData.customer || 'Unknown' },
                        { label: 'Email', value: orderData.email },
                        { label: 'Payment method', value: orderData.payment_method || 'Manual transfer' },
                    ],
                    primaryAction: { href: `${SITE_URL}/admin/orders/${String(orderData.id || '').replace('#', '')}`, label: 'Open order' },
                    secondaryAction: { href: `mailto:${orderData.email}`, label: 'Email customer' },
                }),
                replyToCustomer: orderData.email,
            });
            console.log(`Payment claim emails sent for ${orderData.id}`);
        } else if (orderData.status === 'Processing' || orderData.payment_status === 'PAID') {
            await sendEmail({
                to: orderData.email,
                subject: `Payment Received - Order ${orderData.id}`,
                react: React.createElement(PaymentReceivedEmail1, { orderId: orderData.id })
            });
            console.log(`Payment success email sent for ${orderData.id}`);
        } else if (orderData.status === 'Failed' || orderData.payment_status === 'FAILED') {
            await sendEmail({
                to: orderData.email,
                subject: `Order Canceled - ${orderData.id}`,
                react: React.createElement(OrderCancellationEmail, { orderId: orderData.id })
            });
            console.log(`Order cancellation email sent for ${orderData.id}`);
        } else if (orderData.status === 'Shipped') {
            await sendEmail({
                to: orderData.email,
                subject: `Order Shipped - ${orderData.id}`,
                react: React.createElement(OrderShippedEmail, {
                    orderId: orderData.id,
                    customerName: orderData.customer_name || 'Valued Researcher',
                    trackingNumber: orderData.tracking_number,
                    trackingUrl: orderData.tracking_url
                })
            });
            console.log(`Order shipped email sent for ${orderData.id}`);
        }
    } catch (error) {
        console.error('Failed to send status update email:', error);
    }
}

export async function PUT(request: Request) {
    try {
        const updateData = await request.json();
        const { id, status, payment_status } = updateData;

        if (!id) return NextResponse.json({ error: 'Order ID required' }, { status: 400 });

        let updatedOrder = null;

        if (supabase) {
            const updateObj: any = {};
            if (status) updateObj.status = status;
            if (payment_status) updateObj.payment_status = payment_status;

            const { data, error } = await supabase
                .from('orders')
                .update(updateObj)
                .eq('order_number', id)
                .select()
                .single();

            if (error) throw error;
            updatedOrder = data;
        } else {
            const orders = readOrdersLocal();
            const index = orders.findIndex((o: any) => o.id === id);
            if (index > -1) {
                if (status) orders[index].status = status;
                if (payment_status) orders[index].payment_status = payment_status;
                updatedOrder = orders[index];
                writeOrdersLocal(orders);
            } else {
                return NextResponse.json({ error: 'Order not found' }, { status: 404 });
            }
        }

        // Send status email asynchronously (but await it)
        if (updatedOrder && (status || payment_status)) {
            try {
                const emailData = {
                    id: (updatedOrder as any).order_number || (updatedOrder as any).id || id,
                    email: (updatedOrder as any).customer_email || (updatedOrder as any).email,
                    customer: (updatedOrder as any).customer_name || (updatedOrder as any).customer,
                    payment_method: (updatedOrder as any).payment_method,
                    status: (updatedOrder as any).status || status,
                    payment_status: (updatedOrder as any).payment_status || payment_status,
                };
                // Send status email asynchronously (non-blocking)
                sendStatusUpdateEmail(emailData).catch(emailErr => {
                    console.error('[Orders API] Background status email failed:', emailErr);
                });
            } catch (emailErr) {
                console.error('Email preparation failed:', emailErr);
            }
        }

        return NextResponse.json({ success: true, order: updatedOrder });
    } catch (error: unknown) {
        console.error('API Error (PUT Order):', error instanceof Error ? error.message : String(error));
        return NextResponse.json({ error: 'Failed to update order' }, { status: 500 });
    }
}

