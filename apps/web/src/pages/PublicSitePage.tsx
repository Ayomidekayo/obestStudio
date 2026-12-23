import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BrandMark } from '../components/BrandMark';
import { WhatsAppButton } from '../components/WhatsAppButton';
import { getPublicHomepageData, getPublishedSitePage, type PublishedSitePage, type PublishedSiteSection } from '../lib/public-site-content.api';
import type { HomepageAnnouncement, HomepagePackage } from '../types';
import { catalogApi, type PublicCatalogCategory, type PublicCatalogPackage } from '../lib/catalog.api';

interface PublicSitePageProps {
  slug: 'home' | 'about' | 'contact';
  fallback?: ReactNode;
}


function formatNaira(kobo: number): string {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency', currency: 'NGN', maximumFractionDigits: 0,
  }).format(kobo / 100);
}

function normaliseInternalLink(value: string | null | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return '/contact';
  try {
    const parsed = new URL(value, window.location.origin);
    if (parsed.origin !== window.location.origin) return '/contact';
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return '/contact';
  }
}

function sectionId(section: PublishedSiteSection): string {
  if (section.type === 'SERVICE_GRID') return 'services';
  if (section.type === 'PACKAGE_GRID') return 'packages';
  if (section.type === 'GALLERY') return 'portfolio';
  if (section.type === 'CONTACT') return 'contact';
  return section.key.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
}

function PageHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const links = [
    { to: '/#services', label: 'What we do' },
    { to: '/#packages', label: 'Experiences' },
    { to: '/about', label: 'Our studio' },
    { to: '/contact', label: 'Contact' },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[#e5e8e2] bg-[#fbfaf6]/95 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3.5 sm:px-8 lg:px-12">
        <BrandMark />
        <nav className="hidden items-center gap-7 lg:flex" aria-label="Main navigation">
          {links.map((item) => <Link key={item.to} to={item.to} className="text-sm font-medium text-[#687d80] transition hover:text-[#a17c4e]">{item.label}</Link>)}
        </nav>
        <div className="hidden items-center gap-3 lg:flex">
          <Link to="/staff/sign-in" className="rounded-full border border-[#cfdbd5] px-5 py-3 text-sm font-semibold text-[#315767] transition hover:bg-white">Staff sign in</Link>
          <Link to="/contact?intent=booking" className="rounded-full bg-[#315c6e] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#396a7b]">Make an enquiry <span aria-hidden="true">↗</span></Link>
        </div>
        <button type="button" onClick={() => setMenuOpen((open) => !open)} className="grid h-11 w-11 place-items-center rounded-full border border-[#dce5df] text-xl text-[#315767] lg:hidden" aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen}>{menuOpen ? '×' : '☰'}</button>
      </div>
      {menuOpen && <nav className="grid gap-2 border-t border-[#e8ece6] bg-[#fbfaf6] px-5 py-4 lg:hidden" aria-label="Mobile navigation">
        {links.map((item) => <Link key={item.to} to={item.to} onClick={() => setMenuOpen(false)} className="rounded-xl px-4 py-3 text-sm font-medium text-[#526d75] hover:bg-white">{item.label}</Link>)}
        <Link to="/staff/sign-in" onClick={() => setMenuOpen(false)} className="rounded-xl border border-[#dce5df] px-4 py-3 text-sm font-semibold text-[#315767]">Staff sign in</Link>
      </nav>}
    </header>
  );
}

function Announcement({ item }: { item: HomepageAnnouncement }) {
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    if (!item.showOncePerVisitor) return;
    try { setDismissed(window.localStorage.getItem(`obest-announcement-${item.id}`) === 'dismissed'); }
    catch { setDismissed(false); }
  }, [item.id, item.showOncePerVisitor]);

  function dismiss() {
    setDismissed(true);
    if (item.showOncePerVisitor) {
      try { window.localStorage.setItem(`obest-announcement-${item.id}`, 'dismissed'); } catch { /* Ignore unavailable storage. */ }
    }
  }

  if (dismissed) return null;
  if (item.displayMode === 'BANNER') {
    return <div className="relative flex flex-col items-center justify-center gap-2 bg-[#eee7d9] px-12 py-3 text-center text-sm text-[#415b66] sm:flex-row sm:gap-4">
      {item.celebrationEffectEnabled && <span aria-hidden="true" className="text-[#b58b4d]">✦</span>}
      <strong>{item.title}</strong><span className="max-w-2xl text-xs sm:text-sm">{item.message}</span>
      {item.buttonLabel && <Link to={normaliseInternalLink(item.buttonUrl)} onClick={dismiss} className="text-xs font-bold underline underline-offset-4">{item.buttonLabel}</Link>}
      <button type="button" onClick={dismiss} className="absolute right-4 top-1/2 -translate-y-1/2 px-2 py-1 text-lg" aria-label="Dismiss announcement">×</button>
    </div>;
  }
  return <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#254f62]/40 px-4 py-8 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby={`announcement-${item.id}`}>
    <div className="relative w-full max-w-xl rounded-[2rem] border border-[#e6dfd1] bg-[#fffefa] p-7 shadow-2xl sm:p-10">
      <button type="button" onClick={dismiss} className="absolute right-5 top-5 rounded-full border border-[#e2e8e1] px-3 py-1 text-lg text-[#70838a]" aria-label="Close announcement">×</button>
      <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#a17c4e]">A note from Obest</p>
      {item.celebrationEffectEnabled && <p className="mt-5 text-2xl text-[#b18b56]" aria-hidden="true">✦ ✧ ✦</p>}
      <h2 id={`announcement-${item.id}`} className="mt-4 max-w-md font-serif text-3xl leading-tight text-[#254f62] sm:text-4xl">{item.title}</h2>
      <p className="mt-4 whitespace-pre-line text-sm leading-7 text-[#71838a]">{item.message}</p>
      {item.buttonLabel && <Link to={normaliseInternalLink(item.buttonUrl)} onClick={dismiss} className="mt-7 inline-flex rounded-full bg-[#315c6e] px-6 py-3 text-sm font-semibold text-white">{item.buttonLabel} <span className="ml-3">↗</span></Link>}
    </div>
  </div>;
}

function CtaButton({ label, destination }: { label: string | null; destination: string | null }) {
  if (!label) return null;
  const to = normaliseInternalLink(destination);
  return <Link to={to} className="mt-7 inline-flex items-center justify-center gap-3 rounded-full bg-[#315c6e] px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#396a7b]">{label}<span aria-hidden="true">↗</span></Link>;
}

function CategoryGrid({ categories }: { categories: PublicCatalogCategory[] }) {
  if (!categories.length) return <p className="mt-8 text-center text-sm text-[#849397]">Our service categories are being updated. Please contact the studio and we'll help you choose the right service.</p>;
  return <div className="mt-10 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">{categories.map((category, index) => <article key={category.id ?? category.slug} className="group overflow-hidden rounded-[1.5rem] border border-[#e4eae3] bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-md">
    <div className="h-44 overflow-hidden bg-[#e9eeeb]">{category.imageUrl ? <img src={category.imageUrl} alt={category.name} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-105"/> : <div className="grid h-full place-items-center text-xs text-[#82958d]">Photography category</div>}</div>
    <div className="p-5"><p className="text-[10px] font-bold tracking-[0.2em] text-[#b08b56]">{String(index + 1).padStart(2, '0')}</p><h3 className="mt-3 font-serif text-xl text-[#254f62]">{category.name}</h3>{category.description && <p className="mt-2 line-clamp-3 text-sm leading-6 text-[#7a8b90]">{category.description}</p>}<div className="mt-4 flex items-center justify-between gap-3 border-t border-[#edf0eb] pt-4"><span className="text-[11px] text-[#829196]">{category.packageCount} {category.packageCount === 1 ? 'package' : 'packages'}</span>{category.startingPriceKobo !== null && <span className="text-xs font-semibold text-[#315767]">From {formatNaira(category.startingPriceKobo)}</span>}</div><Link to="/#packages" className="mt-4 inline-flex text-xs font-semibold text-[#315c6e] hover:text-[#a17c4e]">Explore packages <span className="ml-2">↗</span></Link></div>
  </article>)}</div>;
}

function PackageGrid({ packages }: { packages: PublicCatalogPackage[] }) {
  if (packages.length === 0) return <p className="mt-8 text-center text-sm text-[#849397]">Studio experiences will be available here soon. Please contact us to discuss your photography needs.</p>;
  return <div className="mt-10 grid gap-6 md:grid-cols-2 xl:grid-cols-3">{packages.map((item) => <article key={item.id} className={`group overflow-hidden rounded-[1.75rem] border border-[#e3e7e1] bg-white ${item.isFeatured ? 'ring-1 ring-[#c8a56a]' : ''}`}>
    <div className="relative h-64 overflow-hidden bg-[#e9eeeb]">{item.imageUrl && <img src={item.imageUrl} alt={item.name} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-105"/>}{item.badge && <span className="absolute left-5 top-5 rounded-full bg-[#f5efe2] px-3 py-1.5 text-[10px] font-bold tracking-[0.16em] text-[#84663c]">{item.badge}</span>}{item.discountEnabled && item.discountLabel && <span className="absolute right-5 top-5 rounded-full bg-[#315c6e] px-3 py-1.5 text-[10px] font-bold tracking-[0.12em] text-white">{item.discountLabel}</span>}</div>
    <div className="p-6 sm:p-7"><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#9a845e]">{item.category}</p><h3 className="mt-3 font-serif text-2xl text-[#254f62]">{item.name}</h3><p className="mt-2 text-sm leading-6 text-[#71828a]">{item.description}</p><div className="mt-5 border-t border-[#edf0eb] pt-5"><p className="text-xs text-[#8a999b]">Package price</p><div className="mt-1 flex flex-wrap items-baseline gap-2">{item.discountEnabled && <span className="text-sm text-[#98a49e] line-through">{formatNaira(item.priceKobo)}</span>}<span className="text-xl font-semibold text-[#254f62]">{formatNaira(item.currentPriceKobo)}</span></div>{item.includedPhotos > 0 && <p className="mt-2 text-[11px] text-[#829196]">Includes {item.includedPhotos} edited {item.includedPhotos === 1 ? 'photograph' : 'photographs'}</p>}</div><Link to={`/book/${encodeURIComponent(item.slug)}`} className="mt-5 inline-flex w-full items-center justify-center rounded-full bg-[#315c6e] px-5 py-3 text-xs font-semibold text-white transition hover:bg-[#396a7b]">Book now <span className="ml-2">↗</span></Link></div>
  </article>)}</div>;
}

function SectionContent({ section, packages, categories }: { section: PublishedSiteSection; packages: PublicCatalogPackage[]; categories: PublicCatalogCategory[] }) {
  const heading = section.heading;
  const image = section.imageUrl && section.imageUrl.startsWith('https://') ? section.imageUrl : null;
  const cta = <CtaButton label={section.buttonLabel} destination={section.buttonUrl}/>;
  const body = section.body;
  const anchor = sectionId(section);

  if (section.type === 'HERO') return <section id={anchor} className="mx-auto grid max-w-7xl items-center gap-10 px-5 pb-20 pt-14 sm:px-8 lg:grid-cols-[0.94fr_1.06fr] lg:gap-16 lg:px-12 lg:pb-28 lg:pt-20">
    <div className="max-w-2xl">{section.eyebrow && <p className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.24em] text-[#9a7c4f]"><span className="h-px w-8 bg-[#c2a16c]"/>{section.eyebrow}</p>}{heading && <h1 className="mt-7 font-serif text-[2.8rem] leading-[1.05] tracking-[-0.045em] text-[#254f62] sm:text-6xl">{heading}</h1>}{section.subheading && <p className="mt-7 max-w-xl whitespace-pre-line text-base leading-8 text-[#6d8087] sm:text-lg">{section.subheading}</p>}{body && <p className="mt-4 max-w-xl whitespace-pre-line text-sm leading-7 text-[#71838a]">{body}</p>}{cta}</div>
    <div className="relative mx-auto w-full max-w-[620px]">{image ? <div className="relative overflow-hidden rounded-[2rem] rounded-bl-[7rem] bg-[#dbe3df] shadow-[0_28px_70px_rgba(41,67,75,0.16)]"><img src={image} alt={heading ?? 'Obest Photo Studio'} className="h-[360px] w-full object-cover sm:h-[520px]"/></div> : <div className="grid h-[300px] place-items-center rounded-[2rem] rounded-bl-[6rem] bg-[#e6ece6] text-center text-sm text-[#81928c] sm:h-[480px]">Your studio photograph will appear here.</div>}</div>
  </section>;

  if (section.type === 'SERVICE_GRID') return <section id={anchor} className="bg-[#edf1ec] px-5 py-20 sm:px-8 lg:px-12 lg:py-24"><div className="mx-auto max-w-7xl"><div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end"><div>{section.eyebrow && <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#9a7c4f]">{section.eyebrow}</p>}{heading && <h2 className="mt-4 max-w-xl font-serif text-4xl leading-tight text-[#254f62] sm:text-5xl">{heading}</h2>}</div>{section.subheading && <p className="max-w-md whitespace-pre-line text-sm leading-7 text-[#71838a]">{section.subheading}</p>}</div>{body && <p className="mt-5 max-w-3xl whitespace-pre-line text-sm leading-7 text-[#71838a]">{body}</p>}<CategoryGrid categories={categories}/>{cta}</div></section>;

  if (section.type === 'PACKAGE_GRID') return <section id={anchor} className="px-5 py-20 sm:px-8 lg:px-12 lg:py-24"><div className="mx-auto max-w-7xl"><div className="mx-auto max-w-2xl text-center">{section.eyebrow && <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#9a7c4f]">{section.eyebrow}</p>}{heading && <h2 className="mt-4 font-serif text-4xl tracking-tight text-[#254f62] sm:text-5xl">{heading}</h2>}{section.subheading && <p className="mt-4 whitespace-pre-line text-sm leading-7 text-[#71838a]">{section.subheading}</p>}</div><PackageGrid packages={packages}/>{cta}</div></section>;

  if (section.type === 'IMAGE_TEXT') return <section id={anchor} className="px-5 py-16 sm:px-8 lg:px-12 lg:py-24"><div className="mx-auto grid max-w-7xl items-center gap-10 rounded-[2rem] bg-[#edf1ec] p-6 sm:p-10 lg:grid-cols-2 lg:gap-16 lg:p-14">{image ? <img src={image} alt={heading ?? ''} loading="lazy" className="h-[280px] w-full rounded-[1.5rem] object-cover sm:h-[420px]"/> : <div className="grid h-[280px] place-items-center rounded-[1.5rem] bg-[#dfe7df] text-sm text-[#82958d] sm:h-[420px]">Studio image</div>}<div>{section.eyebrow && <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#9a7c4f]">{section.eyebrow}</p>}{heading && <h2 className="mt-4 font-serif text-4xl leading-tight text-[#254f62] sm:text-5xl">{heading}</h2>}{section.subheading && <p className="mt-4 text-lg leading-8 text-[#60767b]">{section.subheading}</p>}{body && <p className="mt-4 whitespace-pre-line text-sm leading-7 text-[#71838a]">{body}</p>}{cta}</div></div></section>;

  if (section.type === 'CTA' || section.type === 'CONTACT') return <section id={anchor} className="px-5 py-16 sm:px-8 lg:px-12 lg:py-20"><div className="mx-auto max-w-7xl rounded-[2rem] bg-[#e9e3d7] px-7 py-12 sm:px-12 sm:py-16 lg:px-20"><div className="grid items-center gap-8 lg:grid-cols-[1fr_auto]"><div className="max-w-2xl">{section.eyebrow && <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#957346]">{section.eyebrow}</p>}{heading && <h2 className="mt-4 font-serif text-4xl leading-tight tracking-tight text-[#254f62] sm:text-5xl">{heading}</h2>}{section.subheading && <p className="mt-4 text-lg leading-8 text-[#687b81]">{section.subheading}</p>}{body && <p className="mt-4 whitespace-pre-line text-sm leading-7 text-[#687b81]">{body}</p>}{cta}</div><div className="flex flex-col gap-3"><WhatsAppButton compact message="Hello Obest Photo Studio. I would like to make an enquiry."/><Link to="/contact?intent=booking" className="rounded-full border border-[#bdc7c2] px-5 py-3 text-center text-sm font-semibold text-[#35596a] hover:bg-white">Make a booking enquiry</Link></div></div></div></section>;

  if (section.type === 'GALLERY') return <section id={anchor} className="px-5 py-20 sm:px-8 lg:px-12"><div className="mx-auto max-w-7xl">{section.eyebrow && <p className="text-center text-[10px] font-bold uppercase tracking-[0.24em] text-[#9a7c4f]">{section.eyebrow}</p>}{heading && <h2 className="mt-4 text-center font-serif text-4xl text-[#254f62] sm:text-5xl">{heading}</h2>}{section.subheading && <p className="mx-auto mt-4 max-w-2xl text-center text-sm leading-7 text-[#71838a]">{section.subheading}</p>}{image ? <div className="mt-10 overflow-hidden rounded-[2rem]"><img src={image} alt={heading ?? 'Obest Photo Studio portfolio'} loading="lazy" className="max-h-[620px] w-full object-cover"/></div> : <p className="mt-8 text-center text-sm text-[#829196]">Our portfolio is being curated. Please check back soon.</p>}{body && <p className="mx-auto mt-5 max-w-2xl whitespace-pre-line text-center text-sm leading-7 text-[#71838a]">{body}</p>}{cta}</div></section>;

  if (section.type === 'TESTIMONIALS') return <section id={anchor} className="bg-[#edf1ec] px-5 py-20 sm:px-8 lg:px-12"><div className="mx-auto max-w-4xl text-center">{section.eyebrow && <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#9a7c4f]">{section.eyebrow}</p>}{heading && <h2 className="mt-4 font-serif text-4xl text-[#254f62] sm:text-5xl">{heading}</h2>}{body && <blockquote className="mt-9 rounded-[1.75rem] bg-white px-7 py-10 font-serif text-xl leading-9 text-[#496773] shadow-sm sm:px-12 sm:text-2xl">“{body}”</blockquote>}{section.subheading && <p className="mt-5 text-xs font-semibold uppercase tracking-[0.16em] text-[#8b9a92]">{section.subheading}</p>}</div></section>;

  if (section.type === 'FAQ') {
    const entries = (body ?? '').split('\n').map((line) => line.trim()).filter(Boolean);
    return <section id={anchor} className="px-5 py-20 sm:px-8 lg:px-12"><div className="mx-auto max-w-4xl">{section.eyebrow && <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#9a7c4f]">{section.eyebrow}</p>}{heading && <h2 className="mt-4 font-serif text-4xl text-[#254f62] sm:text-5xl">{heading}</h2>}{section.subheading && <p className="mt-4 text-sm leading-7 text-[#71838a]">{section.subheading}</p>}<div className="mt-8 space-y-3">{entries.length ? entries.map((entry, index) => <details key={`${index}-${entry}`} className="group rounded-2xl border border-[#e3e9e2] bg-white p-5"><summary className="cursor-pointer list-none pr-6 font-semibold text-[#315767] marker:hidden">{entry.includes('|') ? entry.split('|')[0].replace(/^Q:\s*/i, '') : entry.replace(/^Q:\s*/i, '')}<span className="float-right text-[#9a845e] transition group-open:rotate-45">＋</span></summary><p className="mt-3 whitespace-pre-line text-sm leading-7 text-[#71838a]">{entry.includes('|') ? entry.split('|').slice(1).join('|').replace(/^A:\s*/i, '') : 'Please contact the studio and our secretary will be happy to assist.'}</p></details>) : <p className="text-sm text-[#829196]">Frequently asked questions will appear here soon.</p>}</div></div></section>;
  }

  return <section id={anchor} className="px-5 py-16 sm:px-8 lg:px-12"><div className="mx-auto max-w-4xl">{section.eyebrow && <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#9a7c4f]">{section.eyebrow}</p>}{heading && <h2 className="mt-4 font-serif text-4xl text-[#254f62] sm:text-5xl">{heading}</h2>}{section.subheading && <p className="mt-4 text-lg leading-8 text-[#687b81]">{section.subheading}</p>}{body && <p className="mt-4 whitespace-pre-line text-sm leading-8 text-[#71838a]">{body}</p>}{cta}</div></section>;
}

function NotPublished({ slug }: { slug: string }) {
  return <main className="grid min-h-[70vh] place-items-center bg-[#f7f5ef] px-5 py-16 text-center"><div className="max-w-lg"><BrandMark/><p className="mt-8 text-[10px] font-bold uppercase tracking-[0.2em] text-[#9a7c4f]">Obest Photo Studio</p><h1 className="mt-4 font-serif text-4xl text-[#254f62]">This page is being prepared.</h1><p className="mt-4 text-sm leading-7 text-[#71838a]">We're preparing this part of our website. In the meantime, return to the homepage or speak with our team.</p><div className="mt-7 flex flex-wrap justify-center gap-3"><Link to="/" className="rounded-full bg-[#315c6e] px-6 py-3 text-sm font-semibold text-white">Return home</Link><Link to="/contact" className="rounded-full border border-[#d6dfdc] px-6 py-3 text-sm font-semibold text-[#315767]">Contact the studio</Link></div><p className="mt-5 text-[10px] text-[#9aa6a3]">Requested page: {slug}</p></div></main>;
}

export function PublicSitePage({ slug, fallback }: PublicSitePageProps) {
  const location = useLocation();
  const [page, setPage] = useState<PublishedSitePage | null>(null);
  const [packages, setPackages] = useState<PublicCatalogPackage[]>([]);
  const [categories, setCategories] = useState<PublicCatalogCategory[]>([]);
  const [announcements, setAnnouncements] = useState<HomepageAnnouncement[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setNotFound(false);
    setLoadError(null);

    const pageRequest = getPublishedSitePage(slug);
    const homeDataRequest = slug === 'home'
      ? getPublicHomepageData().catch(() => null)
      : Promise.resolve(null);
    const catalogRequest = catalogApi.publicCatalog().then((response) => response.data).catch(() => null);

    Promise.all([pageRequest, homeDataRequest, catalogRequest])
      .then(([published, homeData, catalog]) => {
        if (!alive) return;
        setPage(published);
        const fallbackPackages: PublicCatalogPackage[] = (homeData?.packages ?? []).map((item: HomepagePackage) => ({
          ...item,
          categoryId: null,
          categorySlug: null,
          serviceCategoryId: null,
          longDescription: item.description,
          currentPriceKobo: item.priceKobo,
          discountEnabled: false,
          discountKobo: 0,
          discountLabel: null,
          discountType: null,
          discountValue: null,
          discountStartsAt: null,
          discountEndsAt: null,
          durationMinutes: null,
        }));
        setPackages(catalog?.packages ?? fallbackPackages);
        setCategories(catalog?.categories ?? []);
        setAnnouncements(homeData?.announcements ?? []);
      })
      .catch((error: unknown) => {
        if (!alive) return;
        const message = error instanceof Error ? error.message : 'The page could not be loaded.';
        if (message.toLowerCase().includes('not currently published') || message.includes('404')) setNotFound(true);
        else setLoadError(message);
      })
      .finally(() => { if (alive) setLoading(false); });

    return () => { alive = false; };
  }, [slug]);

  useEffect(() => {
    if (!page) return;
    document.title = page.metaTitle || `${page.title} | Obest Photo Studio`;
    let description = document.querySelector('meta[name="description"]');
    if (!description) {
      description = document.createElement('meta');
      description.setAttribute('name', 'description');
      document.head.appendChild(description);
    }
    if (page.metaDescription) description.setAttribute('content', page.metaDescription);
  }, [page]);

  useEffect(() => {
    const hash = location.hash;
    if (!hash) return;
    const timer = window.setTimeout(() => document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
    return () => window.clearTimeout(timer);
  }, [location.hash, page]);

  const sections = useMemo(() => page?.sections.filter((section) => section.isVisible).sort((a, b) => a.sortOrder - b.sortOrder) ?? [], [page]);
  const announcement = slug === 'home' ? announcements[0] : undefined;

  if (loading) return <main className="grid min-h-screen place-items-center bg-[#f7f5ef] px-5"><div className="text-center"><div className="mx-auto h-9 w-9 animate-spin rounded-full border-2 border-[#dce7dd] border-t-[#315c6e]"/><p className="mt-4 text-sm text-[#829196]">Preparing the studio website…</p></div></main>;
  if (!page && slug === 'home' && fallback) return <>{fallback}</>;
  if (!page && notFound) return <NotPublished slug={slug}/>;
  if (!page) return <main className="grid min-h-screen place-items-center bg-[#f7f5ef] px-5 text-center"><div className="max-w-lg"><h1 className="font-serif text-3xl text-[#254f62]">We couldn't load this page.</h1><p className="mt-3 text-sm text-[#71838a]">{loadError ?? 'Please try again in a moment.'}</p><button type="button" onClick={() => window.location.reload()} className="mt-6 rounded-full bg-[#315c6e] px-6 py-3 text-sm font-semibold text-white">Try again</button></div></main>;

  return <main className="min-h-screen bg-[#f7f5ef] text-[#254f62]">
    {announcement && <Announcement item={announcement}/>}
    <PageHeader/>
    {sections.length ? sections.map((section) => <SectionContent key={section.id} section={section} packages={packages} categories={categories}/>) : <div className="mx-auto max-w-4xl px-5 py-24 text-center"><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#9a7c4f]">{page.name}</p><h1 className="mt-4 font-serif text-4xl text-[#254f62]">{page.title}</h1><p className="mt-4 text-sm text-[#71838a]">This page is published and ready for content.</p></div>}
    <footer className="border-t border-[#e2e7e0] px-5 py-8 sm:px-8 lg:px-12"><div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-5 sm:flex-row sm:items-center"><BrandMark compact/><p className="text-xs text-[#89969a]">© {new Date().getFullYear()} Obest Photo Studio. All rights reserved.</p><Link to="/staff/sign-in" className="text-xs font-semibold text-[#526f7b] hover:text-[#a17a43]">Staff portal ↗</Link></div></footer>
    <WhatsAppButton message={location.pathname === '/contact' ? 'Hello Obest Photo Studio. I would like to contact the studio.' : 'Hello Obest Photo Studio. I would like to make an enquiry.'}/>
  </main>;
}
