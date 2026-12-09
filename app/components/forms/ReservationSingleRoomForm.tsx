"use client";

import React, { useState } from "react";
import { AlertCircle } from "lucide-react";
import { BookingData, HotelData } from "@/app/types/hotelData";

type CheckoutFormProps = {
    hotel?: HotelData;
    price?: number;
    currencySymbol?: string;
};

const ReservationSingleRoomForm: React.FC<CheckoutFormProps> = ({
    price = 0,
    currencySymbol = "€",
}) => {
    const [formData, setFormData] = useState<BookingData>({
        checkIn: "",
        checkOut: "",
        rooms: "1 chambre",
    });

    const [selectedRooms, setSelectedRooms] = useState<number>(1);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const handleChange = (
        e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
    ) => {
        const { name, value } = e.target;
        setErrorMsg(null);
        if (name === "rooms") {
            const n = Math.min(20, Math.max(1, parseInt(value, 10) || 1));
            setSelectedRooms(n);
            setFormData((prev) => ({
                ...prev,
                rooms: `${n} chambre${n > 1 ? "s" : ""}`,
            }));
        } else {
            setFormData((prev) => ({ ...prev, [name]: value }));
        }
    };

    const toDatetimeLocal = (input: string | Date) => {
        const d = typeof input === "string" ? new Date(input) : input;
        const pad = (n: number) => String(n).padStart(2, "0");
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.checkIn || !formData.checkOut) {
            setErrorMsg("Veuillez sélectionner vos dates d'arrivée et de départ.");
            return;
        }
        const arrivalDate = new Date(formData.checkIn);
        const departureDate = new Date(formData.checkOut);
        if (
            isNaN(arrivalDate.getTime()) ||
            isNaN(departureDate.getTime()) ||
            departureDate <= arrivalDate
        ) {
            setErrorMsg("La date de départ doit être postérieure à l'arrivée.");
            return;
        }

        const arrival = encodeURIComponent(toDatetimeLocal(formData.checkIn));
        const departure = encodeURIComponent(toDatetimeLocal(formData.checkOut));
        const numRooms = selectedRooms;

        window.location.assign(
            `/booking?arrival=${arrival}&departure=${departure}&numRooms=${numRooms}`
        );
    };

    return (
        <div className="kodelisting-room-booking mb-30">
            <div className="kodelisting-room-booking-wrap">
                <div className="room-booking-title d-flex align-items-end justify-content-between gap-2 flex-wrap">
                    <h5 className="title">Réserver :</h5>
                    {price ? (
                        <span className="tabular-nums">
                            Dès{" "}
                            <span className="base-price">
                                {currencySymbol}
                                {price}
                            </span>
                            /nuit
                        </span>
                    ) : null}
                </div>

                <form className="reservation-form" onSubmit={handleSubmit}>
                    <div className="mb-3">
                        <label
                            htmlFor="single-checkin"
                            className="block text-xs font-semibold text-stone-700 mb-1"
                        >
                            Arrivée
                        </label>
                        <input
                            id="single-checkin"
                            type="datetime-local"
                            name="checkIn"
                            className="form-control min-h-[48px] text-base"
                            value={formData.checkIn}
                            onChange={handleChange}
                        />
                    </div>
                    <div className="mb-3">
                        <label
                            htmlFor="single-checkout"
                            className="block text-xs font-semibold text-stone-700 mb-1"
                        >
                            Départ
                        </label>
                        <input
                            id="single-checkout"
                            type="datetime-local"
                            name="checkOut"
                            className="form-control min-h-[48px] text-base"
                            value={formData.checkOut}
                            onChange={handleChange}
                        />
                    </div>
                    <div className="mb-3">
                        <label
                            htmlFor="single-rooms"
                            className="block text-xs font-semibold text-stone-700 mb-1"
                        >
                            Chambres
                        </label>
                        <select
                            id="single-rooms"
                            name="rooms"
                            className="form-select min-h-[48px] text-base"
                            value={selectedRooms}
                            onChange={handleChange}
                        >
                            {Array.from({ length: 20 }, (_, i) => i + 1).map(
                                (n) => (
                                    <option key={n} value={n}>
                                        {n} chambre{n > 1 ? "s" : ""}
                                    </option>
                                )
                            )}
                        </select>
                    </div>
                    {errorMsg && (
                        <p
                            role="alert"
                            className="mb-3 text-xs font-semibold text-red-700 flex items-center gap-1.5"
                        >
                            <AlertCircle className="w-4 h-4 shrink-0" />
                            <span>{errorMsg}</span>
                        </p>
                    )}
                    <div className="mb-3">
                        <button
                            type="submit"
                            className="theme-btn btn-style-one w-100 min-h-[48px]"
                        >
                            Réserver Maintenant
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default ReservationSingleRoomForm;
