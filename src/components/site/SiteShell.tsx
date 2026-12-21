import React, { Suspense, createContext, lazy, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { MotionConfig } from "motion/react";
import { useCms } from "../../context/CmsContext";
import { isDirectSignup } from "../../data/cmsData";
import { SiteNavbar } from "./SiteNavbar";
import { SiteFooter } from "./SiteFooter";

const DiscoveryModal = lazy(() => import("../DiscoveryModal"));
const SignupModal = lazy(() => import("../SignupModal"));
const GetStartedModal = lazy(() => import("../GetStartedModal"));

interface BookingContextValue {
  /**
   * With no package: opens the "Get started" chooser (one-time services or a
   * discovery call). With a package title: opens its sign-up form if visitors
   * sign up for it directly, otherwise the discovery-call form preselecting it.
   */
  openBooking: (serviceTitle?: string) => void;
  /** Opens the discovery-call form directly, optionally preselecting a package. */
  openCall: (serviceTitle?: string) => void;
  /** Opens the direct sign-up form for a package (by id or title). */
  openSignup: (packageIdOrTitle: string) => void;
}

const BookingContext = createContext<BookingContextValue | null>(null);

export const useBooking = () => {
  const ctx = useContext(BookingContext);
  if (!ctx) throw new Error("useBooking must be used inside <SiteShell>");
  return ctx;
};

interface SiteShellProps {
  children: React.ReactNode;
  /** Hide the navbar/footer (e.g. for a bare preview). Defaults to showing both. */
  bare?: boolean;
}

/**
 * On page change: scroll to the #section in the URL once it has rendered
 * (e.g. "/#work" from another page), otherwise to the top.
 */
const useScrollOnNavigate = () => {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0);
      return;
    }
    let tries = 0;
    const id = decodeURIComponent(hash.slice(1));
    const t = window.setInterval(() => {
      const el = document.getElementById(id);
      if (el || ++tries > 20) {
        window.clearInterval(t);
        el?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      }
    }, 100);
    return () => window.clearInterval(t);
  }, [pathname, hash]);
};

/**
 * Wraps every redesigned public page: paper background, Baloo 2, the navbar
 * and footer, the booking form, and motion settings that follow the visitor's
 * reduced-motion preference.
 */
export const SiteShell: React.FC<SiteShellProps> = ({ children, bare = false }) => {
  useScrollOnNavigate();
  const { services } = useCms();
  const [bookingOpen, setBookingOpen] = useState(false);
  const [serviceTier, setServiceTier] = useState("");
  const [signupId, setSignupId] = useState<string | null>(null);
  const [chooserOpen, setChooserOpen] = useState(false);
  // The booking form only offers packages that start with a discovery call.
  const callServices = useMemo(() => services.filter((s) => !isDirectSignup(s)), [services]);
  const signupPkg = signupId ? services.find((s) => s.id === signupId) : undefined;

  const openSignup = useCallback(
    (key: string) => {
      const pkg = services.find((s) => (s.id === key || s.title === key) && isDirectSignup(s));
      if (pkg) setSignupId(pkg.id);
    },
    [services],
  );

  const openCall = useCallback((serviceTitle?: string) => {
    setChooserOpen(false);
    setSignupId(null);
    setServiceTier(serviceTitle ?? "");
    setBookingOpen(true);
  }, []);

  const openBooking = useCallback(
    (serviceTitle?: string) => {
      if (!serviceTitle) {
        setChooserOpen(true);
        return;
      }
      const direct = serviceTitle && services.find((s) => s.title === serviceTitle && isDirectSignup(s));
      if (direct) {
        setSignupId(direct.id);
        return;
      }
      setServiceTier(serviceTitle ?? "");
      setBookingOpen(true);
    },
    [services],
  );

  return (
    <MotionConfig reducedMotion="user">
      <BookingContext.Provider value={{ openBooking, openCall, openSignup }}>
        <div className="min-h-screen bg-site-paper font-site text-site-graphite antialiased selection:bg-site-amber/40">
          {!bare && <SiteNavbar />}
          <main id="main">{children}</main>
          {!bare && <SiteFooter />}
        </div>

        {bookingOpen && (
          <Suspense fallback={null}>
            <DiscoveryModal
              isOpen={bookingOpen}
              onClose={() => setBookingOpen(false)}
              serviceTier={serviceTier}
              services={callServices}
            />
          </Suspense>
        )}

        {chooserOpen && (
          <Suspense fallback={null}>
            <GetStartedModal
              packages={services.filter(isDirectSignup)}
              onClose={() => setChooserOpen(false)}
              onSignup={(id) => {
                setChooserOpen(false);
                setSignupId(id);
              }}
              onBookCall={() => openCall()}
            />
          </Suspense>
        )}

        {signupPkg && (
          <Suspense fallback={null}>
            <SignupModal
              pkg={signupPkg}
              onClose={() => setSignupId(null)}
              onBookCall={() => {
                setSignupId(null);
                setServiceTier("");
                setBookingOpen(true);
              }}
            />
          </Suspense>
        )}
      </BookingContext.Provider>
    </MotionConfig>
  );
};
