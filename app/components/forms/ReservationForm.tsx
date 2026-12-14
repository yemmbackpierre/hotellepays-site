"use client";
import React, {
    useState,
    useEffect,
    useMemo,
    useRef,
    useSyncExternalStore,
} from "react";
import Link from "next/link";
import {
    AlertCircle,
    ArrowLeft,
    ArrowRight,
    BedDouble,
    Calendar,
    Check,
    CheckCircle2,
    ChevronUp,
    Clock,
    Home,
    Lock,
    Mail,
    MessageCircle,
    Minus,
    Moon,
    Phone,
    Plus,
    Printer,
    ShieldCheck,
    Snowflake,
    Sparkles,
    Tag,
    User,
    Users,
    Wind,
    X,
} from "lucide-react";
import {
    BookingInfos,
    extrasList,
    ROOM_TYPES,
    RoomParams,
    defaultContactInfos,
    currencies,
} from "@/app/types/hotelData";
import type { PricingOffer } from "@/app/lib/pricingOffer";
import type { AppliedPromotionSummary } from "@/app/types/events";
import type {
    EmailReceiptSummary,
    StoredReservation,
} from "@/app/types/reservation";
import {
    getStoredUserProfile,
    saveStoredUserProfile,
    upsertStoredReservation,
} from "@/app/lib/reservationClientState";
import QRCode from "qrcode";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import CurrencySelector from "@/app/components/CurrencySelector";

const MIN_ADVANCE_HOURS = 2;
const PRICE_SUITE = 60000;
const PRICE_CLIM = 25000;
const PRICE_VENT = 20000;

const STEPS = [
    { id: 0, code: "01", shortLabel: "Dates", label: "Dates & Chambres" },
    { id: 1, code: "02", shortLabel: "Chambres", label: "Choix des chambres" },
    { id: 2, code: "03", shortLabel: "Options", label: "Options & Extras" },
    { id: 3, code: "04", shortLabel: "Client", label: "Coordonnées" },
    { id: 4, code: "05", shortLabel: "Facture", label: "Facture Proforma" },
] as const;

const ROOM_CAPACITY_HINT: Record<string, string> = {
    simple: "Max 2 pers.",
    double: "Max 4 pers.",
    familiale: "Espace famille",
    suite: "2 ad. + 2 enf.",
};

function generateReservationNumber(date = new Date()): string {
    const y = date.getFullYear().toString();
    const m = (date.getMonth() + 1).toString().padStart(2, "0");
    const d = date.getDate().toString().padStart(2, "0");
    const hh = date.getHours().toString().padStart(2, "0");
    const mm = date.getMinutes().toString().padStart(2, "0");
    const ss = date.getSeconds().toString().padStart(2, "0");
    return `RCHLP00${y}${m}${d}${hh}${mm}${ss}`;
}

function generateClientIdempotencyKey(): string {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return `web_${crypto.randomUUID()}`;
    }
    return `web_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function toDatetimeLocal(d: Date) {
    const pad = (n: number) => String(n).padStart(2, "0");
    const yyyy = d.getFullYear();
    const mm = pad(d.getMonth() + 1);
    const dd = pad(d.getDate());
    const hh = pad(d.getHours());
    const min = pad(d.getMinutes());
    return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

function parseDatetimeLocal(s?: string | null): Date | null {
    if (!s) return null;
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
}

interface PrefillPayload {
    arrival?: string;
    departure?: string;
    numRooms?: number | string;
    rooms?: Record<string, RoomParams>;
    extras?: string[];
    extrasQty?: Record<string, number>;
    customer?: Partial<BookingInfos["customer"]>;
}

function decodePrefillParam(raw?: string | null): PrefillPayload | null {
    if (!raw) return null;
    try {
        return JSON.parse(raw) as PrefillPayload;
    } catch (err) {
        console.debug("prefill: not raw JSON", err);
    }
    try {
        const decoded = decodeURIComponent(raw);
        try {
            return JSON.parse(decoded) as PrefillPayload;
        } catch (err) {
            console.debug("prefill: not decoded JSON", err);
        }
        try {
            const fromBase =
                typeof atob === "function"
                    ? atob(decoded)
                    : Buffer.from(decoded, "base64").toString("utf8");
            return JSON.parse(fromBase) as PrefillPayload;
        } catch (err) {
            console.debug("prefill: not base64(decoded)", err);
        }
        try {
            const fromBase2 =
                typeof atob === "function"
                    ? atob(raw)
                    : Buffer.from(raw, "base64").toString("utf8");
            return JSON.parse(fromBase2) as PrefillPayload;
        } catch (err) {
            console.debug("prefill: not base64(raw)", err);
        }
    } catch (err) {
        console.debug("prefill: decodeURIComponent failed", err);
    }
    return null;
}

function syncRoomsMap(
    rooms: Record<string, RoomParams>,
    numRooms: number,
    lockedOffer?: PricingOffer | null
): Record<string, RoomParams> {
    const newRooms: Record<string, RoomParams> = { ...rooms };
    for (let i = 1; i <= numRooms; i++) {
        if (i === 1 && lockedOffer) {
            const existing = newRooms["room1"];
            newRooms["room1"] = {
                type: lockedOffer.roomType,
                adults: existing?.adults || 1,
                children: existing?.children || 0,
                clim: lockedOffer.clim,
            };
        } else if (!newRooms[`room${i}`]) {
            newRooms[`room${i}`] = {
                type: "",
                adults: 1,
                children: 0,
                clim: "",
            };
        }
    }
    Object.keys(newRooms)
        .filter((k) => Number(k.replace("room", "")) > numRooms)
        .forEach((k) => delete newRooms[k]);
    return newRooms;
}

function applyPrefillData(
    data: PrefillPayload,
    setFormFn: React.Dispatch<React.SetStateAction<BookingInfos>>,
    setExtrasQtyFn: React.Dispatch<React.SetStateAction<Record<string, number>>>,
    lockedOffer?: PricingOffer | null
) {
    const arrivalParsed = data.arrival
        ? parseDatetimeLocal(data.arrival) ?? new Date(data.arrival)
        : undefined;
    const departureParsed = data.departure
        ? parseDatetimeLocal(data.departure) ?? new Date(data.departure)
        : undefined;
    setFormFn((prev) => {
        const nextNumRooms = data.numRooms
            ? Math.min(20, Math.max(1, Number(data.numRooms)))
            : prev.numRooms;
        const baseRooms = data.rooms ? { ...data.rooms } : { ...prev.rooms };
        const nextRooms = syncRoomsMap(baseRooms, nextNumRooms, lockedOffer);
        return {
            ...prev,
            arrival: arrivalParsed ?? prev.arrival,
            departure: departureParsed ?? prev.departure,
            numRooms: nextNumRooms,
            rooms: nextRooms,
            extras: Array.isArray(data.extras) ? data.extras : prev.extras,
            customer: data.customer
                ? { ...prev.customer, ...data.customer }
                : prev.customer,
        };
    });
    if (data.extrasQty && typeof data.extrasQty === "object") {
        setExtrasQtyFn(data.extrasQty);
    }
}

const CURRENCY_STORAGE_KEY = "lepays_currency";

function subscribeCurrencyStore(onStoreChange: () => void) {
    if (typeof window === "undefined") return () => {};
    window.addEventListener("storage", onStoreChange);
    return () => window.removeEventListener("storage", onStoreChange);
}

function readCurrencyStore(): string {
    if (typeof window === "undefined") return "XOF";
    try {
        return localStorage.getItem(CURRENCY_STORAGE_KEY) || "XOF";
    } catch {
        return "XOF";
    }
}

function useCurrencyCode() {
    const currencyCode = useSyncExternalStore(
        subscribeCurrencyStore,
        readCurrencyStore,
        () => "XOF"
    );
    const currency =
        currencies.find((c) => c.code === currencyCode) ?? currencies[0];
    return { currencyCode, currency };
}

function getConfortLabel(r: RoomParams): string {
    if (r.type === "suite") return "CLIM INCLUS";
    if (r.clim === "oui") return "CLIM";
    return "VENTILÉ";
}

function formatDateShort(d: Date | null): string {
    if (!d) return "À définir";
    return d.toLocaleDateString("fr-FR", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
    });
}

export default function ReservationForm({
    initialOffer = null,
    offerSlugLabel = "",
}: {
    initialOffer?: PricingOffer | null;
    offerSlugLabel?: string;
}) {
    const selectedOffer = initialOffer;
    const [step, setStep] = useState(0);
    const [maxReachedStep, setMaxReachedStep] = useState(0);
    const [activeRoomIndex, setActiveRoomIndex] = useState(0);
    const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);

    const stepBodyRef = useRef<HTMLDivElement | null>(null);

    const [form, setForm] = useState<BookingInfos>(() => {
        return {
            arrival: null,
            departure: null,
            numRooms: 1,
            rooms: syncRoomsMap({}, 1, initialOffer),
            extras: [],
            customer: { name: "", email: "", phone: "", whatsapp: false },
        };
    });

    const [errorsStep1, setErrorsStep1] = useState<Record<string, string>>({});
    const [errorsStep2, setErrorsStep2] = useState<
        Record<string, Record<string, string>>
    >({});
    const [errorsStep4, setErrorsStep4] = useState<Record<string, string>>({});
    const [reservationNumber, setReservationNumber] = useState<
        string | undefined
    >(undefined);
    const [isVerifying, setIsVerifying] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [emailReceipt, setEmailReceipt] = useState<EmailReceiptSummary | null>(
        null
    );
    const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
        generateClientIdempotencyKey()
    );
    const [confirmedBooking, setConfirmedBooking] = useState<{
        reservationNumber: string;
        whatsappUrl: string;
        emailReceipt: EmailReceiptSummary | null;
    } | null>(null);
    const [extrasQty, setExtrasQty] = useState<Record<string, number>>({});
    const [promoCodeInput, setPromoCodeInput] = useState("");
    const [appliedPromoCode, setAppliedPromoCode] = useState<string | null>(null);
    const [promoChecking, setPromoChecking] = useState(false);
    const [promoFeedback, setPromoFeedback] = useState<string | null>(null);
    const [pricingEstimate, setPricingEstimate] = useState<{
        subtotalBeforeDiscount: number;
        discountAmount: number;
        verifiedTotal: number;
        appliedPromotion: AppliedPromotionSummary | null;
    } | null>(null);

    const { currency } = useCurrencyCode();
    const [minArrivalStr, setMinArrivalStr] = useState<string | undefined>(
        undefined
    );

    const goToStep = (next: number) => {
        if (next < 4) {
            setConfirmedBooking(null);
            setSubmitError(null);
        }
        setStep(next);
        setMaxReachedStep((prev) => Math.max(prev, next));
        if (stepBodyRef.current) {
            stepBodyRef.current.scrollTo({ top: 0, behavior: "smooth" });
        }
    };

    useEffect(() => {
        if (!mobileSummaryOpen) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                setMobileSummaryOpen(false);
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [mobileSummaryOpen]);

    useEffect(() => {
        if (typeof window === "undefined") return;
        const rafId = window.requestAnimationFrame(() => {
            setMinArrivalStr(
                toDatetimeLocal(
                    new Date(Date.now() + MIN_ADVANCE_HOURS * 60 * 60 * 1000)
                )
            );
            const storedProfile = getStoredUserProfile();
            if (
                storedProfile &&
                (storedProfile.name || storedProfile.email || storedProfile.phone)
            ) {
                setForm((prev) => ({
                    ...prev,
                    customer: {
                        name: prev.customer.name || storedProfile.name || "",
                        email: prev.customer.email || storedProfile.email || "",
                        phone: prev.customer.phone || storedProfile.phone || "",
                        whatsapp:
                            prev.customer.whatsapp ||
                            storedProfile.whatsapp ||
                            false,
                    },
                }));
            }

            try {
                const params = new URLSearchParams(window.location.search);
                const arrival = params.get("arrival");
                const departure = params.get("departure");
                const numRoomsParam = params.get("numRooms");
                const prefillParam = params.get("prefill");
                if (prefillParam) {
                    const data = decodePrefillParam(prefillParam);
                    if (data && typeof data === "object") {
                        applyPrefillData(
                            data,
                            setForm,
                            setExtrasQty,
                            selectedOffer
                        );
                        return;
                    }
                }
                if (arrival || departure || numRoomsParam) {
                    setForm((prev) => {
                        const nextNum = numRoomsParam
                            ? Math.min(20, Math.max(1, Number(numRoomsParam)))
                            : prev.numRooms;
                        return {
                            ...prev,
                            arrival: arrival
                                ? parseDatetimeLocal(arrival)
                                : prev.arrival,
                            departure: departure
                                ? parseDatetimeLocal(departure)
                                : prev.departure,
                            numRooms: nextNum,
                            rooms: syncRoomsMap(
                                prev.rooms,
                                nextNum,
                                selectedOffer
                            ),
                        };
                    });
                }
            } catch (err) {
                console.debug("Failed to parse client query params", err);
            }
        });
        return () => window.cancelAnimationFrame(rafId);
    }, [selectedOffer]);

    const convertAmount = (xofAmount: number) => {
        const xofRate =
            currencies.find((c) => c.code === "XOF")?.rateToEUR ?? 655.957;
        const eur = xofAmount / xofRate;
        const target = eur * (currency.rateToEUR ?? 1);
        return currency.code === "XOF"
            ? Math.round(target)
            : Number(target.toFixed(2));
    };

    const formatSpacedNumber = (num: number, decimals: number) => {
        const fixed =
            decimals > 0 ? num.toFixed(decimals) : String(Math.round(num));
        const [intPart, decPart] = fixed.split(".");
        const spaced = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
        return decPart !== undefined ? `${spaced},${decPart}` : spaced;
    };

    const formatConverted = (xofAmount: number) => {
        const v = convertAmount(xofAmount);
        const formatted =
            currency.code === "XOF"
                ? formatSpacedNumber(v, 0)
                : formatSpacedNumber(v, 2);
        if (currency.code === "USD") return `${currency.symbol}${formatted}`;
        return `${formatted} ${currency.symbol}`;
    };

    const nights = useMemo(() => {
        if (!form.arrival || !form.departure) return 1;
        const diff = form.departure.getTime() - form.arrival.getTime();
        const n = Math.ceil(diff / (1000 * 3600 * 24));
        return n > 0 ? n : 1;
    }, [form.arrival, form.departure]);

    const totalPeople = useMemo(() => {
        return Object.values(form.rooms).reduce(
            (acc, r) => acc + (r.adults || 0) + (r.children || 0),
            0
        );
    }, [form.rooms]);

    const hasSuite = useMemo(
        () => Object.values(form.rooms).some((r) => r.type === "suite"),
        [form.rooms]
    );

    const getRoomUnitPrice = (roomKey: string, room: RoomParams): number => {
        if (selectedOffer && roomKey === "room1") {
            return selectedOffer.price;
        }
        if (room.type === "suite") return PRICE_SUITE;
        if (room.type !== "") return room.clim === "oui" ? PRICE_CLIM : PRICE_VENT;
        return 0;
    };

    const total = useMemo(() => {
        let roomTotal = 0;
        Object.entries(form.rooms).forEach(([roomKey, room]) => {
            if (selectedOffer && roomKey === "room1") {
                roomTotal += selectedOffer.price;
            } else if (room.type === "suite") {
                roomTotal += PRICE_SUITE;
            } else if (room.type !== "") {
                roomTotal += room.clim === "oui" ? PRICE_CLIM : PRICE_VENT;
            }
        });
        return roomTotal * nights;
    }, [form.rooms, nights, selectedOffer]);

    const allRoomsReady = useMemo(() => {
        return Boolean(
            form.arrival &&
                form.departure &&
                form.departure > form.arrival &&
                Object.values(form.rooms).every(
                    (r) =>
                        Boolean(r.type) &&
                        (r.type === "suite" || r.clim === "oui" || r.clim === "non")
                )
        );
    }, [form.arrival, form.departure, form.rooms]);

    const estimateKey = useMemo(() => {
        return JSON.stringify({
            a: form.arrival?.toISOString() || "",
            d: form.departure?.toISOString() || "",
            n: form.numRooms,
            r: form.rooms,
            o: selectedOffer?.slug || "",
            p: appliedPromoCode || "",
        });
    }, [form.arrival, form.departure, form.numRooms, form.rooms, selectedOffer, appliedPromoCode]);

    // Auto-sync live server-verified pricing & scheduled promotions (Africa/Dakar)
    useEffect(() => {
        if (!allRoomsReady) return;
        let cancelled = false;
        const timer = window.setTimeout(async () => {
            try {
                const res = await fetch("/api/bookings/verify/", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        arrival: form.arrival?.toISOString(),
                        departure: form.departure?.toISOString(),
                        numRooms: form.numRooms,
                        rooms: form.rooms,
                        offerSlug: selectedOffer?.slug ?? null,
                        offerPrice: selectedOffer?.price,
                        promoCode: appliedPromoCode,
                    }),
                });
                const data = await res.json();
                if (!cancelled && res.ok && data?.success && data.verified) {
                    setPricingEstimate({
                        subtotalBeforeDiscount: Number(data.verified.subtotalBeforeDiscount || total),
                        discountAmount: Number(data.verified.discountAmount || 0),
                        verifiedTotal: Number(data.verified.verifiedTotal || total),
                        appliedPromotion: data.verified.appliedPromotion || null,
                    });
                }
            } catch {
                // ignore background quote refresh errors
            }
        }, 250);

        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        };
    }, [allRoomsReady, estimateKey, form.arrival, form.departure, form.numRooms, form.rooms, selectedOffer, appliedPromoCode, total]);

    const activeEstimate = allRoomsReady ? pricingEstimate : null;
    const displaySubtotal = activeEstimate ? activeEstimate.subtotalBeforeDiscount : total;
    const displayDiscount = activeEstimate ? activeEstimate.discountAmount : 0;
    const displayTotal = activeEstimate ? activeEstimate.verifiedTotal : total;
    const activePromo = activeEstimate?.appliedPromotion ?? null;

    const handleApplyPromoCode = async () => {
        const trimmed = promoCodeInput.trim().toUpperCase();
        if (!trimmed) {
            setAppliedPromoCode(null);
            setPromoFeedback(null);
            return;
        }
        setPromoChecking(true);
        setPromoFeedback(null);
        try {
            const res = await fetch("/api/bookings/verify/", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    arrival: form.arrival ? form.arrival.toISOString() : null,
                    departure: form.departure ? form.departure.toISOString() : null,
                    numRooms: form.numRooms,
                    rooms: form.rooms,
                    offerSlug: selectedOffer?.slug ?? null,
                    offerPrice: selectedOffer?.price,
                    promoCode: trimmed,
                }),
            });
            const data = await res.json();
            if (!res.ok || !data?.success || !data?.verified) {
                setPromoFeedback(data?.error || "Code promo invalide ou expiré.");
                return;
            }
            setAppliedPromoCode(trimmed);
            setPromoCodeInput(trimmed);
            setPricingEstimate({
                subtotalBeforeDiscount: Number(data.verified.subtotalBeforeDiscount || total),
                discountAmount: Number(data.verified.discountAmount || 0),
                verifiedTotal: Number(data.verified.verifiedTotal || total),
                appliedPromotion: data.verified.appliedPromotion || null,
            });
            toast.success(`Code ${trimmed} appliqué.`);
        } catch {
            setPromoFeedback("Impossible de vérifier ce code promo.");
        } finally {
            setPromoChecking(false);
        }
    };

    const updateNumRooms = (val: number) => {
        const clamped = Math.min(20, Math.max(1, Math.floor(val || 1)));
        setForm((prev) => ({
            ...prev,
            numRooms: clamped,
            rooms: syncRoomsMap(prev.rooms, clamped, selectedOffer),
        }));
        setActiveRoomIndex((prevIdx) => Math.min(prevIdx, clamped - 1));
    };

    const handleRoomChange = <K extends keyof RoomParams>(
        key: string,
        field: K,
        value: RoomParams[K]
    ) => {
        if (
            selectedOffer &&
            key === "room1" &&
            (field === "type" || field === "clim")
        ) {
            return;
        }
        setForm((prev) => {
            const updated = { ...prev.rooms };
            if (field === "type" && value === "suite") {
                updated[key] = { ...updated[key], type: value, clim: "oui" };
            } else {
                updated[key] = { ...updated[key], [field]: value };
            }
            return { ...prev, rooms: updated };
        });
        setErrorsStep2((prev) => {
            if (!prev[key]) return prev;
            const next = { ...prev };
            delete next[key];
            return next;
        });
    };

    const toggleExtra = (name: string) => {
        const isIncludedBySuite =
            hasSuite && (name === "Piscine" || name === "Salle de sport");
        if (isIncludedBySuite) return;
        setForm((prev) => {
            const added = !prev.extras.includes(name);
            const nextExtras = added
                ? [...prev.extras, name]
                : prev.extras.filter((e) => e !== name);
            if (added) {
                setExtrasQty((prevQ) => ({
                    ...prevQ,
                    [name]: Math.max(1, totalPeople),
                }));
            } else {
                setExtrasQty((prevQ) => {
                    const copy = { ...prevQ };
                    delete copy[name];
                    return copy;
                });
            }
            return { ...prev, extras: nextExtras };
        });
    };

    const setExtraQty = (name: string, qty: number) => {
        const n = Math.max(1, Math.floor(qty));
        setExtrasQty((prev) => ({ ...prev, [name]: n }));
    };

    const checkArrival = (errs: Record<string, string>, now: Date) => {
        if (!form.arrival) {
            errs.arrival = "Date d'arrivée obligatoire";
            return;
        }
        const isToday = form.arrival.toDateString() === now.toDateString();
        if (isToday) {
            const minArrival = new Date(
                now.getTime() + MIN_ADVANCE_HOURS * 60 * 60 * 1000
            );
            if (form.arrival < minArrival) {
                errs.arrival = `Arrivée : minimum ${MIN_ADVANCE_HOURS}h à l'avance aujourd'hui`;
            }
        }
    };

    const checkDeparture = (errs: Record<string, string>) => {
        if (!form.departure) {
            errs.departure = "Date de départ obligatoire";
            return;
        }
        if (!form.arrival) return;
        const sameDay =
            form.arrival.toDateString() === form.departure.toDateString();
        if (sameDay) {
            const minDeparture = new Date(
                form.arrival.getTime() + MIN_ADVANCE_HOURS * 60 * 60 * 1000
            );
            if (form.departure < minDeparture) {
                errs.departure = `Le départ doit être au moins ${MIN_ADVANCE_HOURS}h après l'arrivée`;
            }
        } else if (form.departure <= form.arrival) {
            errs.departure = "Départ invalide";
        }
    };

    const validateStep1 = () => {
        const errs: Record<string, string> = {};
        const now = new Date();
        checkArrival(errs, now);
        checkDeparture(errs);
        setErrorsStep1(errs);
        if (Object.keys(errs).length === 0) goToStep(1);
    };

    const validateRoom = (r: RoomParams): Record<string, string> => {
        const e: Record<string, string> = {};
        if (!r.type) e.type = "Type obligatoire";
        if (r.type !== "suite" && r.type !== "" && !r.clim) {
            e.clim = "Option obligatoire";
        }

        const totalGuests = (r.adults || 0) + (r.children || 0);
        switch (r.type) {
            case "simple":
                if (totalGuests > 2) e.cap = "Max 2 pers. au total";
                break;
            case "double":
                if (totalGuests > 4) e.cap = "Max 4 pers. au total";
                break;
            case "familiale":
                if (totalGuests > 6) e.cap = "Max 6 pers. au total";
                break;
            case "suite":
                if ((r.adults || 0) > 2) e.cap = "Max 2 adultes";
                if ((r.children || 0) > 2) {
                    e.cap = (e.cap ? `${e.cap} & ` : "") + "Max 2 enfants";
                }
                break;
            default:
                break;
        }
        return e;
    };

    const validateStep2 = () => {
        const errs: Record<string, Record<string, string>> = {};
        const keys = Object.keys(form.rooms);
        let firstErrorIdx = -1;
        keys.forEach((key, idx) => {
            const r = form.rooms[key];
            const roomErrors = validateRoom(r);
            if (Object.keys(roomErrors).length) {
                errs[key] = roomErrors;
                if (firstErrorIdx === -1) firstErrorIdx = idx;
            }
        });
        setErrorsStep2(errs);
        if (firstErrorIdx !== -1) {
            setActiveRoomIndex(firstErrorIdx);
            return;
        }
        goToStep(2);
    };

    const validateStep4 = async () => {
        const errs: Record<string, string> = {};
        if (form.customer.name.trim().length < 2) {
            errs.name = "Nom complet obligatoire (min. 2 caractères)";
        }
        if (!form.customer.email?.trim()) errs.email = "Email obligatoire";
        else {
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
            if (!emailRegex.test(form.customer.email.trim())) errs.email = "Email invalide";
        }
        const phoneDigits = form.customer.phone.replace(/\D/g, "");
        if (!form.customer.phone.trim()) {
            errs.phone = "Téléphone obligatoire";
        } else if (phoneDigits.length < 8 || phoneDigits.length > 15) {
            errs.phone = "Numéro de téléphone invalide (8 à 15 chiffres)";
        }
        setErrorsStep4(errs);
        if (Object.keys(errs).length > 0) return;

        setIsVerifying(true);
        setSubmitError(null);
        try {
            const res = await fetch("/api/bookings/verify/", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    arrival: form.arrival ? form.arrival.toISOString() : null,
                    departure: form.departure ? form.departure.toISOString() : null,
                    numRooms: form.numRooms,
                    rooms: form.rooms,
                    offerSlug: selectedOffer?.slug ?? null,
                    offerPrice: selectedOffer?.price,
                    promoCode: appliedPromoCode,
                    total: displayTotal,
                }),
            });
            const data = await res.json();
            if (!res.ok || !data?.success) {
                const msg =
                    data?.error ||
                    "Impossible de vérifier le tarif côté serveur.";
                setSubmitError(msg);
                toast.error(msg);
                return;
            }
            if (data?.verified) {
                setPricingEstimate({
                    subtotalBeforeDiscount: Number(data.verified.subtotalBeforeDiscount || total),
                    discountAmount: Number(data.verified.discountAmount || 0),
                    verifiedTotal: Number(data.verified.verifiedTotal || total),
                    appliedPromotion: data.verified.appliedPromotion || null,
                });
            }
        } catch (err) {
            const msg =
                err instanceof Error
                    ? err.message
                    : "Erreur de vérification tarifaire";
            setSubmitError(msg);
            toast.error(msg);
            return;
        } finally {
            setIsVerifying(false);
        }

        const num = generateReservationNumber();
        setReservationNumber(num);
        setConfirmedBooking(null);
        setEmailReceipt(null);
        setIdempotencyKey(generateClientIdempotencyKey());
        goToStep(4);
    };

    const openPrintWindow = async (numParam?: string): Promise<void> => {
        const num = numParam ?? reservationNumber ?? generateReservationNumber();
        const phoneContact =
            defaultContactInfos.find((c) => c.type === "phone")?.value ||
            defaultContactInfos.find((c) => c.type === "whatsapp")?.value ||
            "";
        const emailContact =
            defaultContactInfos.find((c) => c.type === "email")?.value || "";
        const location =
            defaultContactInfos.find((c) => c.type === "location")?.value || "";

        let qrUrl: string | undefined;
        try {
            qrUrl = await QRCode.toDataURL(num, { width: 300, margin: 1 });
        } catch (err) {
            const msg = err instanceof Error ? `: ${err.message}` : "";
            setSubmitError(`Impossible de générer le QR code${msg}`);
            toast.error(`Impossible de générer le QR code${msg}`);
            qrUrl = undefined;
        }

        const style = `
            <style>
                body { font-family: Arial, sans-serif; color: #222; padding: 20px; }
                .page { page-break-after: always; width: 210mm; max-width: 100%; margin: 0 auto; }
                .center { text-align: center; }
                .qr { width: 300px; height: 300px; margin: 20px auto; }
                .company { margin-bottom: 12px; }
                table { width: 100%; border-collapse: collapse; margin-top: 12px; }
                th, td { padding: 8px; border: 1px solid #ddd; }
                tfoot td { font-weight: bold; }
                @media print { .page { page-break-after: always; } }
            </style>
        `;

        const nightsLocal = nights;
        const roomsHtml = Object.entries(form.rooms)
            .map(([roomKey, r]) => {
                const price = getRoomUnitPrice(roomKey, r);
                const confort = getConfortLabel(r);
                const offerTag =
                    selectedOffer && roomKey === "room1"
                        ? ` — Offre : ${selectedOffer.title}`
                        : "";
                return `<tr><td>${r.type.toUpperCase()} ${confort}${offerTag}<br/><small>${r.adults} Adulte(s) / ${r.children} Enfant(s)</small></td><td class="text-center">${nightsLocal}</td><td class="text-end">${formatConverted(price * nightsLocal)}</td></tr>`;
            })
            .join("");

        const extrasHtml = extrasList
            .map((ex) => {
                const isIncludedBySuite =
                    hasSuite &&
                    (ex.name === "Piscine" || ex.name === "Salle de sport");
                if (isIncludedBySuite) {
                    return `<tr><td colspan="3">Extra : ${ex.name} <strong>(Inclus avec la suite)</strong></td></tr>`;
                }
                if (!form.extras.includes(ex.name)) return "";
                const qty = Math.max(1, extrasQty[ex.name] ?? totalPeople);
                return `<tr><td colspan="3">Extra : ${ex.name} (Payé sur place) - ${qty} personne(s)</td></tr>`;
            })
            .join("");

        const totalLocal = displayTotal;
        const promoRowPrint =
            activePromo && displayDiscount > 0
                ? `<tr><td colspan="2" class="text-end">Remise (${activePromo.title}${activePromo.promoCode ? ` · ${activePromo.promoCode}` : ""})</td><td class="text-end">-${formatConverted(displayDiscount)}</td></tr>`
                : "";

        const rulesHtml = `
            <div style="margin-top:12px;font-size:13px;color:#333;">
                <h4 style="margin-bottom:6px;">Règles</h4>
                <ul>
                    <li>Les extras sélectionnés sont payés sur place à la demande et ne sont pas inclus dans le total ci-dessus.</li>
                    <li>La Piscine et la Salle de sport sont incluses automatiquement si une <strong>suite</strong> est réservée.</li>
                    <li>Le total indiqué sur cette proforma correspond uniquement aux chambres (TTC non compris de services supplémentaires payés sur place).</li>
                </ul>
            </div>
        `;

        const invoiceHtml = `
            <div class="page">
                <h2 class="center">FACTURE PROFORMA</h2>
                <div><strong>Client :</strong> ${form.customer.name} ${form.customer.email ? `| ${form.customer.email}` : ""} | <strong>Période :</strong> ${nightsLocal} nuit(s)</div>
                ${selectedOffer ? `<div><strong>Offre sélectionnée :</strong> ${selectedOffer.title} (${formatConverted(selectedOffer.price)} ${selectedOffer.per})</div>` : ""}
                <table>
                    <thead><tr><th>Désignation</th><th>Nuits</th><th class="text-end">HT</th></tr></thead>
                    <tbody>
                        ${roomsHtml}
                        ${extrasHtml}
                    </tbody>
                    <tfoot>
                        <tr><td colspan="2" class="text-end">Sous-total HT</td><td class="text-end">${formatConverted(displaySubtotal)}</td></tr>
                        ${promoRowPrint}
                        <tr><td colspan="2" class="text-end">TVA (0%)</td><td class="text-end">${formatConverted(0)}</td></tr>
                        <tr><td colspan="2" class="text-end">TOTAL TTC</td><td class="text-end">${formatConverted(totalLocal)}</td></tr>
                    </tfoot>
                </table>
                    ${rulesHtml}
            </div>
        `;

        const firstPageHtml = `
            <div class="page center">
                <div class="company">
                    <h1>Réservation</h1>
                    <div>${phoneContact ? `Tel: ${phoneContact}` : ""} ${emailContact ? ` | Email: ${emailContact}` : ""}</div>
                    <div>${location}</div>
                </div>
                <div><strong>Réservation N° :</strong> ${num}</div>
                <div class="qr"><img src="${qrUrl}" alt="QR" style="width:300px;height:300px;"/></div>
                <div><strong>Client :</strong> ${form.customer.name}</div>
                <div><strong>Période :</strong> ${form.arrival ? form.arrival.toLocaleString() : "N/A"} - ${form.departure ? form.departure.toLocaleString() : "N/A"}</div>
                <div><strong>Nombre total de personnes :</strong> ${totalPeople}</div>
            </div>
        `;

        const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Impression réservation</title>${style}</head><body>${firstPageHtml}${invoiceHtml}</body></html>`;

        const w = window.open("", "_blank", "noopener,noreferrer");
        if (!w) {
            setSubmitError(
                "Impossible d'ouvrir la fenêtre d'impression (popup bloquée)"
            );
            toast.error(
                "Impossible d'ouvrir la fenêtre d'impression (popup bloquée)"
            );
            return;
        }
        const blob = new Blob([html], { type: "text/html" });
        w.location.href = URL.createObjectURL(blob);
        w.focus();
        setTimeout(() => {
            try {
                w.print();
            } catch (err) {
                const msg = String(err);
                setSubmitError(`Erreur lors de l'impression: ${msg}`);
                toast.error(`Erreur d'impression: ${msg}`);
            }
        }, 500);
    };

    function generateWhatsappMessage(num: string): string {
        const arrivalStr = form.arrival ? form.arrival.toLocaleString() : "N/A";
        const departureStr = form.departure
            ? form.departure.toLocaleString()
            : "N/A";
        let msg = `*NOUVELLE RÉSERVATION - ${num}*\n\n`;
        msg += `👤 *Client :* ${form.customer.name}\n`;
        msg += `📞 *Tel :* ${form.customer.phone}\n`;
        if (form.customer.email) msg += `📧 *Email :* ${form.customer.email}\n`;
        msg += `\n📅 *Séjour :* Du ${arrivalStr} au ${departureStr}\n`;
        msg += `🌙 *Nuits :* ${nights}\n`;
        msg += `👥 *Nombre total de personnes :* ${Math.max(0, totalPeople)}\n\n`;
        if (selectedOffer) {
            msg += `\n🏷️ *Offre sélectionnée :* ${selectedOffer.title} (${formatConverted(selectedOffer.price)} ${selectedOffer.per})\n`;
        }
        msg += `\n🏨 *Détails des chambres :*\n`;
        Object.entries(form.rooms).forEach(([roomKey, r], i) => {
            const confort = getConfortLabel(r);
            const offerSuffix =
                selectedOffer && roomKey === "room1"
                    ? ` [Offre: ${selectedOffer.title}]`
                    : "";
            msg += `- Chambre ${i + 1}: ${r.type.toUpperCase()} (${confort})${offerSuffix} - ${r.adults}A/${r.children}E\n`;
        });
        const included = hasSuite ? ["Piscine", "Salle de sport"] : [];
        if (included.length > 0) {
            msg += `\n✨ *Extras inclus :* ${included.join(", ")}\n`;
        }
        const paidExtras = form.extras.filter((e) => !included.includes(e));
        if (paidExtras.length > 0) {
            msg += `\n✨ *Extras (payés sur place) :*\n`;
            paidExtras.forEach((name) => {
                const qty = Math.max(1, extrasQty[name] ?? totalPeople);
                msg += `- ${name} : ${qty} personne(s)\n`;
            });
        }
        if (activePromo && displayDiscount > 0) {
            msg += `\n🏷️ *Promotion appliquée :* ${activePromo.title} (-${formatConverted(displayDiscount)})\n`;
        }
        msg += `\n💰 *TOTAL TTC (chambres seulement) :* ${formatConverted(displayTotal)}`;
        return msg;
    }

    function generateLabel(): string {
        const roomsCount =
            form.numRooms || Object.keys(form.rooms).length || 1;
        const arrival = form.arrival;
        const arrivalDay = arrival
            ? arrival.toLocaleDateString("fr-FR", {
                  weekday: "long",
                  day: "2-digit",
                  month: "2-digit",
                  year: "numeric",
              })
            : "date inconnue";
        let arrivalTime = "";
        if (arrival) {
            const t = arrival.toLocaleTimeString("fr-FR", {
                hour: "2-digit",
                minute: "2-digit",
            });
            arrivalTime = ` à ${t
                .replace(":", "h ")
                .replace(/^(\d{1,2}h )0?(\d{2})$/, "$1$2 mn")}`;
        }
        const chambresLabel =
            roomsCount > 1 ? `${roomsCount} chambres` : `${roomsCount} chambre`;
        return `Réservation de ${chambresLabel} pour ${arrivalDay}${arrivalTime}`;
    }

    function generatePrivateNoteHtml(num?: string): string {
        const arrival = form.arrival;
        const departure = form.departure;
        const arrivalDate = arrival
            ? arrival.toLocaleDateString("fr-FR", {
                  day: "2-digit",
                  month: "2-digit",
                  year: "numeric",
              })
            : "N/A";
        const departureDate = departure
            ? departure.toLocaleDateString("fr-FR", {
                  day: "2-digit",
                  month: "2-digit",
                  year: "numeric",
              })
            : "N/A";
        const arrivalTime = arrival
            ? arrival
                  .toLocaleTimeString("fr-FR", {
                      hour: "2-digit",
                      minute: "2-digit",
                  })
                  .replace(":", "h ")
                  .replace(/^(\d{1,2}h )0?(\d{2})$/, "$1$2 mn")
            : "";
        const nightsLocal = nights;

        const phoneContact =
            defaultContactInfos.find((c) => c.type === "phone")?.value ||
            defaultContactInfos.find((c) => c.type === "whatsapp")?.value ||
            "";
        const emailContact =
            defaultContactInfos.find((c) => c.type === "email")?.value || "";
        const location =
            defaultContactInfos.find((c) => c.type === "location")?.value || "";

        const roomsRows = Object.entries(form.rooms)
            .map(([k, r], idx) => {
                const confort = getConfortLabel(r);
                const label = r.type ? r.type.toUpperCase() : "NON DÉFINI";
                const offerSuffix =
                    selectedOffer && k === "room1"
                        ? ` — Offre : ${selectedOffer.title}`
                        : "";
                return `<tr>\n<th scope="row" style="background-color:#f4f4f4">Chambre :</th>\n<td>${label} ${confort}${offerSuffix} (Chambre ${idx + 1})</td>\n</tr>`;
            })
            .join("\n");
        const offerRowHtml = selectedOffer
            ? `<tr>\n<th scope="row" style="background-color:#f4f4f4"><strong>Offre sélectionnée :</strong></th>\n<td>${selectedOffer.title} (${formatConverted(selectedOffer.price)} ${selectedOffer.per})</td>\n</tr>`
            : "";

        const included = hasSuite ? ["Piscine", "Salle de sport"] : [];
        const extrasIncluded = included.length
            ? `<p><strong>Extras inclus :</strong> ${included.join(", ")}</p>`
            : "";
        const paidExtrasList = form.extras.filter(
            (e) => !included.includes(e)
        );
        const paidExtrasRows = paidExtrasList.length
            ? "<ul>" +
              paidExtrasList
                  .map((name) => {
                      const qty = Math.max(1, extrasQty[name] ?? totalPeople);
                      return `<li>${name} : ${qty} personne(s)</li>`;
                  })
                  .join("") +
              "</ul>"
            : "<p>Aucun extra payé sur place sélectionné.</p>";

        return `
            <div style="margin-left:0; margin-right:0"><!-- Header -->
            <h1 style="margin-left:0; margin-right:0; text-align:center">Hôtel Le Pays - Réservation</h1>
            
            <div style="text-align:center">${phoneContact ? `Tel: ${phoneContact}` : ""} ${emailContact ? ` | Email: ${emailContact}` : ""}${location ? ` | ${location}` : ""}</div>
            <div style="text-align:center"><strong>Réservation N° :</strong> ${num ?? reservationNumber ?? ""}</div>
            
            <div style="margin-left:auto; margin-right:auto">
            <div>
            <p style="text-align:center"><strong>&nbsp;</strong>Confortable et avec un service de qualité.<br />
            <br />
            &nbsp;</p>
            </div>
            <!-- Détails de la Réservation -->
            
            <div>
            <h2 style="text-align:center">Détails de la Réservation</h2>
            
            <table style="border-collapse:collapse; border-color:#dddddd; margin-bottom:20px; text-align:left; width:60%">
            	${offerRowHtml}
            	${roomsRows}
            	<tr>
            		<th scope="row" style="background-color:#f4f4f4"><strong>Date d'arrivée :</strong></th>
            		<td>${arrivalDate} ${arrivalTime}</td>
            	</tr>
            	<tr>
            		<th scope="row" style="background-color:#f4f4f4"><strong>Date de départ :</strong></th>
            		<td>${departureDate}</td>
            	</tr>
            	<tr>
            		<th scope="row" style="background-color:#f4f4f4"><strong>Nuits :</strong></th>
            		<td>${nightsLocal}</td>
            	</tr>
            	<tr>
            		<th scope="row" style="background-color:#f4f4f4"><strong>Nombre total de personnes :</strong></th>
            		<td>${Math.max(0, totalPeople)}</td>
            	</tr>
            </table>
            </div>
            <!-- Extras -->
            <div>
            ${extrasIncluded}
            <h3 style="text-align:center">Extras (payés sur place)</h3>
            ${paidExtrasRows}
            </div>
            <!-- Conditions de Réservation -->
            
            <div>
            <h2 style="text-align:center">Conditions de Réservation</h2>
            
            <ul style="list-style-type:disc">
            	<li><strong>Annulation gratuite :</strong> Jusqu'à 5 jours avant l'arrivée.</li>
            	<li><strong>Annulation après la date limite :</strong> Frais d'annulation de 50% du montant total.</li>
            	<li><strong>Paiement :</strong> Le paiement complet est dû à l'arrivée. Les extras choisis sont payés sur place.</li>
            	<li><strong>Heure d'arrivée :</strong> À partir de 14h00.</li>
            	<li><strong>Heure de départ :</strong> Avant 11h00.</li>
            </ul>
            
            <hr /></div>
            <!-- Informations de Contact -->
            
            <div>
            <h2 style="text-align:center">Informations de Contact</h2>
            
            <table style="border-collapse:collapse; border-color:#dddddd; margin-top:20px; text-align:left; width:70%">
            	<tr>
            		<td style="vertical-align:top; width:33%">
            		<h3 style="margin-left:0; margin-right:0">Contactez-nous</h3>
            
            		<p><strong>Téléphone :</strong> ${phoneContact}</p>
            
            		<p><strong>Email :</strong> ${emailContact}</p>
            		</td>
            		<td style="vertical-align:top; width:33%">
            		<h3 style="margin-left:0; margin-right:0">Horaires d'ouverture</h3>
            
            		<p><strong>Lundi - Dimanche :</strong> 8:00 h - 23:30</p>
            
            		<p><strong>Réception :</strong> 24/24</p>
            		</td>
            		<td style="vertical-align:top; width:33%">
            		<h3 style="margin-left:0; margin-right:0">WhatsApp</h3>
            
            		<p><strong>Numéro :</strong> ${phoneContact}</p>
            		</td>
            	</tr>
            	<tr>
            		<td colspan="2" rowspan="1" style="text-align:right; vertical-align:top; width:33%"><br />
            		<br />
            		<br />
            		&copy; 2026 Hôtel Le Pays - Sendou, Sénégal</td>
            		<td style="vertical-align:top; width:33%">&nbsp;</td>
            	</tr>
            </table>
            </div>
            </div>
            </div>
            <!-- Footer -->
            
            <p style="margin-left:0; margin-right:0">&nbsp;</p>`;
    }

    const submitReservation = async (): Promise<string> => {
        const num = reservationNumber ?? generateReservationNumber();
        setReservationNumber(num);

        const extrasDetailed = extrasList
            .filter((ex) => {
                const isIncludedBySuite =
                    hasSuite &&
                    (ex.name === "Piscine" || ex.name === "Salle de sport");
                return isIncludedBySuite || form.extras.includes(ex.name);
            })
            .map((ex) => {
                const isIncludedBySuite =
                    hasSuite &&
                    (ex.name === "Piscine" || ex.name === "Salle de sport");
                const qty = Math.max(1, extrasQty[ex.name] ?? totalPeople);
                return {
                    name: ex.name,
                    unitPrice: isIncludedBySuite ? 0 : ex.price,
                    qty,
                    total: isIncludedBySuite ? 0 : ex.price * qty,
                    paidOnSite: !isIncludedBySuite,
                };
            });

        const basePayload = {
            reservationNumber: num,
            idempotencyKey,
            customer: {
                ...form.customer,
                name: form.customer.name.trim(),
                email: (form.customer.email || "").trim(),
                phone: form.customer.phone.trim(),
            },
            arrival: form.arrival ? form.arrival.toISOString() : null,
            departure: form.departure ? form.departure.toISOString() : null,
            nights: nights,
            status: 0,
            note_private: generatePrivateNoteHtml(num),
            label: generateLabel(),
            numRooms: Math.min(20, Math.max(1, Number(form.numRooms || 1))),
            rooms: form.rooms,
            extras: extrasDetailed,
            promoCode: appliedPromoCode,
            total: displayTotal,
            offerSlug: selectedOffer?.slug ?? null,
            offerPrice: selectedOffer?.price,
            offer: selectedOffer ?? null,
            currency: {
                code: currency.code,
                symbol: currency.symbol,
                totalConverted: (function (x) {
                    const xofRate =
                        currencies.find((c) => c.code === "XOF")?.rateToEUR ??
                        655.957;
                    const eur = x / xofRate;
                    const target = eur * (currency.rateToEUR ?? 1);
                    return currency.code === "XOF"
                        ? Math.round(target)
                        : Number(target.toFixed(2));
                })(displayTotal),
            },
            createdAt: new Date().toISOString(),
        } as const;

        setSubmitError(null);

        let serverReservation: StoredReservation | null = null;
        let receiptSummary: EmailReceiptSummary | null = null;
        let serverWhatsappUrl: string | null = null;

        try {
            const localRes = await fetch("/api/bookings/", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Idempotency-Key": idempotencyKey,
                },
                body: JSON.stringify(basePayload),
            });
            let localData: {
                success?: boolean;
                error?: string;
                data?: {
                    persisted?: boolean;
                    reservation?: StoredReservation;
                    emailReceipt?: EmailReceiptSummary;
                    whatsappUrl?: string;
                };
            } | null = null;

            try {
                localData = await localRes.json();
            } catch {
                localData = null;
            }

            const persistedOk = Boolean(
                localRes.ok &&
                    localData?.success &&
                    localData?.data?.persisted === true &&
                    localData?.data?.reservation?.reservationNumber
            );

            if (!persistedOk) {
                const errMsg =
                    localData?.error ||
                    "Échec de l'enregistrement de la réservation en base de données. Aucune redirection WhatsApp n'a été effectuée.";
                setSubmitError(errMsg);
                toast.error(errMsg);
                throw new Error(errMsg);
            }

            serverReservation = localData!.data!.reservation!;
            if (localData?.data?.emailReceipt) {
                receiptSummary = localData.data.emailReceipt;
                setEmailReceipt(receiptSummary);
            }
            if (typeof localData?.data?.whatsappUrl === "string" && localData.data.whatsappUrl.startsWith("https://wa.me/")) {
                serverWhatsappUrl = localData.data.whatsappUrl;
            }
        } catch (err) {
            const msg =
                err instanceof Error
                    ? err.message
                    : "Erreur réseau lors de l'enregistrement de la réservation. Veuillez réessayer.";
            setSubmitError(msg);
            toast.error(msg);
            throw err;
        }

        const officialNumber = serverReservation.reservationNumber;
        setReservationNumber(officialNumber);

        saveStoredUserProfile({
            name: form.customer.name.trim(),
            email: (form.customer.email || "").trim(),
            phone: form.customer.phone.trim(),
            whatsapp: Boolean(form.customer.whatsapp),
        });
        upsertStoredReservation(serverReservation);

        // Construire l'URL WhatsApp officielle uniquement APRÈS confirmation de l'enregistrement en base
        const hotelContact =
            defaultContactInfos.find((c) => c.type === "whatsapp") ??
            defaultContactInfos.find((c) => c.link?.includes("wa.me"));
        const rawPhone =
            hotelContact?.number ||
            hotelContact?.link?.replace(/.*wa.me\//, "") ||
            "221775464283";
        const phoneNumber = rawPhone.replace(/\D/g, "") || "221775464283";
        const whatsappMessage = generateWhatsappMessage(officialNumber);
        const encodedMessage = encodeURIComponent(whatsappMessage);
        const whatsappUrl =
            serverWhatsappUrl || `https://wa.me/${phoneNumber}?text=${encodedMessage}`;

        setConfirmedBooking({
            reservationNumber: officialNumber,
            whatsappUrl,
            emailReceipt: receiptSummary,
        });

        if (receiptSummary?.userSent) {
            toast.success(
                `Réservation ${officialNumber} enregistrée et reçu envoyé à ${receiptSummary.userEmail}.`
            );
        } else if (receiptSummary?.adminSent) {
            toast.success(
                `Réservation ${officialNumber} enregistrée dans votre dossier.`
            );
        } else {
            toast.success(
                `Réservation ${officialNumber} enregistrée en base de données.`
            );
        }

        // Redirection vers WhatsApp strictement après confirmation d'enregistrement réussi
        if (typeof window !== "undefined") {
            const win = window.open(whatsappUrl, "_blank", "noopener,noreferrer");
            if (!win) {
                toast.info(
                    "Réservation enregistrée. Cliquez sur « Ouvrir WhatsApp » ci-dessous pour finaliser l'envoi."
                );
            }
        }

        return officialNumber;
    };

    const handleConfirmAndPrint = async () => {
        if (isSubmitting) return;
        if (confirmedBooking) {
            if (typeof window !== "undefined") {
                window.open(confirmedBooking.whatsappUrl, "_blank", "noopener,noreferrer");
            }
            return;
        }
        setIsSubmitting(true);
        try {
            await submitReservation();
        } catch {
            // submitError + toast déjà affichés, aucune redirection WhatsApp exécutée
        } finally {
            setIsSubmitting(false);
        }
    };

    const handlePrimaryAction = () => {
        if (step === 0) validateStep1();
        else if (step === 1) validateStep2();
        else if (step === 2) goToStep(3);
        else if (step === 3) void validateStep4();
        else if (step === 4) void handleConfirmAndPrint();
    };

    const primaryActionLabel = (() => {
        if (step === 3) return isVerifying ? "Vérification..." : "Générer Facture";
        if (step === 4) {
            if (confirmedBooking) return "Ouvrir WhatsApp";
            return isSubmitting ? "Enregistrement..." : "Confirmer & WhatsApp";
        }
        return "Continuer";
    })();

    const primaryActionDisabled =
        (step === 3 && isVerifying) || (step === 4 && isSubmitting);

    const roomKeys = Object.keys(form.rooms);
    const safeRoomIndex = Math.min(
        activeRoomIndex,
        Math.max(0, roomKeys.length - 1)
    );
    const activeRoomKey = roomKeys[safeRoomIndex] ?? "room1";
    const activeRoom = form.rooms[activeRoomKey];

    const summaryDetails = (
        <div className="space-y-3">
            <div className="space-y-1.5 text-xs sm:text-sm">
                <div className="flex items-center justify-between text-[#6B6056]">
                    <span>Arrivée</span>
                    <span className="font-semibold text-[#1C1714] tabular-nums">
                        {formatDateShort(form.arrival)}
                    </span>
                </div>
                <div className="flex items-center justify-between text-[#6B6056]">
                    <span>Départ</span>
                    <span className="font-semibold text-[#1C1714] tabular-nums">
                        {formatDateShort(form.departure)}
                    </span>
                </div>
                <div className="flex items-center justify-between text-[#6B6056]">
                    <span className="inline-flex items-center gap-1.5">
                        <BedDouble className="w-4 h-4 text-[#8F6516]" aria-hidden="true" />
                        <span>Chambres</span>
                    </span>
                    <span className="font-semibold text-[#1C1714] tabular-nums">
                        {form.numRooms}
                    </span>
                </div>
                <div className="flex items-center justify-between text-[#6B6056]">
                    <span className="inline-flex items-center gap-1.5">
                        <Users className="w-4 h-4 text-[#8F6516]" aria-hidden="true" />
                        <span>Voyageurs</span>
                    </span>
                    <span className="font-semibold text-[#1C1714] tabular-nums">
                        {Math.max(1, totalPeople)}
                    </span>
                </div>
            </div>

            {Object.entries(form.rooms).some(([, r]) => Boolean(r.type)) && (
                <div className="pt-2.5 border-t border-[#E6E2DC] space-y-1.5">
                    {Object.entries(form.rooms).map(([roomKey, r], idx) => {
                        if (!r.type) return null;
                        const p = getRoomUnitPrice(roomKey, r);
                        return (
                            <div
                                key={roomKey}
                                className="flex items-center justify-between text-xs text-[#1C1714]"
                            >
                                <span className="truncate pr-2">
                                    Ch. {idx + 1} · {r.type.toUpperCase()} ({getConfortLabel(r)})
                                </span>
                                <span className="font-semibold tabular-nums shrink-0">
                                    {formatConverted(p * nights)}
                                </span>
                            </div>
                        );
                    })}
                </div>
            )}

            {(hasSuite || form.extras.length > 0) && (
                <div className="pt-2.5 border-t border-[#E6E2DC] space-y-1">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B6056]">
                        Options sélectionnées
                    </div>
                    {extrasList.map((ex) => {
                        const included =
                            hasSuite &&
                            (ex.name === "Piscine" || ex.name === "Salle de sport");
                        if (!included && !form.extras.includes(ex.name)) return null;
                        return (
                            <div
                                key={ex.name}
                                className="flex items-center justify-between text-xs text-[#6B6056]"
                            >
                                <span className="truncate pr-2">{ex.name}</span>
                                <span className="font-medium shrink-0">
                                    {included ? "Inclus suite" : "Sur place"}
                                </span>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );

    const summaryFooter = (
        <div className="space-y-2.5">
            {activePromo && displayDiscount > 0 && (
                <div className="pt-2 border-t border-[#E6E2DC] flex items-center justify-between text-xs text-emerald-800 font-semibold">
                    <span className="inline-flex items-center gap-1.5 truncate pr-2">
                        <Tag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{activePromo.title}</span>
                    </span>
                    <span className="tabular-nums shrink-0">
                        -{formatConverted(displayDiscount)}
                    </span>
                </div>
            )}
            <div className="pt-2.5 border-t border-[#E6E2DC] flex items-baseline justify-between">
                <div>
                    <div className="text-xs font-medium text-[#6B6056]">
                        Total estimé chambres
                    </div>
                    <div className="text-[11px] text-[#8A7F74]">
                        Paiement à l&apos;arrivée
                    </div>
                </div>
                <div className="text-right">
                    {displayDiscount > 0 && (
                        <div className="text-[11px] text-[#8A7F74] line-through tabular-nums">
                            {formatConverted(displaySubtotal)}
                        </div>
                    )}
                    <div className="text-xl font-bold text-[#5A0A0A] tabular-nums">
                        {formatConverted(displayTotal)}
                    </div>
                </div>
            </div>

            <div className="pt-2 border-t border-[#F0ECE6] space-y-1.5 text-xs text-[#6B6056]">
                <div className="flex items-center gap-2">
                    <ShieldCheck
                        className="w-4 h-4 text-emerald-700 shrink-0"
                        aria-hidden="true"
                    />
                    <span>
                        Annulation gratuite jusqu&apos;à 5 jours avant l&apos;arrivée
                    </span>
                </div>
                <div className="flex items-center gap-2">
                    <Clock
                        className="w-4 h-4 text-[#8F6516] shrink-0"
                        aria-hidden="true"
                    />
                    <span>Réception ouverte 24h/24 à Sendou</span>
                </div>
            </div>
        </div>
    );

    return (
        <div
            id="reservation-wizard-top"
            className="font-booking-sans w-full max-w-6xl mx-auto px-2.5 sm:px-5 lg:px-6 lg:py-3.5 xl:py-4 flex-1 min-h-0 flex flex-col"
        >
            <ToastContainer
                position="top-right"
                autoClose={5000}
                hideProgressBar={false}
                newestOnTop
                closeOnClick
                rtl={false}
                pauseOnFocusLoss
                draggable
                pauseOnHover
            />

            {/* Barre d'application Mobile compacte (shrink-0, zéro scroll de page) */}
            <header className="lg:hidden shrink-0 -mx-2.5 sm:-mx-5 px-3 sm:px-5 pt-2 pb-2 bg-white/95 border-b border-[#E6E2DC]">
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                        <Link
                            href="/"
                            aria-label="Retour à l'accueil"
                            className="w-9 h-9 rounded-xl border border-[#E6E2DC] bg-[#FAF8F5] flex items-center justify-center text-[#1C1714] shrink-0 text-decoration-none"
                        >
                            <Home className="w-4 h-4 text-[#5A0A0A]" aria-hidden="true" />
                        </Link>
                        <div className="min-w-0">
                            <div className="font-booking-serif text-sm sm:text-base font-bold text-[#1C1714] truncate leading-tight">
                                Réservation · Le Pays
                            </div>
                            <div className="text-[11px] font-medium text-[#6B6056] flex items-center gap-1 mt-0.5 truncate">
                                <span className="font-semibold text-[#5A0A0A] tabular-nums shrink-0">
                                    Étape {step + 1}/5
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="truncate">{STEPS[step].label}</span>
                            </div>
                        </div>
                    </div>
                    <CurrencySelector compact idSuffix="mobile" />
                </div>
                <div
                    className="mt-1.5 h-1 w-full rounded-full bg-[#E6E2DC] overflow-hidden"
                    role="progressbar"
                    aria-valuenow={step + 1}
                    aria-valuemin={1}
                    aria-valuemax={STEPS.length}
                >
                    <div
                        className="h-full rounded-full bg-[#5A0A0A] transition-all duration-300"
                        style={{
                            width: `${((step + 1) / STEPS.length) * 100}%`,
                        }}
                    />
                </div>
            </header>

            {/* En-tête Desktop Condensé + Stepper Horizontal (shrink-0) */}
            <header className="hidden lg:block shrink-0 mb-3">
                <div className="flex items-center justify-between gap-4 pb-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                        <Link
                            href="/"
                            aria-label="Retour au site de l'hôtel"
                            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-[#E6E2DC] bg-white text-xs font-semibold text-[#1C1714] hover:border-[#8F6516] transition shrink-0 text-decoration-none"
                        >
                            <Home className="w-3.5 h-3.5 text-[#5A0A0A]" aria-hidden="true" />
                            <span>Accueil</span>
                        </Link>
                        <h1 className="font-booking-serif text-xl xl:text-2xl font-bold text-[#1C1714] m-0 tracking-tight truncate">
                            Hôtel Le Pays · Sendou — Système de réservation
                        </h1>
                        {offerSlugLabel && !selectedOffer && (
                            <span className="text-xs text-[#6B6056] truncate">
                                ({offerSlugLabel})
                            </span>
                        )}
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                        {selectedOffer && (
                            <div className="inline-flex items-center gap-2 rounded-xl border border-amber-200/90 bg-amber-50/80 px-3 min-h-[38px] text-xs text-[#1C1714]">
                                <Sparkles
                                    className="w-3.5 h-3.5 text-[#5A0A0A] shrink-0"
                                    aria-hidden="true"
                                />
                                <span className="font-semibold truncate max-w-[150px]">
                                    {selectedOffer.title}
                                </span>
                                <span className="font-bold text-[#5A0A0A] tabular-nums">
                                    {formatConverted(selectedOffer.price)}
                                </span>
                                <Link
                                    href="/pricing/"
                                    className="ml-1 text-[11px] font-semibold text-[#5A0A0A] underline hover:opacity-80 text-decoration-none"
                                >
                                    Changer
                                </Link>
                            </div>
                        )}
                        <CurrencySelector compact idSuffix="desktop" />
                    </div>
                </div>

                {/* Stepper horizontal compact 5 étapes */}
                <nav
                    aria-label="Étapes de réservation"
                    className="grid grid-cols-5 gap-2"
                >
                    {STEPS.map((s) => {
                        const isActive = step === s.id;
                        const isCompleted = step > s.id;
                        const isReachable = s.id <= maxReachedStep && s.id !== 4;
                        return (
                            <button
                                key={s.id}
                                type="button"
                                disabled={!isReachable && !isActive}
                                onClick={() => {
                                    if (isReachable) goToStep(s.id);
                                }}
                                aria-current={isActive ? "step" : undefined}
                                className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-all ${
                                    isActive
                                        ? "bg-[#5A0A0A] border-[#5A0A0A] text-white shadow-xs"
                                        : isCompleted
                                        ? "bg-white border-[#E6E2DC] text-[#1C1714] hover:border-[#8F6516] cursor-pointer"
                                        : "bg-white/60 border-[#E6E2DC] text-[#8A7F74] cursor-not-allowed"
                                }`}
                            >
                                <span
                                    className={`w-6 h-6 rounded-lg flex items-center justify-center text-[11px] font-bold tabular-nums shrink-0 ${
                                        isActive
                                            ? "bg-white/15 text-white"
                                            : isCompleted
                                            ? "bg-emerald-50 text-emerald-700"
                                            : "bg-[#FAF8F5] text-[#8A7F74]"
                                    }`}
                                >
                                    {isCompleted ? (
                                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                    ) : (
                                        s.code
                                    )}
                                </span>
                                <span className="text-xs font-semibold truncate">
                                    {s.shortLabel}
                                </span>
                            </button>
                        );
                    })}
                </nav>
            </header>

            {/* Bannière Offre compacte sur Mobile uniquement */}
            {selectedOffer && (
                <div
                    className="lg:hidden shrink-0 mt-2 flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/85 px-3 py-1.5 text-xs text-[#1C1714]"
                    role="status"
                >
                    <div className="flex items-center gap-1.5 min-w-0">
                        <Sparkles
                            className="w-3.5 h-3.5 text-[#5A0A0A] shrink-0"
                            aria-hidden="true"
                        />
                        <div className="truncate">
                            <span className="font-semibold">{selectedOffer.title}</span>
                            <span className="mx-1 text-[#8A7F74]">·</span>
                            <span className="font-bold text-[#5A0A0A] tabular-nums">
                                {formatConverted(selectedOffer.price)}
                            </span>
                        </div>
                    </div>
                    <Link
                        href="/pricing/"
                        className="inline-flex items-center justify-center min-h-[30px] px-2 rounded-lg border border-[#E6E2DC] bg-white text-[11px] font-semibold text-[#1C1714] shrink-0 text-decoration-none"
                    >
                        Changer
                    </Link>
                </div>
            )}

            {/* Corps Principal plein écran : 65% Formulaire / 35% Récapitulatif */}
            <div className="py-2 lg:py-0 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 flex-1 min-h-0 items-stretch">
                {/* Colonne Principale : Carte Blanche Pleine Hauteur */}
                <div className="lg:col-span-8 flex flex-col min-h-0">
                    <div className="bg-white rounded-2xl border border-[#E6E2DC] shadow-[0_1px_4px_rgba(28,23,20,0.05)] flex flex-col flex-1 min-h-0 overflow-hidden">
                        {/* Zone de contenu optimisée zéro-scroll */}
                        <div
                            ref={stepBodyRef}
                            className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-5 lg:px-6 lg:py-5 flex flex-col justify-between"
                        >
                            {/* STEP 0 : DATES & NOMBRE DE CHAMBRES */}
                            {step === 0 && (
                                <div className="space-y-3.5 sm:space-y-4">
                                    <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5 border-b border-[#F0ECE6] pb-2.5">
                                        <h2 className="font-booking-serif text-base sm:text-lg lg:text-xl font-bold text-[#1C1714] m-0">
                                            1. Dates du séjour et chambres
                                        </h2>
                                        <p className="text-[11px] sm:text-xs text-[#6B6056] m-0">
                                            Arrivée dès 14h00 · Départ avant 11h00
                                        </p>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        <div>
                                            <label
                                                htmlFor="arrival"
                                                className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#1C1714] mb-1"
                                            >
                                                <Calendar
                                                    className="w-4 h-4 text-[#5A0A0A]"
                                                    aria-hidden="true"
                                                />
                                                <span>Date et heure d&apos;arrivée</span>
                                            </label>
                                            <input
                                                id="arrival"
                                                type="datetime-local"
                                                className="w-full min-h-[44px] rounded-xl border border-[#E6E2DC] bg-white px-3 py-1.5 text-sm sm:text-base text-[#1C1714] focus:outline-none focus:border-[#5A0A0A] focus:ring-2 focus:ring-[#5A0A0A]/15"
                                                value={
                                                    form.arrival
                                                        ? toDatetimeLocal(form.arrival)
                                                        : ""
                                                }
                                                onChange={(e) => {
                                                    setForm((prev) => ({
                                                        ...prev,
                                                        arrival: parseDatetimeLocal(
                                                            e.target.value
                                                        ),
                                                    }));
                                                    setErrorsStep1((prev) => ({
                                                        ...prev,
                                                        arrival: "",
                                                    }));
                                                }}
                                                min={minArrivalStr}
                                            />
                                            <p className="text-[11px] text-[#6B6056] mt-1 mb-0 flex items-center gap-1">
                                                <Clock
                                                    className="w-3 h-3 text-[#8F6516] shrink-0"
                                                    aria-hidden="true"
                                                />
                                                <span>
                                                    Min. {MIN_ADVANCE_HOURS}h à l&apos;avance
                                                    aujourd&apos;hui
                                                </span>
                                            </p>
                                            {errorsStep1.arrival && (
                                                <p
                                                    role="alert"
                                                    className="mt-1 mb-0 text-xs font-semibold text-red-700 flex items-center gap-1"
                                                >
                                                    <AlertCircle
                                                        className="w-3.5 h-3.5 shrink-0"
                                                        aria-hidden="true"
                                                    />
                                                    <span>{errorsStep1.arrival}</span>
                                                </p>
                                            )}
                                        </div>

                                        <div>
                                            <label
                                                htmlFor="departure"
                                                className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#1C1714] mb-1"
                                            >
                                                <Calendar
                                                    className="w-4 h-4 text-[#5A0A0A]"
                                                    aria-hidden="true"
                                                />
                                                <span>Date et heure de départ</span>
                                            </label>
                                            <input
                                                id="departure"
                                                type="datetime-local"
                                                className="w-full min-h-[44px] rounded-xl border border-[#E6E2DC] bg-white px-3 py-1.5 text-sm sm:text-base text-[#1C1714] focus:outline-none focus:border-[#5A0A0A] focus:ring-2 focus:ring-[#5A0A0A]/15"
                                                value={
                                                    form.departure
                                                        ? toDatetimeLocal(form.departure)
                                                        : ""
                                                }
                                                onChange={(e) => {
                                                    setForm((prev) => ({
                                                        ...prev,
                                                        departure: parseDatetimeLocal(
                                                            e.target.value
                                                        ),
                                                    }));
                                                    setErrorsStep1((prev) => ({
                                                        ...prev,
                                                        departure: "",
                                                    }));
                                                }}
                                                min={
                                                    form.arrival
                                                        ? toDatetimeLocal(
                                                              new Date(
                                                                  form.arrival.getTime() +
                                                                      MIN_ADVANCE_HOURS *
                                                                          60 *
                                                                          60 *
                                                                          1000
                                                              )
                                                          )
                                                        : undefined
                                                }
                                            />
                                            {form.arrival && form.departure && (
                                                <p className="text-[11px] font-semibold text-emerald-700 mt-1 mb-0 flex items-center gap-1 tabular-nums">
                                                    <Moon
                                                        className="w-3 h-3 shrink-0"
                                                        aria-hidden="true"
                                                    />
                                                    <span>
                                                        Durée estimée : {nights} nuit
                                                        {nights > 1 ? "s" : ""}
                                                    </span>
                                                </p>
                                            )}
                                            {errorsStep1.departure && (
                                                <p
                                                    role="alert"
                                                    className="mt-1 mb-0 text-xs font-semibold text-red-700 flex items-center gap-1"
                                                >
                                                    <AlertCircle
                                                        className="w-3.5 h-3.5 shrink-0"
                                                        aria-hidden="true"
                                                    />
                                                    <span>{errorsStep1.departure}</span>
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    {/* Nombre de chambres : stepper + raccourcis rapides */}
                                    <div className="pt-3 border-t border-[#F0ECE6]">
                                        <label
                                            htmlFor="numRooms"
                                            className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#1C1714] mb-2"
                                        >
                                            <BedDouble
                                                className="w-4 h-4 text-[#5A0A0A]"
                                                aria-hidden="true"
                                            />
                                            <span>Nombre de chambres (1 à 10)</span>
                                        </label>
                                        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                                            <div className="inline-flex items-center justify-between sm:justify-start rounded-xl border border-[#E6E2DC] bg-[#FAF8F5] p-1">
                                                <button
                                                    type="button"
                                                    aria-label="Retirer une chambre"
                                                    onClick={() =>
                                                        updateNumRooms(form.numRooms - 1)
                                                    }
                                                    disabled={form.numRooms <= 1}
                                                    className="w-10 h-10 rounded-lg bg-white border border-[#E6E2DC] flex items-center justify-center text-[#1C1714] hover:bg-[#FAF8F5] active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed transition"
                                                >
                                                    <Minus className="w-4 h-4" />
                                                </button>
                                                <input
                                                    id="numRooms"
                                                    type="number"
                                                    min={1}
                                                    max={20}
                                                    className="w-14 text-center bg-transparent text-base font-bold text-[#1C1714] tabular-nums focus:outline-none"
                                                    value={form.numRooms}
                                                    onChange={(e) =>
                                                        updateNumRooms(
                                                            Number(e.target.value)
                                                        )
                                                    }
                                                />
                                                <button
                                                    type="button"
                                                    aria-label="Ajouter une chambre"
                                                    onClick={() =>
                                                        updateNumRooms(form.numRooms + 1)
                                                    }
                                                    disabled={form.numRooms >= 20}
                                                    className="w-10 h-10 rounded-lg bg-white border border-[#E6E2DC] flex items-center justify-center text-[#1C1714] hover:bg-[#FAF8F5] active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed transition"
                                                >
                                                    <Plus className="w-4 h-4" />
                                                </button>
                                            </div>

                                            <div className="grid grid-cols-4 gap-1.5 sm:flex sm:items-center">
                                                {[1, 2, 3, 4].map((preset) => (
                                                    <button
                                                        key={preset}
                                                        type="button"
                                                        onClick={() =>
                                                            updateNumRooms(preset)
                                                        }
                                                        className={`min-h-[42px] px-3 rounded-xl border text-xs sm:text-sm font-semibold tabular-nums transition active:scale-[0.98] whitespace-nowrap shrink-0 ${
                                                            form.numRooms === preset
                                                                ? "bg-[#5A0A0A] border-[#5A0A0A] text-white"
                                                                : "bg-white border-[#E6E2DC] text-[#1C1714] hover:border-[#8F6516]"
                                                        }`}
                                                    >
                                                        {preset} ch.
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* STEP 1 : CONFIGURATION DES CHAMBRES */}
                            {step === 1 && activeRoom && (
                                <div className="space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0ECE6] pb-2">
                                        <div>
                                            <h2 className="font-booking-serif text-base sm:text-lg lg:text-xl font-bold text-[#1C1714] m-0">
                                                2. Choix des chambres
                                            </h2>
                                            <p className="text-[11px] sm:text-xs text-[#6B6056] m-0">
                                                Catégorie, confort et occupants par chambre
                                            </p>
                                        </div>
                                        {getRoomUnitPrice(activeRoomKey, activeRoom) > 0 && (
                                            <div className="text-sm font-bold text-[#5A0A0A] tabular-nums">
                                                {formatConverted(
                                                    getRoomUnitPrice(
                                                        activeRoomKey,
                                                        activeRoom
                                                    )
                                                )}
                                                <span className="text-xs font-normal text-[#6B6056]">
                                                    {" "}
                                                    / nuit
                                                </span>
                                            </div>
                                        )}
                                    </div>

                                    {roomKeys.length > 1 && (
                                        <div
                                            role="tablist"
                                            aria-label="Sélectionner une chambre à configurer"
                                            className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none"
                                        >
                                            {roomKeys.map((k, idx) => {
                                                const r = form.rooms[k];
                                                const activeTab = idx === safeRoomIndex;
                                                const hasErr = Boolean(errorsStep2[k]);
                                                const isReady = Boolean(
                                                    r.type &&
                                                        (r.type === "suite" || r.clim)
                                                );
                                                return (
                                                    <button
                                                        key={k}
                                                        type="button"
                                                        role="tab"
                                                        aria-selected={activeTab}
                                                        onClick={() =>
                                                            setActiveRoomIndex(idx)
                                                        }
                                                        className={`inline-flex items-center gap-1.5 min-h-[38px] px-2.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                                                            activeTab
                                                                ? "bg-[#5A0A0A] border-[#5A0A0A] text-white"
                                                                : hasErr
                                                                ? "bg-red-50 border-red-300 text-red-800"
                                                                : "bg-[#FAF8F5] border-[#E6E2DC] text-[#1C1714] hover:border-[#8F6516]"
                                                        }`}
                                                    >
                                                        <span>Chambre {idx + 1}</span>
                                                        {isReady && !hasErr && (
                                                            <Check
                                                                className={`w-3.5 h-3.5 ${
                                                                    activeTab
                                                                        ? "text-white"
                                                                        : "text-emerald-700"
                                                                }`}
                                                                aria-hidden="true"
                                                            />
                                                        )}
                                                        {hasErr && (
                                                            <AlertCircle
                                                                className={`w-3.5 h-3.5 ${
                                                                    activeTab
                                                                        ? "text-white"
                                                                        : "text-red-600"
                                                                }`}
                                                                aria-hidden="true"
                                                            />
                                                        )}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}

                                    {(() => {
                                        const room = activeRoom;
                                        const key = activeRoomKey;
                                        const config = ROOM_TYPES.find(
                                            (t) => t.value === room.type
                                        );
                                        const isOfferLocked = Boolean(
                                            selectedOffer && key === "room1"
                                        );
                                        const roomErr = errorsStep2[key];

                                        return (
                                            <div className="space-y-2.5 sm:space-y-3">
                                                {isOfferLocked && selectedOffer && (
                                                    <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-1.5 text-xs text-amber-900">
                                                        <Lock
                                                            className="w-3.5 h-3.5 shrink-0"
                                                            aria-hidden="true"
                                                        />
                                                        <span>
                                                            Chambre 1 verrouillée sur l&apos;offre{" "}
                                                            <strong>
                                                                {selectedOffer.title}
                                                            </strong>
                                                        </span>
                                                    </div>
                                                )}

                                                {/* Type de chambre (4 cols desktop, 2x2 mobile) */}
                                                <div>
                                                    <span className="block text-xs font-semibold text-[#6B6056] mb-1">
                                                        Type de chambre (Chambre {safeRoomIndex + 1})
                                                    </span>
                                                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                                                        {ROOM_TYPES.map((t) => {
                                                            const active =
                                                                room.type === t.value;
                                                            return (
                                                                <button
                                                                    key={t.value}
                                                                    type="button"
                                                                    disabled={isOfferLocked}
                                                                    onClick={() =>
                                                                        handleRoomChange(
                                                                            key,
                                                                            "type",
                                                                            t.value as RoomParams["type"]
                                                                        )
                                                                    }
                                                                    className={`min-h-[48px] rounded-xl border px-2.5 py-1.5 text-left transition active:scale-[0.98] ${
                                                                        active
                                                                            ? "bg-[#5A0A0A] border-[#5A0A0A] text-white"
                                                                            : "bg-white border-[#E6E2DC] text-[#1C1714] hover:border-[#8F6516]"
                                                                    } ${
                                                                        isOfferLocked &&
                                                                        !active
                                                                            ? "opacity-45 cursor-not-allowed"
                                                                            : ""
                                                                    }`}
                                                                >
                                                                    <div className="text-xs sm:text-sm font-semibold leading-tight">
                                                                        {t.label.replace(
                                                                            "Chambre ",
                                                                            ""
                                                                        )}
                                                                    </div>
                                                                    <div
                                                                        className={`text-[11px] mt-0.5 ${
                                                                            active
                                                                                ? "text-white/80"
                                                                                : "text-[#6B6056]"
                                                                        }`}
                                                                    >
                                                                        {ROOM_CAPACITY_HINT[
                                                                            t.value
                                                                        ] || ""}
                                                                    </div>
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                    {roomErr?.type && (
                                                        <p
                                                            role="alert"
                                                            className="mt-1 mb-0 text-xs font-semibold text-red-700 flex items-center gap-1"
                                                        >
                                                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                                            <span>{roomErr.type}</span>
                                                        </p>
                                                    )}
                                                </div>

                                                {/* Confort & Tarif (2 colonnes côte à côte même sur mobile) */}
                                                <div>
                                                    <span className="block text-xs font-semibold text-[#6B6056] mb-1">
                                                        Confort &amp; tarif / nuit
                                                    </span>
                                                    {room.type === "suite" ? (
                                                        <div className="flex items-center justify-between rounded-xl border border-[#E6E2DC] bg-[#FAF8F5] px-3.5 min-h-[46px]">
                                                            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#1C1714]">
                                                                <Snowflake
                                                                    className="w-4 h-4 text-[#5A0A0A] shrink-0"
                                                                    aria-hidden="true"
                                                                />
                                                                <span>
                                                                    Clim + Piscine &amp; Sport inclus
                                                                </span>
                                                            </div>
                                                            <span className="text-xs sm:text-sm font-bold text-[#5A0A0A] tabular-nums shrink-0 ml-2">
                                                                {formatConverted(
                                                                    isOfferLocked &&
                                                                        selectedOffer
                                                                        ? selectedOffer.price
                                                                        : PRICE_SUITE
                                                                )}
                                                            </span>
                                                        </div>
                                                    ) : (
                                                        <div className="grid grid-cols-2 gap-2">
                                                            {(
                                                                [
                                                                    {
                                                                        val: "non" as const,
                                                                        title: "Ventilé",
                                                                        price:
                                                                            isOfferLocked &&
                                                                            selectedOffer &&
                                                                            room.clim ===
                                                                                "non"
                                                                                ? selectedOffer.price
                                                                                : PRICE_VENT,
                                                                        Icon: Wind,
                                                                    },
                                                                    {
                                                                        val: "oui" as const,
                                                                        title: "Climatisé",
                                                                        price:
                                                                            isOfferLocked &&
                                                                            selectedOffer &&
                                                                            room.clim ===
                                                                                "oui"
                                                                                ? selectedOffer.price
                                                                                : PRICE_CLIM,
                                                                        Icon: Snowflake,
                                                                    },
                                                                ] as const
                                                            ).map((opt) => {
                                                                const active =
                                                                    room.clim === opt.val;
                                                                const IconComp = opt.Icon;
                                                                return (
                                                                    <button
                                                                        key={opt.val}
                                                                        type="button"
                                                                        disabled={
                                                                            isOfferLocked
                                                                        }
                                                                        onClick={() =>
                                                                            handleRoomChange(
                                                                                key,
                                                                                "clim",
                                                                                opt.val
                                                                            )
                                                                        }
                                                                        className={`flex flex-col sm:flex-row sm:items-center sm:justify-between rounded-xl border px-3 py-1.5 min-h-[48px] text-left transition active:scale-[0.98] ${
                                                                            active
                                                                                ? "bg-[#1C1714] border-[#1C1714] text-white"
                                                                                : "bg-white border-[#E6E2DC] text-[#1C1714] hover:border-[#8F6516]"
                                                                        } ${
                                                                            isOfferLocked &&
                                                                            !active
                                                                                ? "opacity-45 cursor-not-allowed"
                                                                                : ""
                                                                        }`}
                                                                    >
                                                                        <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold">
                                                                            <IconComp
                                                                                className="w-3.5 h-3.5 shrink-0"
                                                                                aria-hidden="true"
                                                                            />
                                                                            <span>
                                                                                {opt.title}
                                                                            </span>
                                                                        </span>
                                                                        <span className="text-xs sm:text-sm font-bold tabular-nums mt-0.5 sm:mt-0">
                                                                            {formatConverted(
                                                                                opt.price
                                                                            )}
                                                                        </span>
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>
                                                    )}
                                                    {roomErr?.clim && (
                                                        <p
                                                            role="alert"
                                                            className="mt-1 mb-0 text-xs font-semibold text-red-700 flex items-center gap-1"
                                                        >
                                                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                                            <span>{roomErr.clim}</span>
                                                        </p>
                                                    )}
                                                </div>

                                                {/* Compteurs Adultes & Enfants */}
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                    <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E6E2DC] bg-[#FAF8F5] px-3 py-1.5">
                                                        <div className="flex flex-col gap-0.5 min-w-0">
                                                            <label
                                                                htmlFor={`${key}-adults`}
                                                                className="text-xs sm:text-sm font-semibold text-[#1C1714] leading-tight m-0"
                                                            >
                                                                Adultes
                                                            </label>
                                                            <span className="text-[11px] text-[#6B6056] leading-tight">
                                                                18 ans et +
                                                            </span>
                                                        </div>
                                                        <div className="flex items-center gap-1.5 shrink-0">
                                                            <button
                                                                type="button"
                                                                aria-label={`Diminuer le nombre d'adultes pour chambre ${safeRoomIndex + 1}`}
                                                                onClick={() =>
                                                                    handleRoomChange(
                                                                        key,
                                                                        "adults",
                                                                        Math.max(
                                                                            1,
                                                                            (room.adults ||
                                                                                1) -
                                                                                1
                                                                        )
                                                                    )
                                                                }
                                                                disabled={
                                                                    (room.adults || 1) <=
                                                                    1
                                                                }
                                                                className="w-10 h-10 rounded-lg bg-white border border-[#E6E2DC] flex items-center justify-center text-[#1C1714] active:scale-[0.96] disabled:opacity-40 transition"
                                                            >
                                                                <Minus className="w-4 h-4" />
                                                            </button>
                                                            <input
                                                                id={`${key}-adults`}
                                                                type="number"
                                                                min={1}
                                                                className="w-8 text-center bg-transparent text-sm sm:text-base font-bold text-[#1C1714] tabular-nums focus:outline-none"
                                                                value={room.adults}
                                                                onChange={(e) =>
                                                                    handleRoomChange(
                                                                        key,
                                                                        "adults",
                                                                        Math.max(
                                                                            1,
                                                                            Number(
                                                                                e.target
                                                                                    .value
                                                                            )
                                                                        )
                                                                    )
                                                                }
                                                            />
                                                            <button
                                                                type="button"
                                                                aria-label={`Augmenter le nombre d'adultes pour chambre ${safeRoomIndex + 1}`}
                                                                onClick={() =>
                                                                    handleRoomChange(
                                                                        key,
                                                                        "adults",
                                                                        (room.adults ||
                                                                            1) + 1
                                                                    )
                                                                }
                                                                className="w-10 h-10 rounded-lg bg-white border border-[#E6E2DC] flex items-center justify-center text-[#1C1714] active:scale-[0.96] transition"
                                                            >
                                                                <Plus className="w-4 h-4" />
                                                            </button>
                                                        </div>
                                                    </div>

                                                    {config?.canHaveChildren && (
                                                        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E6E2DC] bg-[#FAF8F5] px-3 py-1.5">
                                                            <div className="flex flex-col gap-0.5 min-w-0">
                                                                <label
                                                                    htmlFor={`${key}-children`}
                                                                    className="text-xs sm:text-sm font-semibold text-[#1C1714] leading-tight m-0"
                                                                >
                                                                    Enfants
                                                                </label>
                                                                <span className="text-[11px] text-[#6B6056] leading-tight">
                                                                    Moins de 18 ans
                                                                </span>
                                                            </div>
                                                            <div className="flex items-center gap-1.5 shrink-0">
                                                                <button
                                                                    type="button"
                                                                    aria-label={`Diminuer le nombre d'enfants pour chambre ${safeRoomIndex + 1}`}
                                                                    onClick={() =>
                                                                        handleRoomChange(
                                                                            key,
                                                                            "children",
                                                                            Math.max(
                                                                                0,
                                                                                (room.children ||
                                                                                    0) -
                                                                                    1
                                                                            )
                                                                        )
                                                                    }
                                                                    disabled={
                                                                        (room.children ||
                                                                            0) <=
                                                                        0
                                                                    }
                                                                    className="w-10 h-10 rounded-lg bg-white border border-[#E6E2DC] flex items-center justify-center text-[#1C1714] active:scale-[0.96] disabled:opacity-40 transition"
                                                                >
                                                                    <Minus className="w-4 h-4" />
                                                                </button>
                                                                <input
                                                                    id={`${key}-children`}
                                                                    type="number"
                                                                    min={0}
                                                                    className="w-8 text-center bg-transparent text-sm sm:text-base font-bold text-[#1C1714] tabular-nums focus:outline-none"
                                                                    value={room.children}
                                                                    onChange={(e) =>
                                                                        handleRoomChange(
                                                                            key,
                                                                            "children",
                                                                            Math.max(
                                                                                0,
                                                                                Number(
                                                                                    e
                                                                                        .target
                                                                                        .value
                                                                                )
                                                                            )
                                                                        )
                                                                    }
                                                                />
                                                                <button
                                                                    type="button"
                                                                    aria-label={`Augmenter le nombre d'enfants pour chambre ${safeRoomIndex + 1}`}
                                                                    onClick={() =>
                                                                        handleRoomChange(
                                                                            key,
                                                                            "children",
                                                                            (room.children ||
                                                                                0) +
                                                                                1
                                                                        )
                                                                    }
                                                                    className="w-10 h-10 rounded-lg bg-white border border-[#E6E2DC] flex items-center justify-center text-[#1C1714] active:scale-[0.96] transition"
                                                                >
                                                                    <Plus className="w-4 h-4" />
                                                                </button>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>

                                                {roomErr?.cap && (
                                                    <p
                                                        role="alert"
                                                        className="mb-0 text-xs font-semibold text-red-700 flex items-center gap-1"
                                                    >
                                                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                                        <span>{roomErr.cap}</span>
                                                    </p>
                                                )}
                                            </div>
                                        );
                                    })()}
                                </div>
                            )}

                            {/* STEP 2 : EXTRAS (Compteur inline pour zéro expansion verticale) */}
                            {step === 2 && (
                                <div className="space-y-2.5 sm:space-y-3">
                                    <div className="border-b border-[#F0ECE6] pb-2">
                                        <h2 className="font-booking-serif text-base sm:text-lg lg:text-xl font-bold text-[#1C1714] m-0">
                                            3. Options &amp; Services complémentaires
                                        </h2>
                                        <p className="text-[11px] sm:text-xs text-[#6B6056] m-0 mt-0.5">
                                            Réglés sur place à votre convenance, sans majorer votre proforma chambre.
                                        </p>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        {extrasList.map((ex) => {
                                            const isIncludedBySuite =
                                                hasSuite &&
                                                (ex.name === "Piscine" ||
                                                    ex.name === "Salle de sport");
                                            const checked = isIncludedBySuite
                                                ? true
                                                : form.extras.includes(ex.name);
                                            const qty = Math.max(
                                                1,
                                                extrasQty[ex.name] ?? totalPeople
                                            );

                                            return (
                                                <div
                                                    key={ex.name}
                                                    className={`rounded-xl border px-3 py-2 transition flex items-center justify-between gap-2 min-h-[48px] ${
                                                        checked
                                                            ? "border-[#5A0A0A] bg-[#5A0A0A]/[0.03]"
                                                            : "border-[#E6E2DC] bg-white hover:border-[#8F6516]"
                                                    }`}
                                                >
                                                    <label
                                                        htmlFor={`extra-${ex.name}`}
                                                        className={`flex items-center gap-2.5 m-0 flex-1 min-w-0 ${
                                                            isIncludedBySuite
                                                                ? "cursor-default"
                                                                : "cursor-pointer"
                                                        }`}
                                                    >
                                                        <input
                                                            id={`extra-${ex.name}`}
                                                            type="checkbox"
                                                            className="h-4.5 w-4.5 rounded border-[#E6E2DC] accent-[#5A0A0A] shrink-0"
                                                            checked={checked}
                                                            onChange={() =>
                                                                toggleExtra(ex.name)
                                                            }
                                                            disabled={isIncludedBySuite}
                                                        />
                                                        <div className="min-w-0 flex-1">
                                                            <div className="text-xs sm:text-sm font-semibold text-[#1C1714] leading-tight truncate">
                                                                {ex.name}
                                                            </div>
                                                            <div className="text-[11px] text-[#6B6056] mt-0.5 tabular-nums truncate">
                                                                {isIncludedBySuite
                                                                    ? "Inclus avec votre Suite"
                                                                    : `${formatConverted(ex.price)} / pers. · Sur place`}
                                                            </div>
                                                        </div>
                                                    </label>

                                                    {!isIncludedBySuite &&
                                                        form.extras.includes(ex.name) && (
                                                            <div className="inline-flex items-center gap-1 shrink-0">
                                                                <button
                                                                    type="button"
                                                                    aria-label={`Moins de personnes pour ${ex.name}`}
                                                                    onClick={() =>
                                                                        setExtraQty(
                                                                            ex.name,
                                                                            qty - 1
                                                                        )
                                                                    }
                                                                    disabled={qty <= 1}
                                                                    className="w-8 h-8 rounded-lg border border-[#E6E2DC] bg-white flex items-center justify-center text-[#1C1714] disabled:opacity-40"
                                                                >
                                                                    <Minus className="w-3 h-3" />
                                                                </button>
                                                                <input
                                                                    id={`qty-${ex.name}`}
                                                                    type="number"
                                                                    min={1}
                                                                    aria-label={`Nombre de personnes pour ${ex.name}`}
                                                                    className="w-7 text-center bg-transparent text-xs font-bold text-[#1C1714] tabular-nums focus:outline-none"
                                                                    value={qty}
                                                                    onChange={(e) =>
                                                                        setExtraQty(
                                                                            ex.name,
                                                                            Number(
                                                                                e.target
                                                                                    .value
                                                                            )
                                                                        )
                                                                    }
                                                                />
                                                                <button
                                                                    type="button"
                                                                    aria-label={`Plus de personnes pour ${ex.name}`}
                                                                    onClick={() =>
                                                                        setExtraQty(
                                                                            ex.name,
                                                                            qty + 1
                                                                        )
                                                                    }
                                                                    className="w-8 h-8 rounded-lg border border-[#E6E2DC] bg-white flex items-center justify-center text-[#1C1714]"
                                                                >
                                                                    <Plus className="w-3 h-3" />
                                                                </button>
                                                            </div>
                                                        )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {/* STEP 3 : COORDONNÉES CLIENT */}
                            {step === 3 && (
                                <div className="space-y-3 sm:space-y-4">
                                    <div className="border-b border-[#F0ECE6] pb-2">
                                        <h2 className="font-booking-serif text-base sm:text-lg lg:text-xl font-bold text-[#1C1714] m-0">
                                            4. Vos coordonnées
                                        </h2>
                                        <p className="text-[11px] sm:text-xs text-[#6B6056] m-0 mt-0.5">
                                            Votre facture proforma et votre code de suivi seront transmis à cette adresse.
                                        </p>
                                    </div>

                                    <div className="space-y-2.5 sm:space-y-3.5">
                                        <div>
                                            <label
                                                htmlFor="client-name"
                                                className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#1C1714] mb-1"
                                            >
                                                <User
                                                    className="w-4 h-4 text-[#5A0A0A]"
                                                    aria-hidden="true"
                                                />
                                                <span>Nom complet</span>
                                            </label>
                                            <input
                                                id="client-name"
                                                type="text"
                                                autoComplete="name"
                                                className="w-full min-h-[44px] rounded-xl border border-[#E6E2DC] bg-white px-3.5 py-2 text-sm sm:text-base text-[#1C1714] placeholder:text-[#9A8F84] focus:outline-none focus:border-[#5A0A0A] focus:ring-2 focus:ring-[#5A0A0A]/15"
                                                placeholder="Ex. Moussa Diop"
                                                value={form.customer.name}
                                                onChange={(e) =>
                                                    setForm((prev) => ({
                                                        ...prev,
                                                        customer: {
                                                            ...prev.customer,
                                                            name: e.target.value,
                                                        },
                                                    }))
                                                }
                                            />
                                            {errorsStep4.name && (
                                                <p
                                                    role="alert"
                                                    className="mt-1 mb-0 text-xs font-semibold text-red-700 flex items-center gap-1"
                                                >
                                                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                                    <span>{errorsStep4.name}</span>
                                                </p>
                                            )}
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3.5">
                                            <div>
                                                <label
                                                    htmlFor="client-email"
                                                    className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#1C1714] mb-1"
                                                >
                                                    <Mail
                                                        className="w-4 h-4 text-[#5A0A0A]"
                                                        aria-hidden="true"
                                                    />
                                                    <span>Adresse e-mail</span>
                                                </label>
                                                <input
                                                    id="client-email"
                                                    type="email"
                                                    inputMode="email"
                                                    autoComplete="email"
                                                    className="w-full min-h-[44px] rounded-xl border border-[#E6E2DC] bg-white px-3.5 py-2 text-sm sm:text-base text-[#1C1714] placeholder:text-[#9A8F84] focus:outline-none focus:border-[#5A0A0A] focus:ring-2 focus:ring-[#5A0A0A]/15"
                                                    placeholder="exemple@domaine.com"
                                                    value={form.customer.email}
                                                    onChange={(e) =>
                                                        setForm((prev) => ({
                                                            ...prev,
                                                            customer: {
                                                                ...prev.customer,
                                                                email: e.target.value,
                                                            },
                                                        }))
                                                    }
                                                />
                                                {errorsStep4.email && (
                                                    <p
                                                        role="alert"
                                                        className="mt-1 mb-0 text-xs font-semibold text-red-700 flex items-center gap-1"
                                                    >
                                                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                                        <span>{errorsStep4.email}</span>
                                                    </p>
                                                )}
                                            </div>

                                            <div>
                                                <label
                                                    htmlFor="client-phone"
                                                    className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#1C1714] mb-1"
                                                >
                                                    <Phone
                                                        className="w-4 h-4 text-[#5A0A0A]"
                                                        aria-hidden="true"
                                                    />
                                                    <span>Téléphone</span>
                                                </label>
                                                <input
                                                    id="client-phone"
                                                    type="tel"
                                                    inputMode="tel"
                                                    autoComplete="tel"
                                                    className="w-full min-h-[44px] rounded-xl border border-[#E6E2DC] bg-white px-3.5 py-2 text-sm sm:text-base text-[#1C1714] placeholder:text-[#9A8F84] focus:outline-none focus:border-[#5A0A0A] focus:ring-2 focus:ring-[#5A0A0A]/15"
                                                    placeholder="+221 77 000 00 00"
                                                    value={form.customer.phone}
                                                    onChange={(e) =>
                                                        setForm((prev) => ({
                                                            ...prev,
                                                            customer: {
                                                                ...prev.customer,
                                                                phone: e.target.value,
                                                            },
                                                        }))
                                                    }
                                                />
                                                {errorsStep4.phone && (
                                                    <p
                                                        role="alert"
                                                        className="mt-1 mb-0 text-xs font-semibold text-red-700 flex items-center gap-1"
                                                    >
                                                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                                        <span>{errorsStep4.phone}</span>
                                                    </p>
                                                )}
                                            </div>
                                        </div>

                                        <label
                                            htmlFor="client-whatsapp"
                                            className="flex items-center gap-2.5 rounded-xl border border-[#E6E2DC] bg-[#FAF8F5] px-3.5 min-h-[46px] cursor-pointer hover:border-[#8F6516] transition m-0"
                                        >
                                            <input
                                                id="client-whatsapp"
                                                type="checkbox"
                                                className="h-4.5 w-4.5 rounded border-[#E6E2DC] accent-[#5A0A0A] shrink-0"
                                                checked={form.customer.whatsapp}
                                                onChange={(e) =>
                                                    setForm((prev) => ({
                                                        ...prev,
                                                        customer: {
                                                            ...prev.customer,
                                                            whatsapp: e.target.checked,
                                                        },
                                                    }))
                                                }
                                            />
                                            <MessageCircle
                                                className="w-4 h-4 text-emerald-700 shrink-0"
                                                aria-hidden="true"
                                            />
                                            <span className="text-xs sm:text-sm font-medium text-[#1C1714]">
                                                Ce numéro dispose de WhatsApp pour recevoir ma confirmation
                                            </span>
                                        </label>
                                        {/* Compact Code Promo Input */}
                                        <div className="rounded-xl border border-[#E6E2DC] bg-[#FAF8F5] px-3 py-2.5 space-y-1.5">
                                            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                                                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1714] shrink-0">
                                                    <Tag className="w-3.5 h-3.5 text-[#5A0A0A]" aria-hidden="true" />
                                                    <span>Code promo :</span>
                                                </div>
                                                <div className="flex items-center gap-1.5 flex-1">
                                                    <input
                                                        type="text"
                                                        value={promoCodeInput}
                                                        onChange={(e) => {
                                                            setPromoCodeInput(e.target.value.toUpperCase());
                                                            setPromoFeedback(null);
                                                        }}
                                                        placeholder="Facultatif (ex: TERANGA10)"
                                                        className="flex-1 min-h-[36px] rounded-lg border border-[#E6E2DC] bg-white px-2.5 text-xs font-mono uppercase text-[#1C1714] focus:outline-none focus:border-[#5A0A0A]"
                                                    />
                                                    {appliedPromoCode ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setAppliedPromoCode(null);
                                                                setPromoCodeInput("");
                                                                setPromoFeedback(null);
                                                            }}
                                                            className="min-h-[36px] px-3 rounded-lg border border-[#DED8CE] bg-white text-xs font-semibold text-[#1C1714] cursor-pointer whitespace-nowrap"
                                                        >
                                                            Retirer
                                                        </button>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            disabled={promoChecking || !promoCodeInput.trim()}
                                                            onClick={() => void handleApplyPromoCode()}
                                                            className="min-h-[36px] px-3 rounded-lg bg-[#1F1915] hover:bg-[#3A3029] disabled:opacity-45 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                                                        >
                                                            {promoChecking ? "..." : "Appliquer"}
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                            {promoFeedback && (
                                                <p role="alert" className="text-[11px] font-semibold text-red-700 m-0">
                                                    {promoFeedback}
                                                </p>
                                            )}
                                            {activePromo && displayDiscount > 0 && (
                                                <p className="text-[11px] font-semibold text-emerald-700 m-0">
                                                    Offre active : {activePromo.title} (-{formatConverted(displayDiscount)})
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    {submitError && (
                                        <div
                                            role="alert"
                                            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 flex items-start gap-2"
                                        >
                                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                                            <span>{submitError}</span>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* STEP 4 : FACTURE PROFORMA */}
                            {step === 4 && (
                                <div className="space-y-2.5 sm:space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-1.5 pb-2 border-b border-[#F0ECE6]">
                                        <div>
                                            <h2 className="font-booking-serif text-base sm:text-lg lg:text-xl font-bold text-[#1C1714] m-0">
                                                5. Facture Proforma
                                            </h2>
                                            {reservationNumber && (
                                                <p className="text-[11px] sm:text-xs font-mono font-semibold text-[#5A0A0A] m-0 mt-0.5">
                                                    Réf. {reservationNumber}
                                                </p>
                                            )}
                                        </div>
                                        <div className="text-[11px] sm:text-xs font-medium text-[#6B6056] tabular-nums">
                                            {nights} nuit{nights > 1 ? "s" : ""} ·{" "}
                                            {Math.max(0, totalPeople)} personne
                                            {totalPeople > 1 ? "s" : ""}
                                        </div>
                                    </div>

                                    {/* Infos client condensées */}
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-xl border border-[#E6E2DC] bg-[#FAF8F5] p-2.5 text-xs">
                                        <div>
                                            <div className="text-[10px] uppercase tracking-wider text-[#6B6056]">
                                                Client
                                            </div>
                                            <div className="font-semibold text-[#1C1714] truncate">
                                                {form.customer.name}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-[10px] uppercase tracking-wider text-[#6B6056]">
                                                Contact
                                            </div>
                                            <div className="font-medium text-[#1C1714] truncate">
                                                {form.customer.phone}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-[10px] uppercase tracking-wider text-[#6B6056]">
                                                Séjour
                                            </div>
                                            <div className="font-medium text-[#1C1714] tabular-nums truncate">
                                                {formatDateShort(form.arrival)} →{" "}
                                                {formatDateShort(form.departure)}
                                            </div>
                                        </div>
                                    </div>

                                    {selectedOffer && (
                                        <div className="text-xs text-[#1C1714] bg-amber-50/70 border border-amber-200 rounded-xl px-3 py-1.5">
                                            <strong>Offre appliquée :</strong>{" "}
                                            {selectedOffer.title} (
                                            {formatConverted(selectedOffer.price)}{" "}
                                            {selectedOffer.per})
                                        </div>
                                    )}

                                    {/* Vue Mobile compacte */}
                                    <div className="md:hidden space-y-1.5">
                                        {Object.entries(form.rooms).map(([roomKey, r]) => {
                                            const pricePerNight = getRoomUnitPrice(
                                                roomKey,
                                                r
                                            );
                                            const confortLabel = getConfortLabel(r);
                                            return (
                                                <div
                                                    key={roomKey}
                                                    className="rounded-xl border border-[#E6E2DC] bg-white px-3 py-2 flex items-center justify-between gap-2"
                                                >
                                                    <div className="min-w-0">
                                                        <div className="text-xs font-bold text-[#1C1714] truncate">
                                                            {r.type.toUpperCase()} ·{" "}
                                                            {confortLabel}
                                                        </div>
                                                        <div className="text-[11px] text-[#6B6056] tabular-nums">
                                                            {r.adults}A/{r.children}E · {nights}{" "}
                                                            nuit(s)
                                                        </div>
                                                    </div>
                                                    <div className="text-xs font-bold text-[#1C1714] tabular-nums shrink-0">
                                                        {formatConverted(
                                                            pricePerNight * nights
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                        {form.extras.length > 0 && (
                                            <div className="rounded-xl border border-[#E6E2DC] bg-[#FAF8F5] px-3 py-1.5 text-[11px] text-[#6B6056]">
                                                Extras (sur place) :{" "}
                                                <span className="font-semibold text-[#1C1714]">
                                                    {form.extras.join(", ")}
                                                </span>
                                            </div>
                                        )}
                                    </div>

                                    {/* Vue Tablette / Desktop */}
                                    <div className="hidden md:block overflow-x-auto rounded-xl border border-[#E6E2DC]">
                                        <table className="w-full text-xs text-left border-collapse">
                                            <thead className="bg-[#FAF8F5] text-[#6B6056] text-[11px] uppercase">
                                                <tr>
                                                    <th className="py-2 px-3 font-semibold">
                                                        Désignation
                                                    </th>
                                                    <th className="py-2 px-3 font-semibold text-center">
                                                        Nuits
                                                    </th>
                                                    <th className="py-2 px-3 font-semibold text-right">
                                                        Montant HT
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-[#E6E2DC]">
                                                {Object.entries(form.rooms).map(
                                                    ([roomKey, r]) => {
                                                        const pricePerNight =
                                                            getRoomUnitPrice(roomKey, r);
                                                        const confortLabel =
                                                            getConfortLabel(r);
                                                        const offerTag =
                                                            selectedOffer &&
                                                            roomKey === "room1"
                                                                ? ` — Offre : ${selectedOffer.title}`
                                                                : "";
                                                        return (
                                                            <tr key={roomKey}>
                                                                <td className="py-2 px-3">
                                                                    <div className="font-semibold text-[#1C1714]">
                                                                        {r.type.toUpperCase()}{" "}
                                                                        ({confortLabel})
                                                                        {offerTag}
                                                                    </div>
                                                                    <div className="text-[11px] text-[#6B6056]">
                                                                        {r.adults} Adulte(s)
                                                                        / {r.children}{" "}
                                                                        Enfant(s)
                                                                    </div>
                                                                </td>
                                                                <td className="py-2 px-3 text-center tabular-nums">
                                                                    {nights}
                                                                </td>
                                                                <td className="py-2 px-3 text-right font-semibold tabular-nums">
                                                                    {formatConverted(
                                                                        pricePerNight *
                                                                            nights
                                                                    )}
                                                                </td>
                                                            </tr>
                                                        );
                                                    }
                                                )}
                                                {form.extras.map((name) => {
                                                    const isIncludedBySuite =
                                                        hasSuite &&
                                                        (name === "Piscine" ||
                                                            name === "Salle de sport");
                                                    const qty = Math.max(
                                                        1,
                                                        extrasQty[name] ?? totalPeople
                                                    );
                                                    const label = isIncludedBySuite
                                                        ? `${name} (Inclus avec la suite)`
                                                        : `${name} (Sur place) - ${qty} pers.`;
                                                    return (
                                                        <tr
                                                            key={name}
                                                            className="bg-[#FAF8F5]/70"
                                                        >
                                                            <td
                                                                colSpan={2}
                                                                className="py-1.5 px-3 text-[#6B6056]"
                                                            >
                                                                Extra : {label}
                                                            </td>
                                                            <td className="py-1.5 px-3 text-right text-[#8A7F74]">
                                                                —
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>

                                    {/* Totaux HT / Remise / TVA / TTC */}
                                    <div className="rounded-xl border border-[#E6E2DC] bg-[#FAF8F5] px-3 py-2.5 space-y-1 text-xs">
                                        <div className="flex items-center justify-between text-[#6B6056]">
                                            <span>Sous-total HT · TVA (0%)</span>
                                            <span className="font-semibold tabular-nums">
                                                {formatConverted(displaySubtotal)}
                                            </span>
                                        </div>
                                        {activePromo && displayDiscount > 0 && (
                                            <div className="flex items-center justify-between text-emerald-800 font-semibold">
                                                <span>
                                                    Promotion : {activePromo.title}
                                                    {activePromo.promoCode ? ` (${activePromo.promoCode})` : ""}
                                                </span>
                                                <span className="tabular-nums">
                                                    -{formatConverted(displayDiscount)}
                                                </span>
                                            </div>
                                        )}
                                        <div className="pt-1 border-t border-[#E6E2DC] flex items-center justify-between text-sm font-bold text-[#5A0A0A]">
                                            <span>Total TTC (Chambres)</span>
                                            <span className="text-base tabular-nums">
                                                {formatConverted(displayTotal)}
                                            </span>
                                        </div>
                                    </div>

                                    <p className="text-[11px] text-[#6B6056] m-0">
                                        Extras réglés sur place · Piscine &amp; Salle de sport incluses avec toute{" "}
                                        <strong>suite</strong>.
                                    </p>

                                    {confirmedBooking && (
                                        <div
                                            role="status"
                                            className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 space-y-2.5"
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="flex items-start gap-2 min-w-0">
                                                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                                                    <div className="text-xs text-emerald-950 space-y-0.5">
                                                        <div className="font-bold">
                                                            Réservation {confirmedBooking.reservationNumber} enregistrée
                                                        </div>
                                                        <div>
                                                            {emailReceipt?.userSent
                                                                ? `Reçu envoyé à ${emailReceipt.userEmail}.`
                                                                : emailReceipt?.adminSent
                                                                ? "L'équipe de l'hôtel a été notifiée par e-mail."
                                                                : emailReceipt?.errors?.length
                                                                ? "Dossier enregistré en base. L'envoi e-mail a rencontré une erreur serveur SMTP."
                                                                : "Votre demande est enregistrée dans notre registre."}
                                                        </div>
                                                    </div>
                                                </div>
                                                <Link
                                                    href="/profile/"
                                                    className="inline-flex items-center justify-center min-h-[34px] px-3 rounded-lg bg-emerald-700 text-white text-[11px] font-semibold hover:bg-emerald-800 transition whitespace-nowrap shrink-0 text-decoration-none"
                                                >
                                                    Mes Réservations
                                                </Link>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2 pt-1">
                                                <a
                                                    href={confirmedBooking.whatsappUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3.5 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-semibold transition text-decoration-none"
                                                >
                                                    <MessageCircle className="w-3.5 h-3.5" />
                                                    <span>Ouvrir WhatsApp</span>
                                                </a>
                                                <button
                                                    type="button"
                                                    onClick={() => void openPrintWindow(confirmedBooking.reservationNumber)}
                                                    className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3.5 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-100/60 text-emerald-900 text-xs font-semibold transition"
                                                >
                                                    <Printer className="w-3.5 h-3.5" />
                                                    <span>Imprimer Proforma</span>
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    {submitError && (
                                        <div
                                            role="alert"
                                            className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-900 flex items-start gap-2"
                                        >
                                            <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                                            <span>{submitError}</span>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Bandeau de réassurance discret en bas de carte sur desktop uniquement (quand la carte est grande) */}
                            <div className="hidden lg:flex items-center justify-between pt-3 mt-3 border-t border-[#F0ECE6] text-[11px] text-[#8A7F74]">
                                <span>Meilleur tarif direct garanti · Hôtel Le Pays Sendou</span>
                                <span>Confirmation immédiate par e-mail &amp; WhatsApp</span>
                            </div>
                        </div>

                        {/* Barre d'actions ancrée en bas sur Desktop */}
                        <div className="hidden lg:flex shrink-0 items-center justify-between border-t border-[#E6E2DC] bg-[#FAF8F5]/75 px-6 py-3">
                            {step > 0 ? (
                                <button
                                    type="button"
                                    onClick={() => goToStep(step - 1)}
                                    disabled={isVerifying || isSubmitting}
                                    className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-[#E6E2DC] bg-white text-sm font-semibold text-[#1C1714] hover:border-[#8F6516] transition disabled:opacity-50"
                                >
                                    <ArrowLeft className="w-4 h-4" />
                                    <span>Retour</span>
                                </button>
                            ) : (
                                <span className="text-xs text-[#6B6056]">
                                    Étape 1 sur 5 · Réservation directe sans frais
                                </span>
                            )}

                            <button
                                type="button"
                                disabled={primaryActionDisabled}
                                onClick={handlePrimaryAction}
                                className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 rounded-xl text-white text-sm font-semibold transition active:scale-[0.99] disabled:opacity-60 ${
                                    step === 4
                                        ? "bg-emerald-700 hover:bg-emerald-800"
                                        : "bg-[#5A0A0A] hover:bg-[#6B0F0F]"
                                }`}
                            >
                                {step === 4 && (
                                    <MessageCircle className="w-4 h-4 shrink-0" />
                                )}
                                <span>{primaryActionLabel}</span>
                                {step < 4 && (
                                    <ArrowRight className="w-4 h-4 shrink-0" />
                                )}
                            </button>
                        </div>
                    </div>
                </div>

                {/* Colonne Latérale Desktop Uniquement : Récapitulatif Pleine Hauteur */}
                <aside className="hidden lg:flex lg:col-span-4 flex-col min-h-0">
                    <div className="bg-white rounded-2xl border border-[#E6E2DC] shadow-[0_1px_4px_rgba(28,23,20,0.05)] p-5 flex-1 min-h-0 flex flex-col overflow-hidden">
                        <div className="flex items-center justify-between border-b border-[#E6E2DC] pb-3 mb-3.5 shrink-0">
                            <h3 className="font-booking-serif text-base font-bold text-[#1C1714] m-0">
                                Récapitulatif du séjour
                            </h3>
                            <span className="text-xs font-semibold text-[#8F6516] tabular-nums">
                                {nights} nuit{nights > 1 ? "s" : ""}
                            </span>
                        </div>
                        <div className="flex-1 min-h-0 overflow-y-auto pr-0.5">
                            {summaryDetails}
                        </div>
                        <div className="shrink-0 mt-3">{summaryFooter}</div>
                    </div>
                </aside>
            </div>

            {/* Barre d'action inférieure ancrée Mobile (< 1024px, au-dessus de MobileBottomNav) */}
            <footer className="lg:hidden shrink-0 -mx-2.5 sm:-mx-5 bg-white/95 backdrop-blur-md border-t border-[#E6E2DC] px-3 sm:px-5 py-2 shadow-[0_-4px_14px_rgba(28,23,20,0.05)]">
                <div className="flex items-center justify-between gap-2">
                    <button
                        type="button"
                        onClick={() => setMobileSummaryOpen(true)}
                        aria-expanded={mobileSummaryOpen}
                        aria-label="Afficher le récapitulatif du séjour"
                        className="min-w-0 min-h-[44px] flex flex-col items-start justify-center text-left rounded-lg px-1.5 py-0.5 active:bg-[#FAF8F5] transition"
                    >
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6B6056] tabular-nums">
                            <span>
                                {nights} nuit{nights > 1 ? "s" : ""} · {form.numRooms} ch.
                            </span>
                            <ChevronUp
                                className="w-3.5 h-3.5 text-[#5A0A0A] shrink-0"
                                aria-hidden="true"
                            />
                        </span>
                        <span className="text-sm sm:text-base font-bold text-[#5A0A0A] tabular-nums truncate max-w-[155px]">
                            {formatConverted(displayTotal)}
                        </span>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                        {step > 0 && (
                            <button
                                type="button"
                                aria-label="Étape précédente"
                                disabled={isVerifying || isSubmitting}
                                onClick={() => goToStep(step - 1)}
                                className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl border border-[#E6E2DC] bg-white text-[#1C1714] font-semibold text-sm flex items-center justify-center active:scale-[0.97] disabled:opacity-50 transition"
                            >
                                <ArrowLeft className="w-4 h-4" />
                            </button>
                        )}
                        <button
                            type="button"
                            disabled={primaryActionDisabled}
                            onClick={handlePrimaryAction}
                            className={`min-h-[44px] px-4 rounded-xl text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-[0.98] transition disabled:opacity-60 ${
                                step === 4
                                    ? "bg-emerald-700 hover:bg-emerald-800"
                                    : "bg-[#5A0A0A] hover:bg-[#6B0F0F]"
                            }`}
                        >
                            {step === 4 && (
                                <MessageCircle className="w-4 h-4 shrink-0" />
                            )}
                            <span>{primaryActionLabel}</span>
                            {step < 4 && (
                                <ArrowRight className="w-4 h-4 shrink-0" />
                            )}
                        </button>
                    </div>
                </div>
            </footer>

            {/* Bottom Sheet Récapitulatif Mobile (< 1024px) */}
            {mobileSummaryOpen && (
                <div
                    className="lg:hidden fixed inset-0 z-[9995] flex flex-col justify-end"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Récapitulatif du séjour"
                >
                    <button
                        type="button"
                        aria-label="Fermer le récapitulatif"
                        onClick={() => setMobileSummaryOpen(false)}
                        className="absolute inset-0 bg-black/55 backdrop-blur-xs"
                    />
                    <div className="relative z-10 w-full rounded-t-3xl bg-white border-t border-[#E6E2DC] shadow-2xl max-h-[85dvh] flex flex-col dsb-sheet-enter pb-[max(1rem,env(safe-area-inset-bottom))]">
                        <div className="flex justify-center pt-2.5 pb-1">
                            <span
                                className="w-10 h-1 rounded-full bg-[#E6E2DC]"
                                aria-hidden="true"
                            />
                        </div>
                        <div className="flex items-center justify-between px-5 py-2.5 border-b border-[#E6E2DC]">
                            <div>
                                <h3 className="font-booking-serif text-lg font-bold text-[#1C1714] m-0">
                                    Récapitulatif du séjour
                                </h3>
                                <p className="text-xs text-[#6B6056] m-0 tabular-nums">
                                    {nights} nuit{nights > 1 ? "s" : ""} · {form.numRooms} chambre
                                    {form.numRooms > 1 ? "s" : ""}
                                </p>
                            </div>
                            <button
                                type="button"
                                aria-label="Fermer"
                                onClick={() => setMobileSummaryOpen(false)}
                                className="w-11 h-11 rounded-xl border border-[#E6E2DC] bg-[#FAF8F5] flex items-center justify-center text-[#1C1714]"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <div className="overflow-y-auto px-5 py-4 space-y-3">
                            {summaryDetails}
                            {summaryFooter}
                        </div>
                        <div className="px-5 pt-2">
                            <button
                                type="button"
                                onClick={() => setMobileSummaryOpen(false)}
                                className="w-full min-h-[46px] rounded-xl bg-[#5A0A0A] text-white text-sm font-semibold active:scale-[0.99] transition"
                            >
                                Continuer ma réservation
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
