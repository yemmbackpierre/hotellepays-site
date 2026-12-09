"use client";

import React, { useSyncExternalStore } from "react";
import { Coins } from "lucide-react";
import { currencies } from "@/app/types/hotelData";

const STORAGE_KEY = "lepays_currency";

function subscribeCurrency(onStoreChange: () => void) {
    if (typeof window === "undefined") return () => {};
    window.addEventListener("storage", onStoreChange);
    return () => window.removeEventListener("storage", onStoreChange);
}

function getClientCurrency(): string {
    if (typeof window === "undefined") return "XOF";
    try {
        return localStorage.getItem(STORAGE_KEY) || "XOF";
    } catch {
        return "XOF";
    }
}

function getServerCurrency(): string {
    return "XOF";
}

const CurrencySelector: React.FC = () => {
    const currency = useSyncExternalStore(
        subscribeCurrency,
        getClientCurrency,
        getServerCurrency
    );

    const currentSymbol =
        currencies.find((c) => c.code === currency)?.symbol ?? "";

    const handleCurrencyChange = (value: string) => {
        if (typeof window === "undefined") return;
        try {
            localStorage.setItem(STORAGE_KEY, value);
            window.dispatchEvent(new Event("storage"));
        } catch (err) {
            console.debug("CurrencySelector: localStorage set failed", err);
        }
    };

    return (
        <div className="inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 min-h-[44px] w-full sm:w-auto justify-between sm:justify-start">
            <label
                htmlFor="currency-select"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 shrink-0 m-0"
            >
                <Coins className="w-4 h-4 text-[#6f0e0e]" aria-hidden="true" />
                <span>Devise</span>
            </label>
            <div className="flex items-center gap-2">
                <select
                    id="currency-select"
                    className="bg-transparent text-sm text-stone-900 font-semibold focus:outline-none cursor-pointer pr-1 min-h-[40px]"
                    aria-label="Sélection de la devise"
                    value={currency}
                    onChange={(e) => handleCurrencyChange(e.target.value)}
                    title={`Devise actuelle : ${currency}`}
                >
                    {currencies.map((c) => (
                        <option key={c.code} value={c.code}>
                            {c.code} · {c.name}
                        </option>
                    ))}
                </select>
                <span
                    className="text-xs font-semibold text-[#6f0e0e] tabular-nums border-l border-stone-200 pl-2"
                    aria-hidden="true"
                >
                    {currentSymbol}
                </span>
            </div>
        </div>
    );
};

export default CurrencySelector;
