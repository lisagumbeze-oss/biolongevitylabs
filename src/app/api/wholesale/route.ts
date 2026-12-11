import { NextResponse } from 'next/server';
import React from 'react';
import fs from 'fs';
import path from 'path';
import { supabase } from '@/lib/supabase';
import { sendEmail, sendEmailToBoth, isEmailConfigured, getNotificationEmail } from '@/lib/mail';
import WholesaleApplicationEmail from '@/components/emails/WholesaleApplicationEmail';
import SubmissionReceivedEmail from '@/components/emails/SubmissionReceivedEmail';
import { SITE_URL } from '@/lib/site';
import { getServerWholesaleConfig } from '@/lib/wholesale-server';

export const dynamic = 'force-dynamic';

const INQUIRIES_JSON = path.join(process.cwd(), 'src/data/wholesale-inquiries.json');
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX = 5;
const ipRequests = new Map<string, number[]>();

export interface WholesaleInquiryRecord {
    id: string;
    name: string;
    company: string;
    email: string;
    phone: string;
    product_interest: string;
    estimated_quantity: string;
    message: string;
    status: 'new' | 'reviewed' | 'quoted' | 'closed';
    created_at: string;
}

function readInquiriesLocal(): WholesaleInquiryRecord[] {
    if (!fs.existsSync(INQUIRIES_JSON)) return [];
    try {
        const parsed = JSON.parse(fs.readFileSync(INQUIRIES_JSON, 'utf-8'));
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function writeInquiriesLocal(rows: WholesaleInquiryRecord[]) {
    fs.writeFileSync(INQUIRIES_JSON, JSON.stringify(rows, null, 2));
}

function sanitizeText(value: unknown, maxLen = 500): string {
    return String(value ?? '')
        .replace(/[<>]/g, '')
        .trim()
        .slice(0, maxLen);
}

function isValidEmail(email: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function getClientIp(request: Request): string {
    const forwarded = request.headers.get('x-forwarded-for');
    if (forwarded) return forwarded.split(',')[0].trim();
    return request.headers.get('x-real-ip') || 'unknown';
}

function checkRateLimit(ip: string): boolean {
    const now = Date.now();
    const history = (ipRequests.get(ip) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
    if (history.length >= RATE_LIMIT_MAX) {
        ipRequests.set(ip, history);
        return false;
    }
    history.push(now);
    ipRequests.set(ip, history);
    return true;
}

export async function GET() {
    try {
        if (supabase) {
            const { data, error } = await supabase
                .from('wholesale_inquiries')
                .select('*')
                .order('created_at', { ascending: false });

            if (!error && Array.isArray(data)) {
                return NextResponse.json(data);
            }
        }
        return NextResponse.json(readInquiriesLocal());
    } catch (error) {
        console.error('[Wholesale API] GET error:', error);
        return NextResponse.json({ error: 'Failed to load inquiries' }, { status: 500 });
    }
}

export async function PATCH(request: Request) {
    try {
        const body = await request.json();
        const id = sanitizeText(body?.id, 120);
        const status = sanitizeText(body?.status, 30) as WholesaleInquiryRecord['status'];
        const allowedStatuses = new Set(['new', 'reviewed', 'quoted', 'closed']);

        if (!id || !allowedStatuses.has(status)) {
            return NextResponse.json({ error: 'Valid id and status are required.' }, { status: 400 });
        }

        if (supabase) {
            const { data, error } = await supabase
                .from('wholesale_inquiries')
                .update({ status })
                .eq('id', id)
                .select()
                .single();

            if (!error && data) {
                return NextResponse.json({ success: true, inquiry: data });
            }
        }

        const local = readInquiriesLocal();
        const idx = local.findIndex((item) => item.id === id);
        if (idx === -1) {
            return NextResponse.json({ error: 'Inquiry not found' }, { status: 404 });
        }
        local[idx] = { ...local[idx], status };
        writeInquiriesLocal(local);
        return NextResponse.json({ success: true, inquiry: local[idx] });
    } catch (error) {
        console.error('[Wholesale API] PATCH error:', error);
        return NextResponse.json({ error: 'Failed to update inquiry' }, { status: 500 });
    }
}

export async function POST(request: Request) {
    try {
        const body = await request.json();

        // Honeypot spam trap: silently succeed for bots without storing or emailing
        if (body?.website && String(body.website).trim().length > 0) {
            return NextResponse.json({ success: true });
        }

        const ip = getClientIp(request);
        if (!checkRateLimit(ip)) {
            return NextResponse.json(
                { error: 'Too many requests. Please wait a few minutes before submitting again.' },
                { status: 429 }
            );
        }

        const name = sanitizeText(body?.name, 120);
        const email = sanitizeText(body?.email, 160);
        const phone = sanitizeText(body?.phone, 60);
        const company = sanitizeText(body?.company || 'Independent Lab', 160);
        const productInterest = sanitizeText(body?.productInterest, 240);
        const estimatedQuantity = sanitizeText(body?.estimatedQuantity || body?.volume, 120);
        const message = sanitizeText(body?.message, 2000);

        if (!name || !email || !isValidEmail(email)) {
            return NextResponse.json(
                { error: 'Please provide a valid name and email address.' },
                { status: 400 }
            );
        }

        const record: WholesaleInquiryRecord = {
            id: `wh_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            name,
            company,
            email,
            phone,
            product_interest: productInterest,
            estimated_quantity: estimatedQuantity,
            message,
            status: 'new',
            created_at: new Date().toISOString(),
        };

        let savedToSupabase = false;
        if (supabase) {
            try {
                const { data, error } = await supabase
                    .from('wholesale_inquiries')
                    .insert({
                        name: record.name,
                        company: record.company,
                        email: record.email,
                        phone: record.phone || null,
                        product_interest: record.product_interest || null,
                        estimated_quantity: record.estimated_quantity || null,
                        message: record.message || null,
                        status: 'new',
                    })
                    .select()
                    .single();
                if (!error && data) {
                    savedToSupabase = true;
                    record.id = data.id;
                }
            } catch (dbErr) {
                console.warn('[Wholesale API] Supabase insert failed, falling back to local JSON:', dbErr);
            }
        }

        if (!savedToSupabase) {
            try {
                const existing = readInquiriesLocal();
                writeInquiriesLocal([record, ...existing]);
            } catch (fsErr) {
                console.warn('[Wholesale API] Local JSON write skipped:', fsErr);
            }
        }

        const wholesaleConfig = await getServerWholesaleConfig();
        const combinedMessage = [
            productInterest ? `Product interest: ${productInterest}` : null,
            phone ? `Phone: ${phone}` : null,
            message || null,
        ]
            .filter(Boolean)
            .join('\n');

        if (isEmailConfigured()) {
            const adminSubject = `New Wholesale Inquiry from ${company}`;
            const adminReact = React.createElement(WholesaleApplicationEmail, {
                name,
                email,
                company,
                volume: estimatedQuantity || 'Not specified',
                message: combinedMessage || 'No additional details provided.',
            });

            await sendEmailToBoth({
                customerEmail: email,
                customerSubject: 'Wholesale inquiry received - BioLongevity Labs',
                customerReact: React.createElement(SubmissionReceivedEmail, {
                    previewText: 'We received your wholesale inquiry.',
                    title: 'Wholesale Inquiry Received',
                    subtitle: `Thanks ${name}. Our wholesale desk is reviewing your request.`,
                    intro: 'Our institutional team will reply to this email address within one business day.',
                    details: [
                        { label: 'Name', value: name },
                        { label: 'Company / Lab', value: company },
                        { label: 'Email', value: email },
                        ...(phone ? [{ label: 'Phone', value: phone }] : []),
                        ...(productInterest ? [{ label: 'Product interest', value: productInterest }] : []),
                        { label: 'Estimated quantity', value: estimatedQuantity || 'Not provided' },
                        { label: 'Message', value: message || 'No additional details provided.' },
                    ],
                    primaryAction: { href: `${SITE_URL}/wholesale`, label: 'View wholesale tiers' },
                    secondaryAction: { href: 'mailto:support@biolongevitylabss.com', label: 'Email support' },
                }),
                adminSubject,
                adminReact,
                replyToCustomer: email,
            });

            const customNotify = wholesaleConfig.inquiryNotificationEmail;
            if (customNotify && customNotify !== getNotificationEmail()) {
                await sendEmail({
                    to: customNotify,
                    subject: adminSubject,
                    react: adminReact,
                    replyTo: email,
                }).catch((err) => console.error('[Wholesale API] Custom notify email error:', err));
            }
        } else {
            console.warn('RESEND_API_KEY not set. Wholesale email not sent.');
        }

        return NextResponse.json({ success: true, inquiry: record });
    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        console.error('[Wholesale API] Error:', msg);
        return NextResponse.json(
            { error: `Failed to submit inquiry: ${msg}` },
            { status: 500 }
        );
    }
}
