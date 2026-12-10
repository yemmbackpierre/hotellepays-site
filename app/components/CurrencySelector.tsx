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

interface CurrencySelectorProps {
  compact?: boolean;
  idSuffix?: string;
}

const CurrencySelector: React.FC<CurrencySelectorProps> = ({
  compact = false,
  idSuffix = "",
}) => {
  const currency = useSyncExternalStore(
    subscribeCurrency,
    getClientCurrency,
    getServerCurrency
  );

  const currentCurrency =
    currencies.find((c) => c.code === currency) ?? currencies[0];
  const selectId = idSuffix ? `currency-select-${idSuffix}` : "currency-select";

  const handleCurrencyChange = (value: string) => {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(STORAGE_KEY, value);
      window.dispatchEvent(new Event("storage"));
    } catch (err) {
      console.debug("CurrencySelector: localStorage set failed", err);
    }
  };

  if (compact) {
    return (
      <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6E2DC] bg-[#FAF8F5] px-2.5 min-h-[40px] shrink-0">
        <Coins className="w-3.5 h-3.5 text-[#6B0F0F] shrink-0" aria-hidden="true" />
        <select
          id={selectId}
          aria-label="Sélection de la devise"
          value={currency}
          onChange={(e) => handleCurrencyChange(e.target.value)}
          className="bg-transparent text-xs font-semibold text-[#1C1714] focus:outline-none cursor-pointer pr-1 min-h-[36px]"
        >
          {currencies.map((c) => (
            <option key={c.code} value={c.code}>
              {c.code === "XOF" ? "XOF · FCFA" : `${c.code} · ${c.symbol}`}
            </option>
          ))}
        </select>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-2 rounded-xl border border-[#E6E2DC] bg-[#FAF8F5] px-3 min-h-[42px] shrink-0">
      <label
        htmlFor={selectId}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B6056] shrink-0 m-0"
      >
        <Coins className="w-3.5 h-3.5 text-[#6B0F0F]" aria-hidden="true" />
        <span>Devise</span>
      </label>
      <div className="flex items-center gap-2">
        <select
          id={selectId}
          className="bg-transparent text-xs sm:text-sm text-[#1C1714] font-semibold focus:outline-none cursor-pointer pr-1 min-h-[38px]"
          aria-label="Sélection de la devise"
          value={currency}
          onChange={(e) => handleCurrencyChange(e.target.value)}
          title={`Devise actuelle : ${currency}`}
        >
          {currencies.map((c) => (
            <option key={c.code} value={c.code}>
              {c.code === "XOF" ? "XOF · FCFA" : `${c.code} · ${c.name}`}
            </option>
          ))}
        </select>
        <span
          className="text-xs font-semibold text-[#6B0F0F] tabular-nums border-l border-[#E6E2DC] pl-2"
          aria-hidden="true"
        >
          {currentCurrency.symbol}
        </span>
      </div>
    </div>
  );
};

export default CurrencySelector;
