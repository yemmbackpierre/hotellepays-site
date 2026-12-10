"use client";

import React from "react";
import Link from "next/link";
import { CalendarCheck } from "lucide-react";
import { defaultheaderData, HeaderDataItem } from "@/app/types/hotelData";

type HeaderProps = {
    data?: HeaderDataItem;
};

function Header({ data }: HeaderProps) {
    const headerData = data || defaultheaderData;

    // 🔹 MÊME PRINCIPE DE RENDER QUE TON CODE
    const renderMenu = (menu: HeaderDataItem["menu"], parentKey: string = "") =>
        menu.map((item, idx) => {
            const key = parentKey ? `${parentKey}-${idx}` : `${idx}`;
            const hasSub = item.subMenu && item.subMenu.length > 0;

            return (
                <li key={key} className={hasSub ? "dropdown" : ""}>
                    <a href={item.link}>{item.title}</a>

                    {hasSub && (
                        <ul>
                            {item.subMenu?.map((sub, subIdx: number) =>
                                renderMenu([sub], `${key}-${subIdx}`)
                            )}
                        </ul>
                    )}
                </li>
            );
        });

    return (
        <header className="main-header header-style-one">
            <div className="container">
                <div className="row">
                    <div className="col-xl-12">
                        <div className="main-box">
                            {/* Logo */}
                            <div className="header-logo">
                                <Link href="/">
                                    <img src={headerData.logo} alt="logo" />
                                </Link>
                            </div>

                            {/* Menu Desktop */}
                            <div className="header-menu">
                                <div className="nav-outer">
                                    <nav className="nav main-menu">
                                        <ul className="navigation">
                                            {renderMenu(headerData.menu)}
                                        </ul>
                                    </nav>
                                </div>
                            </div>

                            {/* Bouton + toggler mobile */}
                            <div className="header-right d-flex align-items-center">
                                <div className="header-button d-none d-md-block">
                                    <a className="theme-btn-main" href={headerData.button.link}>
                    <span className="theme-btn-arrow-left">
                      <img src={headerData.button.arrowIcon} alt="arrow" />
                    </span>
                                        <span className="theme-btn">{headerData.button.text}</span>
                                        <span className="theme-btn-arrow-right">
                      <img src={headerData.button.arrowIcon} alt="arrow" />
                    </span>
                                    </a>
                                </div>

                                {/* ⚠️ jQuery capte ce bouton */}
                                <div className="mobile-nav-toggler">
                                    <span className="icon fal fa-bars"></span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* ================= MOBILE MENU ================= */}
            <div className="mobile-menu">
                <div className="menu-backdrop"></div>

                <nav className="menu-box">
                    <div className="upper-box">
                        <div className="nav-logo">
                            <Link href="/">
                                <img src={headerData.logoMobile} alt="logo" />
                            </Link>
                        </div>
                        <div className="close-btn">
                            <i className="icon fa fa-times"></i>
                        </div>
                    </div>

                    {/* CTA Principal Mobile */}
                    <div className="px-4 pt-1 pb-3">
                        <Link
                            href="/booking/"
                            className="flex items-center justify-center gap-2.5 w-full min-h-[52px] px-4 py-3 rounded-xl bg-[#5A0A0A] hover:bg-[#6B0F0F] text-white text-base font-bold shadow-[0_6px_18px_rgba(90,10,10,0.45)] border border-white/15 no-underline transition active:scale-[0.98]"
                        >
                            <CalendarCheck className="w-5 h-5 shrink-0 text-amber-200" aria-hidden="true" />
                            <span>Réserver maintenant</span>
                        </Link>
                    </div>

                    {/* Menu injecté par jQuery MAIS fallback React OK */}
                    <ul className="navigation clearfix">
                        {renderMenu(headerData.menu)}
                    </ul>

                    <div className="px-4 py-3">
                        <Link
                            href="/profile/"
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
                    <span className="search-back-drop" ></span>
                    <button className="close-search" >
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


            {/* Sticky Header */}
                <div className="sticky-header">
                    <div className="auto-container">
                        <div className="inner-container d-flex justify-content-between align-items-center">
                            <div className="logo">
                                <Link href="/">
                                    <img src={headerData.logoSticky} alt="sticky logo" />
                                </Link>
                            </div>
                            <div className="nav-outer">
                                <nav className="main-menu">
                                    <ul className="navigation clearfix"></ul>
                                </nav>

                                <div className="mobile-nav-toggler">
                                    <span className="icon fal fa-bars"></span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

        </header>
    );
}

export default Header;
