"use client";

import React, { useEffect, useRef } from "react";
import Link from "next/link";
import { CalendarCheck } from "lucide-react";
import { sliderData } from "@/app/types/hotelData";
import { Swiper, SwiperSlide } from "swiper/react";
import { Navigation, Autoplay } from "swiper/modules";
import "swiper/css";
import "swiper/css/navigation";

import gsap from "gsap";
import { SplitText } from "gsap/SplitText";
import { useFestiveExperience } from "@/app/components/festive/FestiveExperienceProvider";
import {
    getDefaultHeaderEmoji,
    getFestiveFontStack,
    hexToRgba,
} from "@/app/lib/festiveThemeUtils";

type Slide = {
    title: string;
    description: string;
    image: string;
    buttonText: string;
    buttonLink: string;
    videoLink?: string;
};

type BannerSliderProps = {
    slides?: Slide[];
};

const BannerSlider: React.FC<BannerSliderProps> = ({ slides = sliderData }) => {
    const bannerRef = useRef<HTMLDivElement>(null);
    const festiveCtx = useFestiveExperience();
    const activeEvent = festiveCtx?.activeEvent ?? null;
    const motionPref = festiveCtx?.motionPref ?? "normal";
    const enableSectionAnim =
        Boolean(activeEvent?.theme?.animations?.sectionAnimations) &&
        motionPref !== "off";

    const theme = activeEvent?.theme;
    const heroFont = activeEvent ? getFestiveFontStack(theme?.fontFamily) : undefined;
    const heroEmoji = activeEvent
        ? theme?.headerEmoji?.trim() || getDefaultHeaderEmoji(theme!.decorationPreset)
        : "";
    const heroCrestLabel = activeEvent
        ? theme?.headerBadgeText?.trim() || activeEvent.name
        : "";

    useEffect(() => {
        if (!bannerRef.current) return;

        gsap.registerPlugin(SplitText);

        const titles = bannerRef.current.querySelectorAll(".banner-title.text-reveal-anim");

        titles.forEach((title) => {
            const split = new SplitText(title, { type: "words" });
            gsap.from(split.words, {
                duration: 1,
                opacity: 0,
                y: 20,
                stagger: 0.2,
                ease: "power2.out",
            });
        });
    }, []);

    return (
        <section
            className={`banner-area p-relative overflow-hidden transition-all duration-700 ${
                enableSectionAnim ? "festive-section-active" : ""
            }`}
            ref={bannerRef}
        >
            <div className="banner-wrapper p-relative">
                <Swiper
                    modules={[Navigation, Autoplay]}
                    navigation={{
                        nextEl: ".slider-next",
                        prevEl: ".slider-prev",
                    }}
                    autoplay={{ delay: 5000 }}
                    loop={true}
                    className="banner-active"
                >
                    {slides.map((slide: Slide, index: number) => (
                        <SwiperSlide key={index}>
                            <div className="banner-height">
                                <div
                                    className="banner-bg"
                                    style={{ backgroundImage: `url(${slide.image})` }}
                                ></div>
                                {activeEvent && theme && (
                                    <div
                                        aria-hidden="true"
                                        className="pointer-events-none position-absolute top-0 start-0 w-100 h-100"
                                        style={{
                                            zIndex: 1,
                                            background: `linear-gradient(135deg, ${hexToRgba(theme.bannerBgColor, 0.42)} 0%, ${hexToRgba(theme.primaryColor, 0.34)} 55%, ${hexToRgba(theme.secondaryColor, 0.26)} 100%)`,
                                        }}
                                    />
                                )}
                                <div className="container">
                                    <div className="row align-items-center">
                                        <div className="col-xl-9">
                                            <div className="banner-content position-relative z-3">
                                                <div className="banner-title-box">
                                                    {activeEvent && theme && heroCrestLabel && (
                                                        <div
                                                            className="d-inline-flex align-items-center gap-2 px-3 py-1 mb-3 rounded-pill"
                                                            style={{
                                                                backgroundColor: hexToRgba(theme.bannerBgColor, 0.72),
                                                                border: `1px solid ${hexToRgba(theme.accentColor, 0.55)}`,
                                                                color: theme.accentColor,
                                                                fontFamily: heroFont,
                                                                fontSize: "13px",
                                                                fontWeight: 600,
                                                                backdropFilter: "blur(8px)",
                                                            }}
                                                        >
                                                            {heroEmoji && <span aria-hidden="true">{heroEmoji}</span>}
                                                            <span>{heroCrestLabel}</span>
                                                        </div>
                                                    )}
                                                    <div className="banner-star-rating">
                                                        {[...Array(3)].map((_, i) => (
                                                            <i
                                                                key={i}
                                                                className="fa-sharp fa-solid fa-star-sharp"
                                                                style={
                                                                    activeEvent && theme
                                                                        ? { color: theme.accentColor }
                                                                        : undefined
                                                                }
                                                            ></i>
                                                        ))}
                                                    </div>
                                                    <h1
                                                        className="banner-title text-reveal-anim"
                                                        style={heroFont ? { fontFamily: heroFont } : undefined}
                                                    >
                                                        {slide.title}
                                                    </h1>
                                                    <p className="banner-paragraph">{slide.description}</p>
                                                </div>
                                                <div className="banner-btn-box d-flex flex-wrap align-items-center gap-3">
                                                    <a className="theme-btn-main" href={slide.buttonLink}>
                                                        <span className="theme-btn-arrow-left">
                                                            <img
                                                                src="/assets/images/icons/button-arrow.svg"
                                                                alt="arrow"
                                                            />
                                                        </span>
                                                        <span className="theme-btn">{slide.buttonText}</span>
                                                        <span className="theme-btn-arrow-right">
                                                            <img
                                                                src="/assets/images/icons/button-arrow.svg"
                                                                alt="arrow"
                                                            />
                                                        </span>
                                                    </a>
                                                    <Link
                                                        href="/profile/"
                                                        className="d-inline-flex align-items-center gap-2 text-white text-decoration-none fw-semibold px-4"
                                                        style={{
                                                            minHeight: "48px",
                                                            borderRadius: "30px",
                                                            border: activeEvent && theme
                                                                ? `1px solid ${hexToRgba(theme.accentColor, 0.65)}`
                                                                : "1px solid rgba(255, 255, 255, 0.55)",
                                                            backgroundColor: activeEvent && theme
                                                                ? hexToRgba(theme.bannerBgColor, 0.62)
                                                                : "rgba(4, 6, 24, 0.48)",
                                                            backdropFilter: "blur(8px)",
                                                            fontSize: "15px",
                                                        }}
                                                    >
                                                        <CalendarCheck className="w-4 h-4 flex-shrink-0" />
                                                        <span>Mes réservations</span>
                                                    </Link>
                                                </div>
                                            </div>
                                        </div>
                                        {slide.videoLink && (
                                            <div className="col-xl-3">
                                                <div className="banner-play-button position-relative z-2">
                                                    <a
                                                        className="play-now-two"
                                                        href={slide.videoLink}
                                                        data-fancybox="gallery"
                                                        data-caption=""
                                                    >
                                                        <i className="fa-solid fa-play"></i>
                                                        <span className="ripple"></span>
                                                    </a>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </SwiperSlide>
                    ))}
                </Swiper>

                <div className="banner-arrow-box">
                    <button className="slider-prev">
                        <i className="fa-regular fa-arrow-left"></i>
                    </button>
                    <button className="slider-next">
                        <i className="fa-regular fa-arrow-right"></i>
                    </button>
                </div>

                <div className="common-heading-wrap text-center">
                    <h2
                        id="common-heading"
                        className="common-heading"
                        style={heroFont ? { fontFamily: heroFont } : undefined}
                    >
                        Hôtel Le Pays
                    </h2>
                </div>
            </div>
        </section>
    );
};

export default BannerSlider;
