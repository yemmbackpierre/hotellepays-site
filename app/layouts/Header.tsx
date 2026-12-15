"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarCheck, ChevronDown, Sparkles } from "lucide-react";
import { defaultheaderData, HeaderDataItem } from "@/app/types/hotelData";
import { useFestiveExperience } from "@/app/components/festive/FestiveExperienceProvider";
import {
    getDefaultHeaderEmoji,
    getFestiveContrastText,
    getFestiveFontStack,
    hexToRgba,
} from "@/app/lib/festiveThemeUtils";

type HeaderProps = {
    data?: HeaderDataItem;
};

function Header({ data }: HeaderProps) {
    const headerData = data || defaultheaderData;
    const pathname = usePathname() || "/";
    const festiveCtx = useFestiveExperience();
    const activeEvent = festiveCtx?.activeEvent ?? null;
    const motionPref = festiveCtx?.motionPref ?? "normal";

    const [isScrolled, setIsScrolled] = useState(false);
    const [openSubMenus, setOpenSubMenus] = useState<Record<string, boolean>>({});

    useEffect(() => {
        if (typeof window === "undefined") return;
        const onScroll = () => {
            setIsScrolled(window.scrollY > 24);
        };
        onScroll();
        window.addEventListener("scroll", onScroll, { passive: true });
        return () => window.removeEventListener("scroll", onScroll);
    }, []);

    useEffect(() => {
        if (typeof document === "undefined") return;
        document.body.classList.remove("mobile-menu-visible");
    }, [pathname]);

    const theme = activeEvent?.theme;
    const isHeaderThemed = Boolean(activeEvent && theme && theme.headerThemed !== false);
    const showHeaderDecorations =
        isHeaderThemed &&
        Boolean(theme?.animations?.headerDecorations ?? true) &&
        motionPref !== "off";

    const festiveEmoji = isHeaderThemed
        ? theme?.headerEmoji?.trim() || getDefaultHeaderEmoji(theme!.decorationPreset)
        : "";
    const festiveBadge = isHeaderThemed ? theme?.headerBadgeText?.trim() || "" : "";
    const fontStack = isHeaderThemed ? getFestiveFontStack(theme?.fontFamily) : undefined;

    const stickyBg = isHeaderThemed
        ? `linear-gradient(90deg, ${hexToRgba(theme!.bannerBgColor, 0.96)} 0%, ${hexToRgba(theme!.primaryColor, 0.95)} 55%, ${hexToRgba(theme!.bannerBgColor, 0.96)} 100%)`
        : "rgba(255, 255, 255, 0.96)";
    const stickyText = isHeaderThemed ? theme!.bannerTextColor || "#FAF8F5" : "#1C1714";
    const stickyAccent = isHeaderThemed ? theme!.accentColor || "#E5B869" : "#5A0A0A";
    const stickyBorder = isHeaderThemed
        ? `1px solid ${hexToRgba(stickyAccent, 0.45)}`
        : "1px solid rgba(28, 23, 20, 0.08)";
    const stickyShadow = isHeaderThemed
        ? `0 10px 30px ${hexToRgba(theme!.primaryColor, 0.34)}, 0 0 18px ${hexToRgba(stickyAccent, 0.22)}`
        : "0 8px 24px rgba(17, 17, 17, 0.10)";

    const ctaBg = isHeaderThemed ? stickyAccent : "#5A0A0A";
    const ctaText = isHeaderThemed ? getFestiveContrastText(stickyAccent) : "#FFFFFF";

    const isLinkActive = (href: string) => {
        if (href === "/") return pathname === "/" || pathname === "/home" || pathname === "/home/";
        return pathname.startsWith(href.replace(/\/$/, ""));
    };

    const toggleMobileSub = (key: string) => {
        setOpenSubMenus((prev) => ({ ...prev, [key]: !prev[key] }));
    };

    const openMobileMenu = () => {
        if (typeof document !== "undefined") {
            document.body.classList.add("mobile-menu-visible");
        }
    };

    const closeMobileMenu = () => {
        if (typeof document !== "undefined") {
            document.body.classList.remove("mobile-menu-visible");
        }
    };

    const renderDesktopMenu = (menu: HeaderDataItem["menu"], parentKey: string = "") =>
        menu.map((item, idx) => {
            const key = parentKey ? `${parentKey}-${idx}` : `${idx}`;
            const hasSub = item.subMenu && item.subMenu.length > 0;
            const active = isLinkActive(item.link);

            return (
                <li
                    key={key}
                    className={`${hasSub ? "dropdown lepays-nav-dropdown" : ""} ${active ? "current" : ""}`}
                >
                    <Link
                        href={item.link}
                        style={{
                            color: isHeaderThemed
                                ? active
                                    ? stickyAccent
                                    : stickyText
                                : undefined,
                            fontFamily: fontStack,
                        }}
                    >
                        {item.title}
                    </Link>

                    {hasSub && (
                        <ul
                            className="lepays-dropdown-menu"
                            style={
                                isHeaderThemed
                                    ? {
                                          backgroundColor: theme!.bannerBgColor || "#1F1915",
                                          borderColor: hexToRgba(stickyAccent, 0.45),
                                          color: stickyText,
                                      }
                                    : undefined
                            }
                        >
                            {item.subMenu?.map((sub, subIdx: number) => (
                                <li key={`${key}-${subIdx}`}>
                                    <Link
                                        href={sub.link}
                                        style={{
                                            color: isHeaderThemed ? stickyText : undefined,
                                        }}
                                    >
                                        {sub.title}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    )}
                </li>
            );
        });

    const renderStickyDesktopMenu = (menu: HeaderDataItem["menu"], parentKey: string = "") =>
        menu.map((item, idx) => {
            const key = parentKey ? `${parentKey}-${idx}` : `${idx}`;
            const hasSub = item.subMenu && item.subMenu.length > 0;
            const active = isLinkActive(item.link);

            return (
                <li
                    key={key}
                    className={`lepays-sticky-item ${hasSub ? "lepays-sticky-has-sub" : ""}`}
                >
                    <Link
                        href={item.link}
                        className="lepays-sticky-link"
                        style={{
                            color: active
                                ? isHeaderThemed
                                    ? stickyAccent
                                    : "#5A0A0A"
                                : stickyText,
                            fontFamily: fontStack,
                        }}
                    >
                        <span>{item.title}</span>
                        {hasSub && <ChevronDown className="w-3.5 h-3.5 opacity-75" />}
                    </Link>

                    {hasSub && (
                        <ul
                            className="lepays-sticky-sub"
                            style={{
                                backgroundColor: isHeaderThemed
                                    ? theme!.bannerBgColor || "#1F1915"
                                    : "#FFFFFF",
                                borderColor: isHeaderThemed
                                    ? hexToRgba(stickyAccent, 0.42)
                                    : "rgba(28, 23, 20, 0.1)",
                                color: stickyText,
                            }}
                        >
                            {item.subMenu?.map((sub, subIdx: number) => (
                                <li key={`${key}-${subIdx}`}>
                                    <Link
                                        href={sub.link}
                                        style={{
                                            color: stickyText,
                                        }}
                                    >
                                        {sub.title}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    )}
                </li>
            );
        });

    return (
        <header
            className={`main-header header-style-one ${
                isHeaderThemed ? "festive-header-themed" : ""
            }`}
            style={{ zIndex: 9994 }}
        >
            {/* ================= HERO TOP BAR ================= */}
            <div className="container">
                <div className="row">
                    <div className="col-xl-12">
                        <div
                            className="main-box transition-all duration-300"
                            style={
                                isHeaderThemed
                                    ? {
                                          background: `linear-gradient(90deg, ${hexToRgba(theme!.bannerBgColor, 0.88)} 0%, ${hexToRgba(theme!.primaryColor, 0.82)} 50%, ${hexToRgba(theme!.bannerBgColor, 0.88)} 100%)`,
                                          backdropFilter: "blur(10px)",
                                          borderRadius: "18px",
                                          padding: "10px 20px",
                                          border: `1px solid ${hexToRgba(stickyAccent, 0.48)}`,
                                          boxShadow: `0 12px 32px ${hexToRgba(theme!.primaryColor, 0.35)}, 0 0 22px ${hexToRgba(stickyAccent, 0.24)}`,
                                      }
                                    : undefined
                            }
                        >
                            {/* Logo + Festive Crest */}
                            <div className="header-logo flex items-center gap-3">
                                <Link href="/" className="inline-flex items-center gap-2 no-underline">
                                    <img src={headerData.logo} alt="logo" />
                                </Link>
                                {showHeaderDecorations && (festiveEmoji || festiveBadge) && (
                                    <span
                                        className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold tracking-wide whitespace-nowrap"
                                        style={{
                                            backgroundColor: hexToRgba(stickyAccent, 0.18),
                                            border: `1px solid ${hexToRgba(stickyAccent, 0.45)}`,
                                            color: stickyAccent,
                                            fontFamily: fontStack,
                                        }}
                                    >
                                        {festiveEmoji && <span aria-hidden="true">{festiveEmoji}</span>}
                                        {festiveBadge && <span>{festiveBadge}</span>}
                                    </span>
                                )}
                            </div>

                            {/* Menu Desktop */}
                            <div className="header-menu">
                                <div className="nav-outer">
                                    <nav className="nav main-menu">
                                        <ul className="navigation">
                                            {renderDesktopMenu(headerData.menu)}
                                        </ul>
                                    </nav>
                                </div>
                            </div>

                            {/* Bouton CTA + Toggler mobile */}
                            <div className="header-right d-flex align-items-center gap-2">
                                <div className="header-button d-none d-md-block">
                                    {isHeaderThemed ? (
                                        <Link
                                            href={headerData.button.link}
                                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm no-underline transition-transform hover:scale-[1.02] active:scale-[0.98]"
                                            style={{
                                                backgroundColor: ctaBg,
                                                color: ctaText,
                                                fontFamily: fontStack,
                                                boxShadow: `0 6px 20px ${hexToRgba(stickyAccent, 0.36)}`,
                                            }}
                                        >
                                            {showHeaderDecorations && festiveEmoji ? (
                                                <span aria-hidden="true">{festiveEmoji}</span>
                                            ) : (
                                                <Sparkles className="w-4 h-4 shrink-0" />
                                            )}
                                            <span>{headerData.button.text}</span>
                                        </Link>
                                    ) : (
                                        <Link className="theme-btn-main" href={headerData.button.link}>
                                            <span className="theme-btn-arrow-left">
                                                <img src={headerData.button.arrowIcon} alt="arrow" />
                                            </span>
                                            <span className="theme-btn">{headerData.button.text}</span>
                                            <span className="theme-btn-arrow-right">
                                                <img src={headerData.button.arrowIcon} alt="arrow" />
                                            </span>
                                        </Link>
                                    )}
                                </div>

                                <button
                                    type="button"
                                    onClick={openMobileMenu}
                                    aria-label="Ouvrir le menu"
                                    className="mobile-nav-toggler border-0 bg-transparent p-2"
                                    style={isHeaderThemed ? { color: stickyAccent } : undefined}
                                >
                                    <span className="icon fal fa-bars"></span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* ================= REACT PERSISTENT STICKY HEADER (DESKTOP + TABLET + MOBILE) ================= */}
            <div
                role="navigation"
                aria-label="Navigation principale persistante"
                className={`lepays-sticky-header fixed top-0 inset-x-0 z-[9995] transition-all duration-300 ${
                    isScrolled
                        ? "translate-y-0 opacity-100 pointer-events-auto"
                        : "-translate-y-full opacity-0 pointer-events-none"
                }`}
                style={{
                    background: stickyBg,
                    color: stickyText,
                    borderBottom: stickyBorder,
                    boxShadow: stickyShadow,
                    backdropFilter: "blur(12px)",
                }}
            >
                {/* Decorative top accent line for active theme */}
                {isHeaderThemed && (
                    <div
                        aria-hidden="true"
                        className="h-[2.5px] w-full"
                        style={{
                            background: `linear-gradient(90deg, ${theme!.primaryColor}, ${stickyAccent}, ${theme!.secondaryColor}, ${stickyAccent}, ${theme!.primaryColor})`,
                        }}
                    />
                )}

                <div className="max-w-[1320px] mx-auto px-3 sm:px-6 h-[64px] sm:h-[68px] flex items-center justify-between gap-3">
                    {/* Sticky Brand & Festive Crest */}
                    <div className="flex items-center gap-2.5 min-w-0 shrink-0">
                        <Link href="/" className="inline-flex items-center gap-2 no-underline shrink-0">
                            <img
                                src={isHeaderThemed ? headerData.logo : headerData.logoSticky}
                                alt="Hôtel Le Pays"
                                className="h-9 sm:h-10 w-auto object-contain"
                            />
                        </Link>
                        {showHeaderDecorations && (festiveEmoji || festiveBadge) && (
                            <span
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] sm:text-[11px] font-semibold whitespace-nowrap max-w-[140px] sm:max-w-[200px] truncate"
                                style={{
                                    backgroundColor: hexToRgba(stickyAccent, 0.16),
                                    border: `1px solid ${hexToRgba(stickyAccent, 0.42)}`,
                                    color: stickyAccent,
                                    fontFamily: fontStack,
                                }}
                            >
                                {festiveEmoji && <span aria-hidden="true">{festiveEmoji}</span>}
                                {festiveBadge && <span className="truncate">{festiveBadge}</span>}
                            </span>
                        )}
                    </div>

                    {/* Desktop Sticky Menu (>= 992px matching Bootstrap lg) */}
                    <nav className="d-none d-lg-flex items-center flex-1 justify-center min-w-0">
                        <ul className="lepays-sticky-nav list-none m-0 p-0 flex items-center gap-5 xl:gap-7">
                            {renderStickyDesktopMenu(headerData.menu)}
                        </ul>
                    </nav>

                    {/* Right Actions (Desktop CTA + Mobile CTA + Mobile Toggler) */}
                    <div className="flex items-center gap-2 shrink-0">
                        <Link
                            href="/booking/"
                            className="d-none d-lg-inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs xl:text-sm font-bold no-underline whitespace-nowrap transition-transform hover:scale-[1.02] active:scale-[0.98]"
                            style={{
                                backgroundColor: ctaBg,
                                color: ctaText,
                                fontFamily: fontStack,
                                boxShadow: `0 4px 16px ${hexToRgba(isHeaderThemed ? stickyAccent : "#5A0A0A", 0.3)}`,
                            }}
                        >
                            {showHeaderDecorations && festiveEmoji ? (
                                <span aria-hidden="true">{festiveEmoji}</span>
                            ) : (
                                <CalendarCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                            )}
                            <span>{headerData.button.text || "Réserver"}</span>
                        </Link>

                        <Link
                            href="/booking/"
                            className="d-inline-flex d-lg-none items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold no-underline whitespace-nowrap min-h-[38px]"
                            style={{
                                backgroundColor: ctaBg,
                                color: ctaText,
                                fontFamily: fontStack,
                            }}
                        >
                            {showHeaderDecorations && festiveEmoji ? (
                                <span aria-hidden="true">{festiveEmoji}</span>
                            ) : (
                                <CalendarCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            )}
                            <span>Réserver</span>
                        </Link>

                        <button
                            type="button"
                            onClick={openMobileMenu}
                            aria-label="Ouvrir le menu mobile"
                            className="mobile-nav-toggler d-inline-flex d-lg-none items-center justify-center w-10 h-10 rounded-xl border cursor-pointer"
                            style={{
                                backgroundColor: isHeaderThemed
                                    ? hexToRgba(stickyAccent, 0.14)
                                    : "rgba(90, 10, 10, 0.06)",
                                borderColor: isHeaderThemed
                                    ? hexToRgba(stickyAccent, 0.4)
                                    : "rgba(90, 10, 10, 0.16)",
                                color: isHeaderThemed ? stickyAccent : "#5A0A0A",
                            }}
                        >
                            <span className="icon fal fa-bars text-lg"></span>
                        </button>
                    </div>
                </div>
            </div>

            {/* ================= MOBILE MENU (REACT CONTROLLED, JQUERY-SAFE) ================= */}
            <div className="mobile-menu">
                <div className="menu-backdrop" onClick={closeMobileMenu}></div>

                <nav
                    className="menu-box"
                    style={
                        isHeaderThemed
                            ? {
                                  background: `linear-gradient(180deg, ${theme!.bannerBgColor || "#1F1915"} 0%, #15110F 100%)`,
                                  borderLeft: `1px solid ${hexToRgba(stickyAccent, 0.35)}`,
                              }
                            : undefined
                    }
                >
                    <div
                        className="upper-box"
                        style={
                            isHeaderThemed
                                ? { borderBottomColor: hexToRgba(stickyAccent, 0.28) }
                                : undefined
                        }
                    >
                        <div className="nav-logo flex items-center gap-2">
                            <Link href="/" onClick={closeMobileMenu}>
                                <img src={headerData.logoMobile} alt="logo" />
                            </Link>
                            {showHeaderDecorations && festiveEmoji && (
                                <span className="text-lg" aria-hidden="true">
                                    {festiveEmoji}
                                </span>
                            )}
                        </div>
                        <button
                            type="button"
                            onClick={closeMobileMenu}
                            aria-label="Fermer le menu"
                            className="close-btn border-0 bg-transparent"
                        >
                            <i className="icon fa fa-times"></i>
                        </button>
                    </div>

                    {showHeaderDecorations && festiveBadge && (
                        <div className="px-4 pt-2 pb-1">
                            <div
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2"
                                style={{
                                    backgroundColor: hexToRgba(stickyAccent, 0.16),
                                    border: `1px solid ${hexToRgba(stickyAccent, 0.42)}`,
                                    color: stickyAccent,
                                    fontFamily: fontStack,
                                }}
                            >
                                {festiveEmoji && <span aria-hidden="true">{festiveEmoji}</span>}
                                <span>{festiveBadge}</span>
                            </div>
                        </div>
                    )}

                    {/* CTA Principal Mobile */}
                    <div className="px-4 pt-2 pb-3">
                        <Link
                            href="/booking/"
                            onClick={closeMobileMenu}
                            className="flex items-center justify-center gap-2.5 w-full min-h-[52px] px-4 py-3 rounded-xl text-base font-bold border border-white/15 no-underline transition active:scale-[0.98]"
                            style={{
                                backgroundColor: isHeaderThemed ? ctaBg : "#5A0A0A",
                                color: isHeaderThemed ? ctaText : "#FFFFFF",
                                fontFamily: fontStack,
                                boxShadow: isHeaderThemed
                                    ? `0 6px 18px ${hexToRgba(stickyAccent, 0.38)}`
                                    : "0 6px 18px rgba(90,10,10,0.45)",
                            }}
                        >
                            <CalendarCheck className="w-5 h-5 shrink-0" aria-hidden="true" />
                            <span>Réserver maintenant</span>
                        </Link>
                    </div>

                    {/* Navigation Accordion (React managed — avoids legacy jQuery clone bugs) */}
                    <ul className="lepays-mobile-nav list-none m-0 px-3 py-1 space-y-1">
                        {headerData.menu.map((item, idx) => {
                            const key = `mob-${idx}`;
                            const hasSub = Boolean(item.subMenu && item.subMenu.length > 0);
                            const isOpen = Boolean(openSubMenus[key]);
                            const active = isLinkActive(item.link);

                            return (
                                <li
                                    key={key}
                                    className="border-b border-white/10 last:border-b-0 pb-1"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <Link
                                            href={item.link}
                                            onClick={closeMobileMenu}
                                            className="flex-1 py-2.5 px-2 text-sm font-semibold no-underline"
                                            style={{
                                                color: active
                                                    ? isHeaderThemed
                                                        ? stickyAccent
                                                        : "#E5B869"
                                                    : "#FAF8F5",
                                                fontFamily: fontStack,
                                            }}
                                        >
                                            {item.title}
                                        </Link>
                                        {hasSub && (
                                            <button
                                                type="button"
                                                onClick={() => toggleMobileSub(key)}
                                                aria-expanded={isOpen}
                                                aria-label={`Déplier ${item.title}`}
                                                className="w-9 h-9 rounded-lg bg-white/10 text-white border-0 flex items-center justify-center cursor-pointer"
                                            >
                                                <ChevronDown
                                                    className={`w-4 h-4 transition-transform ${
                                                        isOpen ? "rotate-180" : ""
                                                    }`}
                                                />
                                            </button>
                                        )}
                                    </div>
                                    {hasSub && isOpen && (
                                        <ul className="list-none m-0 pl-4 pb-2 space-y-1">
                                            {item.subMenu?.map((sub, subIdx) => (
                                                <li key={`${key}-sub-${subIdx}`}>
                                                    <Link
                                                        href={sub.link}
                                                        onClick={closeMobileMenu}
                                                        className="block py-1.5 px-2 text-xs text-white/80 hover:text-white no-underline"
                                                    >
                                                        {sub.title}
                                                    </Link>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </li>
                            );
                        })}
                    </ul>

                    <div className="px-4 py-3">
                        <Link
                            href="/profile/"
                            onClick={closeMobileMenu}
                            className="flex items-center justify-center gap-2 w-full min-h-[44px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white text-sm font-semibold no-underline transition"
                        >
                            <span>Vérifier ma réservation</span>
                        </Link>
                    </div>

                    {/* Contact */}
                    <ul className="contact-list-one">
                        {headerData.contactInfo.map((info, idx) => (
                            <li key={idx}>
                                <div className="contact-info-box">
                                    {info.type === "phone" && <i className="icon lnr-icon-phone-handset"></i>}
                                    {info.type === "email" && <span className="icon lnr-icon-envelope1"></span>}
                                    {info.type === "hours" && <span className="icon lnr-icon-clock"></span>}
                                    <span className="title">{info.title}</span>
                                    {info.link ? <a href={info.link}>{info.value}</a> : <span>{info.value}</span>}
                                </div>
                            </li>
                        ))}
                    </ul>

                    {/* Social */}
                    <ul className="social-links">
                        {headerData.socialLinks.map((s, idx) => (
                            <li key={idx}>
                                <a href={s.link}>
                                    <i className={s.icon}></i>
                                </a>
                            </li>
                        ))}
                    </ul>
                </nav>
            </div>

            {/* Search Popup */}
            <div className="search-popup">
                <span className="search-back-drop"></span>
                <button className="close-search">
                    <span className="fa fa-times"></span>
                </button>
                <div className="search-inner">
                    <form method="post" action="#">
                        <div className="form-group">
                            <input type="search" name="search-field" placeholder="Search..." required />
                            <button type="submit">
                                <i className="fa fa-search"></i>
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </header>
    );
}

export default Header;
