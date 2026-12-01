import React from "react";
import Link from "next/link";
import { CalendarCheck, MailCheck, SearchCheck } from "lucide-react";

const ProfileCtaSection: React.FC = () => {
  return (
    <section
      aria-labelledby="profile-cta-heading"
      className="py-5"
      style={{ backgroundColor: "#FAF7F2", borderTop: "1px solid #EAE2D6", borderBottom: "1px solid #EAE2D6" }}
    >
      <div className="container py-3 py-lg-4">
        <div
          className="bg-white rounded-4 p-4 p-md-5 shadow-sm"
          style={{ border: "1px solid #E7E0D5" }}
        >
          <div className="row align-items-center g-4">
            <div className="col-lg-7">
              <p
                className="text-uppercase fw-semibold mb-2"
                style={{ fontSize: "12px", letterSpacing: "0.14em", color: "var(--theme-color1, #6f0e0e)" }}
              >
                Espace Client · Suivi de séjour
              </p>
              <h2
                id="profile-cta-heading"
                className="mb-3"
                style={{
                  fontSize: "clamp(1.65rem, 3vw, 2.35rem)",
                  lineHeight: 1.2,
                  color: "#1B1613",
                  fontWeight: 600,
                }}
              >
                Vérifiez ou suivez votre réservation à tout moment
              </h2>
              <p className="mb-4" style={{ color: "#5C534A", fontSize: "15.5px", lineHeight: 1.65 }}>
                Vous avez déjà réservé une chambre ou une suite à l’Hôtel Le Pays ? Accédez à votre
                espace personnel pour consulter le statut de votre demande, vérifier vos dates et
                retrouver votre référence de séjour.
              </p>

              <div className="row g-3">
                <div className="col-sm-4">
                  <div className="d-flex align-items-center gap-2" style={{ color: "#2D251F", fontSize: "14px", fontWeight: 500 }}>
                    <SearchCheck className="w-4 h-4 flex-shrink-0" style={{ color: "var(--theme-color1, #6f0e0e)" }} />
                    <span>Statut en direct</span>
                  </div>
                </div>
                <div className="col-sm-4">
                  <div className="d-flex align-items-center gap-2" style={{ color: "#2D251F", fontSize: "14px", fontWeight: 500 }}>
                    <MailCheck className="w-4 h-4 flex-shrink-0" style={{ color: "var(--theme-color1, #6f0e0e)" }} />
                    <span>Code sécurisé par e-mail</span>
                  </div>
                </div>
                <div className="col-sm-4">
                  <div className="d-flex align-items-center gap-2" style={{ color: "#2D251F", fontSize: "14px", fontWeight: 500 }}>
                    <CalendarCheck className="w-4 h-4 flex-shrink-0" style={{ color: "var(--theme-color1, #6f0e0e)" }} />
                    <span>Détails &amp; références</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="col-lg-5 d-flex flex-column align-items-lg-end justify-content-center gap-3">
              <Link className="theme-btn-main" href="/profile/">
                <span className="theme-btn-arrow-left theme-bg theme-color-white">
                  <img
                    className="filter-white"
                    src="/assets/images/icons/button-arrow.svg"
                    alt="arrow"
                  />
                </span>
                <span className="theme-btn theme-bg theme-color-white">
                  Consulter mes réservations
                </span>
                <span className="theme-btn-arrow-right theme-bg theme-color-white">
                  <img
                    className="filter-white"
                    src="/assets/images/icons/button-arrow.svg"
                    alt="arrow"
                  />
                </span>
              </Link>
              <span style={{ fontSize: "13px", color: "#7A7066" }}>
                Recherche par e-mail ou numéro de référence
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default ProfileCtaSection;
