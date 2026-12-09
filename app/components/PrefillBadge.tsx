"use client";
import React, { useSyncExternalStore } from 'react';
import { Sparkles, CheckCircle2 } from 'lucide-react';
import type { PricingOffer } from '@/app/lib/pricingOffer';

type PrefillBadgeProps = {
    offer?: PricingOffer | null;
};

function subscribeNoop() {
    return () => {};
}

function getClientHasPrefill(): boolean {
    if (typeof window === 'undefined') return false;
    try {
        const params = new URLSearchParams(window.location.search);
        return !!(params.get('arrival') || params.get('departure') || params.get('numRooms') || params.get('prefill'));
    } catch {
        return false;
    }
}

export default function PrefillBadge({ offer }: PrefillBadgeProps) {
    const hasPrefill = useSyncExternalStore(
        subscribeNoop,
        getClientHasPrefill,
        () => false
    );

    if (!hasPrefill && !offer) return null;

    return (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 mb-4 sm:mb-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm text-stone-700 shadow-xs">
                {offer && (
                    <div className="flex items-start sm:items-center gap-2.5">
                        <Sparkles className="w-4 h-4 text-[#6f0e0e] shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
                        <span>
                            Offre appliquée : <strong className="text-stone-900">{offer.title}</strong>
                            <span className="mx-1.5 text-stone-400" aria-hidden="true">·</span>
                            <span className="font-semibold text-[#6f0e0e] tabular-nums">
                                {String(Math.round(offer.price)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} {offer.currency}
                            </span>{' '}
                            <span className="text-stone-500">{offer.per}</span>
                        </span>
                    </div>
                )}
                {hasPrefill && (
                    <div className="flex items-center gap-2 text-emerald-800 font-medium">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                        <span>Dates et chambres préremplies depuis votre recherche</span>
                    </div>
                )}
            </div>
        </div>
    );
}
