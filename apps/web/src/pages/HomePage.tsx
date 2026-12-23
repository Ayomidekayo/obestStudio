import { useEffect, useMemo, useState } from "react";
import { BrandMark } from "../components/BrandMark";
import { WhatsAppButton } from "../components/WhatsAppButton";
import { siteApi } from "../lib/site.api";
import type { HomepagePackage, PublicHomepage } from "../types";
import { Link } from "react-router-dom";

const demoPackages: HomepagePackage[] = [
  {
    id: "preview-portrait",
    slug: "portrait-session",
    name: "Portrait Session",
    category: "PERSONAL PORTRAITS",
    tagline: "A little more you.",
    description:
      "An easy, guided studio session for portraits that feel natural, confident and unmistakably yours.",
    priceKobo: 3500000,
    paymentPolicy: "FLEXIBLE",
    depositPercentage: 30,
    allowPayLater: true,
    includedPhotos: 5,
    features: [
      "45-minute guided session",
      "5 professionally edited images",
      "One outfit change",
      "Private image-selection gallery",
    ],
    badge: "A GOOD PLACE TO START",
    isFeatured: false,
    imageUrl:
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=900&q=85",
  },
  {
    id: "preview-signature",
    slug: "signature-experience",
    name: "Signature Experience",
    category: "CREATIVE PORTRAITS",
    tagline: "Make room for the extraordinary.",
    description:
      "More time, more variety and a little more room to bring an idea to life.",
    priceKobo: 6500000,
    paymentPolicy: "FLEXIBLE",
    depositPercentage: 30,
    allowPayLater: true,
    includedPhotos: 12,
    features: [
      "90-minute creative session",
      "12 professionally edited images",
      "Two outfit changes",
      "Creative direction and styling",
    ],
    badge: "MOST LOVED",
    isFeatured: true,
    imageUrl:
      "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=900&q=85",
  },
  {
    id: "preview-couple",
    slug: "couple-story",
    name: "The Couple Story",
    category: "COUPLES & CELEBRATIONS",
    tagline: "Two people. One beautiful story.",
    description:
      "A relaxed session for engagements, anniversaries and everything worth celebrating together.",
    priceKobo: 12000000,
    paymentPolicy: "DEPOSIT",
    depositPercentage: 40,
    allowPayLater: true,
    includedPhotos: 20,
    features: [
      "Two-hour session",
      "20 professionally edited images",
      "Two studio sets or locations",
      "Private image-selection gallery",
    ],
    badge: null,
    isFeatured: false,
    imageUrl:
      "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=900&q=85",
  },
];

const services = [
  {
    number: "01",
    title: "Portraits & headshots",
    description:
      "Personal portraits, graduation photographs and polished corporate headshots.",
    image:
      "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=900&q=85",
  },
  {
    number: "02",
    title: "Families & celebrations",
    description:
      "Birthday, family, engagement and milestone sessions that feel like you.",
    image:
      "https://images.unsplash.com/photo-1511895426328-dc8714191300?auto=format&fit=crop&w=900&q=85",
  },
  {
    number: "03",
    title: "Events & weddings",
    description:
      "Thoughtful coverage of the moments you will want to return to.",
    image:
      "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=900&q=85",
  },
  {
    number: "04",
    title: "Products & brands",
    description:
      "Clean, considered images for products, campaigns and growing businesses.",
    image:
      "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=85",
  },
];

function formatNaira(kobo: number): string {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(kobo / 100);
}

function PackageCard({ item }: { item: HomepagePackage }) {
  return (
    <article
      className={`group overflow-hidden rounded-[1.75rem] border border-[#e3e7e1] bg-white ${item.isFeatured ? "ring-1 ring-[#c8a56a]" : ""}`}
    >
      <div className="relative h-64 overflow-hidden bg-[#e9eeeb]">
        <img
          src={item.imageUrl}
          alt={item.name}
          loading="lazy"
          className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
        />
        {item.badge && (
          <span className="absolute left-5 top-5 rounded-full bg-[#f5efe2] px-3 py-1.5 text-[10px] font-bold tracking-[0.16em] text-[#84663c]">
            {item.badge}
          </span>
        )}
      </div>
      <div className="p-6 sm:p-7">
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#9a845e]">
          {item.category}
        </p>
        <h3 className="mt-3 font-serif text-2xl text-[#254f62]">{item.name}</h3>
        <p className="mt-2 text-sm leading-6 text-[#71828a]">
          {item.description}
        </p>
        <div className="mt-5 flex items-end justify-between gap-3 border-t border-[#edf0eb] pt-5">
          <div>
            <p className="text-xs text-[#8a999b]">From</p>
            <p className="mt-1 text-xl font-semibold text-[#254f62]">
              {formatNaira(item.priceKobo)}
            </p>
          </div>
         <div className="mt-5 grid grid-cols-2 gap-3">
  <Link
    to={`/book/${encodeURIComponent(item.slug)}`}
    className="inline-flex items-center justify-center rounded-full bg-[#315c6e] px-4 py-3 text-xs font-semibold text-white transition hover:bg-[#396a7b]"
  >
    Book now ↗
  </Link>

  <a
    href="#contact"
    className="inline-flex items-center justify-center rounded-full border border-[#d6dfdc] px-4 py-3 text-xs font-semibold text-[#274d5e] transition hover:bg-[#faf7f0]"
  >
    Ask a question
  </a>
</div>
        </div>
      </div>
    </article>
  );
}

export function HomePage() {
  const [homepage, setHomepage] = useState<PublicHomepage | null>(null);
  const [loading, setLoading] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);
  const [apiUnavailable, setApiUnavailable] = useState(false);

  useEffect(() => {
    let active = true;
    siteApi
      .homepage()
      .then((data) => {
        if (!active) return;
        setHomepage(data);
        const firstAnnouncement = data.announcements?.[0];
        if (firstAnnouncement?.showOncePerVisitor) {
          try {
            setAnnouncementDismissed(
              window.localStorage.getItem(
                `obest-announcement-${firstAnnouncement.id}`,
              ) === "dismissed",
            );
          } catch {
            setAnnouncementDismissed(false);
          }
        }
      })
      .catch(() => {
        if (active) setApiUnavailable(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const packages = useMemo(
    () => (homepage?.packages?.length ? homepage.packages : demoPackages),
    [homepage],
  );
  const announcement = homepage?.announcements?.[0];
  function dismissAnnouncement() {
    setAnnouncementDismissed(true);
    if (announcement?.showOncePerVisitor) {
      try {
        window.localStorage.setItem(
          `obest-announcement-${announcement.id}`,
          "dismissed",
        );
      } catch {
        /* Storage may be unavailable in private browsing. */
      }
    }
  }

  const navLinks = [
    { href: "#services", label: "What we do" },
    { href: "#packages", label: "Experiences" },
    { href: "#about", label: "Our studio" },
    { href: "#contact", label: "Contact" },
  ];

  return (
    <main className="min-h-screen bg-[#f7f5ef] text-[#254f62]">
      {announcement &&
        announcement.displayMode === "BANNER" &&
        !announcementDismissed && (
          <div className="relative flex flex-col items-center justify-center gap-2 bg-[#e9e2d3] px-12 py-3 text-center text-sm text-[#415b66] sm:flex-row sm:gap-4">
            {announcement.celebrationEffectEnabled && (
              <span aria-hidden="true" className="text-[#b58b4d]">
                ✦
              </span>
            )}
            <span className="font-semibold">{announcement.title}</span>
            <span className="max-w-2xl text-xs sm:text-sm">
              {announcement.message}
            </span>
            <button
              onClick={dismissAnnouncement}
              className="absolute right-4 top-1/2 -translate-y-1/2 px-2 py-1 text-lg text-[#607783]"
              aria-label="Dismiss announcement"
            >
              ×
            </button>
          </div>
        )}

      {announcement &&
        announcement.displayMode === "MODAL" &&
        !announcementDismissed && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#254f62]/35 px-4 py-8 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="seasonal-announcement-title"
          >
            <div className="relative w-full max-w-xl rounded-[2rem] border border-[#e6dfd1] bg-[#fffefa] p-7 shadow-[0_30px_90px_rgba(37,79,98,0.22)] sm:p-10">
              <button
                onClick={dismissAnnouncement}
                className="absolute right-5 top-5 rounded-full border border-[#e2e8e1] px-3 py-1 text-lg text-[#70838a] hover:bg-[#f5f7f2]"
                aria-label="Close announcement"
              >
                ×
              </button>
              <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#a17c4e]">
                A note from Obest
              </p>
              {announcement.celebrationEffectEnabled && (
                <p className="mt-5 text-2xl text-[#b18b56]" aria-hidden="true">
                  ✦ ✧ ✦
                </p>
              )}
              <h2
                id="seasonal-announcement-title"
                className="mt-4 max-w-md font-serif text-3xl leading-tight text-[#254f62] sm:text-4xl"
              >
                {announcement.title}
              </h2>
              <p className="mt-4 text-sm leading-7 text-[#71838a]">
                {announcement.message}
              </p>
              {announcement.buttonLabel && announcement.buttonUrl && (
                <a
                  href={announcement.buttonUrl}
                  onClick={dismissAnnouncement}
                  className="mt-7 inline-flex rounded-full bg-[#315c6e] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#396a7b]"
                >
                  {announcement.buttonLabel} <span className="ml-3">↗</span>
                </a>
              )}
            </div>
          </div>
        )}

      <header className="relative z-30 border-b border-[#e5e8e2] bg-[#f7f5ef]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8 lg:px-12">
          <BrandMark />
          <nav className="hidden items-center gap-8 lg:flex">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-sm font-medium text-[#647984] transition hover:text-[#a17a43]"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <div className="hidden items-center gap-3 lg:flex">
            <a
              href="/staff/sign-in"
              className="rounded-full border border-[#cbd8d6] px-5 py-3 text-sm font-semibold text-[#264b5c] transition hover:border-[#b89a65] hover:bg-white"
            >
              Staff sign in
            </a>
            <a
              href="#contact"
              className="rounded-full bg-[#254f62] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#396a7b]"
            >
              Make an enquiry <span aria-hidden="true">↗</span>
            </a>
          </div>
          <button
            onClick={() => setMenuOpen((value) => !value)}
            className="rounded-xl border border-[#dce4df] px-3 py-2 text-sm font-semibold text-[#315365] lg:hidden"
            aria-expanded={menuOpen}
            aria-label="Toggle navigation"
          >
            {menuOpen ? "Close" : "Menu"}
          </button>
        </div>
        {menuOpen && (
          <nav className="grid gap-1 border-t border-[#e4e9e3] bg-[#fbfaf6] px-5 py-4 lg:hidden">
            {navLinks.map((link) => (
              <a
                onClick={() => setMenuOpen(false)}
                key={link.href}
                href={link.href}
                className="rounded-lg px-3 py-3 text-sm font-medium text-[#526b77] hover:bg-white"
              >
                {link.label}
              </a>
            ))}
            <a
              href="/staff/sign-in"
              className="mt-2 rounded-xl border border-[#dce4df] px-4 py-3 text-center text-sm font-semibold text-[#264b5c]"
            >
              Staff sign in
            </a>
          </nav>
        )}
      </header>

      <section className="mx-auto grid max-w-7xl items-center gap-10 px-5 pb-20 pt-12 sm:px-8 sm:pt-16 lg:grid-cols-[0.94fr_1.06fr] lg:gap-16 lg:px-12 lg:pb-28 lg:pt-20">
        <div className="max-w-2xl">
          <p className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.24em] text-[#9a7c4f]">
            <span className="h-px w-8 bg-[#c2a16c]" /> A thoughtful photography
            experience
          </p>
          <h1 className="mt-7 font-serif text-[3.5rem] leading-[1.02] tracking-[-0.045em] text-[#254f62] sm:text-6xl lg:text-[5.15rem]">
            Stories worth{" "}
            <span className="italic text-[#b18b56]">keeping.</span>
          </h1>
          <p className="mt-7 max-w-xl text-base leading-8 text-[#6d8087] sm:text-lg">
            The people, milestones and little details that make your story yours
            deserve to be remembered beautifully. Come as you are. We&apos;ll
            take care of the rest.
          </p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <a
              href="#packages"
              className="inline-flex items-center justify-center gap-3 rounded-full bg-[#254f62] px-7 py-4 text-sm font-semibold text-white shadow-[0_12px_28px_rgba(37,79,98,0.14)] transition hover:-translate-y-0.5 hover:bg-[#396a7b]"
            >
              Explore our experiences <span>↗</span>
            </a>
            <a
              href="#services"
              className="inline-flex items-center justify-center rounded-full border border-[#d5dfdc] px-7 py-4 text-sm font-semibold text-[#35596a] transition hover:bg-white"
            >
              Discover the studio
            </a>
          </div>
          <div className="mt-12 flex flex-wrap items-center gap-x-8 gap-y-4 border-t border-[#e1e6df] pt-7">
            <div>
              <p className="font-serif text-2xl text-[#254f62]">01</p>
              <p className="mt-1 text-[10px] uppercase tracking-[0.16em] text-[#829196]">
                Personal approach
              </p>
            </div>
            <div className="h-9 w-px bg-[#e1e6df]" />
            <div>
              <p className="font-serif text-2xl text-[#254f62]">02</p>
              <p className="mt-1 text-[10px] uppercase tracking-[0.16em] text-[#829196]">
                Careful retouching
              </p>
            </div>
            <div className="h-9 w-px bg-[#e1e6df]" />
            <div>
              <p className="font-serif text-2xl text-[#254f62]">03</p>
              <p className="mt-1 text-[10px] uppercase tracking-[0.16em] text-[#829196]">
                Made to last
              </p>
            </div>
          </div>
        </div>
        <div className="relative mx-auto w-full max-w-[620px]">
          <div className="absolute -right-4 -top-5 h-28 w-28 rounded-full border border-[#d8c29b] sm:-right-8 sm:-top-8 sm:h-40 sm:w-40" />
          <div className="relative overflow-hidden rounded-[2rem] rounded-bl-[7rem] bg-[#dbe3df] shadow-[0_28px_70px_rgba(41,67,75,0.16)]">
            <img
              src="https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=1400&q=90"
              alt="Portrait session at Obest Photo Studio"
              className="h-[470px] w-full object-cover sm:h-[590px]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#17384b]/40 via-transparent to-transparent" />
            <div className="absolute bottom-6 left-6 right-6 flex items-end justify-between gap-3 sm:bottom-8 sm:left-8 sm:right-8">
              <div className="max-w-xs text-white">
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/75">
                  The Obest feeling
                </p>
                <p className="mt-2 font-serif text-2xl sm:text-3xl">
                  Comfortable. Considered. You.
                </p>
              </div>
              <div className="rounded-full border border-white/50 bg-white/15 p-4 text-xl text-white backdrop-blur">
                ✳
              </div>
            </div>
          </div>
          <div className="absolute -bottom-7 -left-5 hidden max-w-[230px] rounded-2xl border border-[#e4e8e2] bg-[#fffefa] p-5 shadow-xl sm:block">
            <p className="font-serif text-lg text-[#254f62]">
              Every frame has a feeling.
            </p>
            <p className="mt-1 text-xs leading-5 text-[#819096]">
              We make the process as memorable as the photographs.
            </p>
          </div>
        </div>
      </section>

      <section
        id="services"
        className="bg-[#edf1ec] px-5 py-20 sm:px-8 lg:px-12 lg:py-24"
      >
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#9a7c4f]">
                What we create
              </p>
              <h2 className="mt-4 max-w-xl font-serif text-4xl leading-tight tracking-tight text-[#254f62] sm:text-5xl">
                A space for every kind of story.
              </h2>
            </div>
            <p className="max-w-md text-sm leading-7 text-[#71838a]">
              From a simple portrait to an occasion shared with everyone you
              love, we bring care and intention to every assignment.
            </p>
          </div>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {services.map((service) => (
              <article
                key={service.number}
                className="group overflow-hidden rounded-[1.5rem] bg-white"
              >
                <div className="h-56 overflow-hidden bg-[#d9e3df]">
                  <img
                    src={service.image}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                  />
                </div>
                <div className="p-6">
                  <p className="text-[10px] font-bold tracking-[0.2em] text-[#b08b56]">
                    {service.number}
                  </p>
                  <h3 className="mt-3 font-serif text-xl text-[#254f62]">
                    {service.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-[#7a8b90]">
                    {service.description}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="packages" className="px-5 py-20 sm:px-8 lg:px-12 lg:py-24">
        <div className="mx-auto max-w-7xl">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#9a7c4f]">
              Curated experiences
            </p>
            <h2 className="mt-4 font-serif text-4xl tracking-tight text-[#254f62] sm:text-5xl">
              Find your kind of session.
            </h2>
            <p className="mt-4 text-sm leading-7 text-[#71838a]">
              A starting point for the moments you want to keep. We can tailor
              an experience around your idea, schedule and needs.
            </p>
          </div>
          {apiUnavailable && (
            <p className="mx-auto mt-6 max-w-xl rounded-xl border border-[#e6dcc8] bg-[#faf5e9] px-4 py-3 text-center text-xs text-[#7b6848]">
              Preview packages are being shown while the studio service
              connects. Staff sign-in still requires the API to be running.
            </p>
          )}
          {loading && (
            <p className="mt-10 text-center text-sm text-[#829196]">
              Loading studio experiences…
            </p>
          )}
          <div className="mt-12 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {packages.map((item) => (
              <PackageCard key={item.id} item={item} />
            ))}
          </div>
        </div>
      </section>

      <section
        id="about"
        className="bg-[#254f62] px-5 py-20 text-white sm:px-8 lg:px-12 lg:py-24"
      >
        <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="relative mx-auto w-full max-w-lg overflow-hidden rounded-[2rem] rounded-tr-[7rem] bg-[#315b6a]">
            <img
              src="https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=1200&q=85"
              alt="Camera equipment in the studio"
              loading="lazy"
              className="h-[420px] w-full object-cover opacity-90 sm:h-[500px]"
            />
          </div>
          <div className="max-w-2xl">
            <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#d6b47d]">
              A little about us
            </p>
            <h2 className="mt-5 font-serif text-4xl leading-tight tracking-tight sm:text-5xl">
              More than a picture. A feeling you can return to.
            </h2>
            <p className="mt-7 text-base leading-8 text-white/70">
              At Obest, we believe the best photographs begin with people
              feeling comfortable, seen and understood. We take time to listen,
              guide the process and give every image the attention it deserves.
            </p>
            <p className="mt-4 text-base leading-8 text-white/70">
              From the first conversation to the final delivery, our goal is to
              make creating and keeping your memories feel effortless.
            </p>
            <a
              href="#contact"
              className="mt-9 inline-flex items-center gap-3 rounded-full bg-[#d3b178] px-7 py-4 text-sm font-semibold text-[#254f62] transition hover:bg-[#e2c48f]"
            >
              Let&apos;s create something <span>↗</span>
            </a>
          </div>
        </div>
      </section>

      <section id="contact" className="px-5 py-20 sm:px-8 lg:px-12 lg:py-24">
        <div className="mx-auto max-w-7xl rounded-[2rem] bg-[#e9e3d7] px-7 py-12 sm:px-12 sm:py-16 lg:px-20">
          <div className="grid items-center gap-8 lg:grid-cols-[1fr_auto]">
            <div className="max-w-2xl">
              <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#957346]">
                Your story starts here
              </p>
              <h2 className="mt-4 font-serif text-4xl leading-tight tracking-tight text-[#254f62] sm:text-5xl">
                Have something in mind?
              </h2>
              <p className="mt-4 text-sm leading-7 text-[#687b81]">
                Tell us what you are planning. Our secretary will help you
                choose a session, understand the packages and take the next
                step.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
              <WhatsAppButton
                compact
                message="Hello Obest Photo Studio. I would like to make a booking enquiry."
              />
              <a
                href="#packages"
                className="rounded-full border border-[#bdc7c2] px-5 py-3 text-center text-sm font-semibold text-[#35596a] transition hover:bg-white"
              >
                View experiences
              </a>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#e2e7e0] px-5 py-8 sm:px-8 lg:px-12">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-5 sm:flex-row sm:items-center">
          <BrandMark compact />
          <p className="text-xs text-[#89969a]">
            © {new Date().getFullYear()} Obest Photo Studio. All rights
            reserved.
          </p>
          <a
            href="/staff/sign-in"
            className="text-xs font-semibold text-[#526f7b] hover:text-[#a17a43]"
          >
            Staff portal ↗
          </a>
        </div>
      </footer>
      <WhatsAppButton message="Hello Obest Photo Studio. I would like to make an enquiry." />
    </main>
  );
}
