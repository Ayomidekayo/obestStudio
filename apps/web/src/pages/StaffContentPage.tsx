import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { siteContentApi, buttonDestinationPreview, type SitePage, type SitePageSection, type SitePageSectionType } from '../lib/site-content.api';
import { uploadStudioImage } from '../lib/media.api';

const pagePresets = [
  { slug: 'home', name: 'Homepage', title: 'Homepage' },
  { slug: 'about', name: 'About us', title: 'About Obest' },
  { slug: 'contact', name: 'Contact', title: 'Contact the studio' },
];
const sectionTypes: Array<{ value: SitePageSectionType; label: string; description: string }> = [
  { value: 'HERO', label: 'Hero', description: 'Main page introduction and primary call to action.' },
  { value: 'INTRO', label: 'Introduction', description: 'Short introductory section.' },
  { value: 'TEXT', label: 'Text content', description: 'A heading and supporting copy.' },
  { value: 'IMAGE_TEXT', label: 'Image and text', description: 'A photograph alongside editorial copy.' },
  { value: 'CTA', label: 'Call to action', description: 'A prominent enquiry or booking prompt.' },
  { value: 'SERVICE_GRID', label: 'Services grid', description: 'A placeholder for published studio services.' },
  { value: 'PACKAGE_GRID', label: 'Packages grid', description: 'A placeholder for published packages.' },
  { value: 'GALLERY', label: 'Gallery', description: 'A portfolio or photography gallery section.' },
  { value: 'TESTIMONIALS', label: 'Testimonials', description: 'A customer feedback section.' },
  { value: 'FAQ', label: 'Frequently asked questions', description: 'A list of common customer questions.' },
  { value: 'CONTACT', label: 'Contact information', description: 'Contact details and studio enquiry options.' },
];

type SectionDraft = {
  key: string;
  type: SitePageSectionType;
  eyebrow: string;
  heading: string;
  subheading: string;
  body: string;
  imageUrl: string;
  buttonLabel: string;
  sortOrder: number;
  isVisible: boolean;
};
const emptySection: SectionDraft = {
  key: '', type: 'TEXT', eyebrow: '', heading: '', subheading: '', body: '', imageUrl: '',
  buttonLabel: '', sortOrder: 0, isVisible: true,
};

function sectionDraft(section?: SitePageSection): SectionDraft {
  return section ? {
    key: section.key, type: section.type, eyebrow: section.eyebrow ?? '', heading: section.heading ?? '',
    subheading: section.subheading ?? '', body: section.body ?? '', imageUrl: section.imageUrl ?? '',
    buttonLabel: section.buttonLabel ?? '', sortOrder: section.sortOrder,
    isVisible: section.isVisible,
  } : emptySection;
}

function Field({ label, value, onChange, placeholder, multiline = false }: {
  label: string; value: string; onChange: (value: string) => void; placeholder?: string; multiline?: boolean;
}) {
  const className = 'mt-2 w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 text-sm text-[#315564] outline-none transition placeholder:text-[#a4b1ae] focus:border-[#8cae9d] focus:ring-4 focus:ring-[#e7f0e9]';
  return <label className="block text-xs font-semibold text-[#526e70]">{label}{multiline
    ? <textarea rows={4} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className={`${className} resize-y`} />
    : <input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className={className} />}</label>;
}

export function StaffContentPage() {
  const [pages, setPages] = useState<Array<{ slug: string; name: string; title: string; isPublished: boolean; _count: { sections: number } }>>([]);
  const [activeSlug, setActiveSlug] = useState('home');
  const [page, setPage] = useState<SitePage | null>(null);
  const [pageName, setPageName] = useState('Homepage');
  const [pageTitle, setPageTitle] = useState('Homepage');
  const [metaTitle, setMetaTitle] = useState('');
  const [metaDescription, setMetaDescription] = useState('');
  const [isPublished, setIsPublished] = useState(false);
  const [draft, setDraft] = useState<SectionDraft>(emptySection);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const currentPreset = useMemo(() => pagePresets.find((item) => item.slug === activeSlug), [activeSlug]);

  async function loadPages() {
    const response = await siteContentApi.pages();
    setPages(response.data);
  }

  async function loadPage(slug: string) {
    setLoading(true);
    setError('');
    try {
      let response: Awaited<ReturnType<typeof siteContentApi.page>> | null = null;
      try { response = await siteContentApi.page(slug); }
      catch {
        const preset = pagePresets.find((item) => item.slug === slug);
        if (!preset) throw new Error('Unable to load this page.');
        const created = await siteContentApi.savePage(slug, { name: preset.name, title: preset.title, isPublished: false });
        response = created;
      }
      setPage(response.data);
      setPageName(response.data.name);
      setPageTitle(response.data.title);
      setMetaTitle(response.data.metaTitle ?? '');
      setMetaDescription(response.data.metaDescription ?? '');
      setIsPublished(response.data.isPublished);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load website page.');
    } finally { setLoading(false); }
  }

  useEffect(() => {
    let mounted = true;
    siteContentApi.pages().then((response) => { if (mounted) setPages(response.data); })
      .catch((cause) => { if (mounted) setError(cause instanceof Error ? cause.message : 'Unable to load pages.'); })
      .finally(() => { if (mounted) void loadPage('home'); });
    return () => { mounted = false; };
  }, []);

  useEffect(() => { if (page && page.slug !== activeSlug) void loadPage(activeSlug); }, [activeSlug]);

  async function handleSavePage(event: FormEvent) {
    event.preventDefault();
    setSaving(true); setError(''); setNotice('');
    try {
      const response = await siteContentApi.savePage(activeSlug, { name: pageName, title: pageTitle, metaTitle, metaDescription, isPublished });
      setPage(response.data);
      await loadPages();
      setNotice(isPublished ? 'Page saved and published.' : 'Page saved as a draft.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save the page.'); }
    finally { setSaving(false); }
  }

  function startNewSection() { setEditingId(null); setDraft(emptySection); setEditorOpen(true); }
  function startEditSection(section: SitePageSection) { setEditingId(section.id); setDraft(sectionDraft(section)); setEditorOpen(true); }

  async function handleImageFile(file?: File) {
    if (!file) return;
    setError('');
    setNotice('');
    setUploadingImage(true);
    try {
      const uploaded = await uploadStudioImage(file, 'SITE_CONTENT');
      setDraft((current) => ({ ...current, imageUrl: uploaded.secure_url }));
      setNotice('Image uploaded successfully. Save the section to publish the change.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to upload this image.');
    } finally {
      setUploadingImage(false);
      if (imageInputRef.current) imageInputRef.current.value = '';
    }
  }

  async function handleSaveSection(event: FormEvent) {
    event.preventDefault();
    if (!page) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const payload = { ...draft, key: draft.key.trim().toLowerCase().replace(/\s+/g, '-'), imageUrl: draft.imageUrl.trim() || null }; 
      if (editingId) await siteContentApi.updateSection(editingId, payload);
      else await siteContentApi.createSection(page.slug, payload);
      await loadPage(page.slug);
      setEditorOpen(false);
      setNotice(editingId ? 'Section updated.' : 'Section added.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save section.'); }
    finally { setSaving(false); }
  }

  async function toggleSection(section: SitePageSection) {
    try {
      await siteContentApi.updateSection(section.id, { isVisible: !section.isVisible });
      await loadPage(activeSlug);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to update section.'); }
  }

  async function removeSection(section: SitePageSection) {
    if (!window.confirm(`Delete the “${section.heading || section.key}” section? This cannot be undone.`)) return;
    try {
      await siteContentApi.deleteSection(section.id);
      await loadPage(activeSlug);
      setNotice('Section deleted.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to delete section.'); }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-7 sm:px-7 lg:px-10 lg:py-10">
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div><p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#a18150]">Website management</p><h1 className="mt-3 font-serif text-3xl text-[#254f62] sm:text-4xl">Page content</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-[#71838a]">Manage the words, page sections and publishing status visitors see on your website.</p></div>
        <a href="/" target="_blank" rel="noreferrer" className="inline-flex items-center justify-center rounded-full border border-[#d8e1dc] bg-white px-5 py-3 text-xs font-semibold text-[#315969] hover:bg-[#f8faf7]">Preview public website ↗</a>
      </div>

      {error && <div role="alert" className="mt-6 rounded-2xl border border-[#f0d5cc] bg-[#fff6f2] px-4 py-3 text-sm text-[#a55d4d]">{error}</div>}
      {notice && <div role="status" className="mt-6 rounded-2xl border border-[#d6e7d9] bg-[#f1f8f1] px-4 py-3 text-sm text-[#47745c]">{notice}</div>}

      <div className="mt-8 grid gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
        <aside className="h-fit rounded-[1.5rem] border border-[#e4e9e2] bg-white p-3">
          <p className="px-3 py-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#9aa8a0]">Pages</p>
          {pagePresets.map((item) => {
            const record = pages.find((entry) => entry.slug === item.slug);
            const active = activeSlug === item.slug;
            return <button key={item.slug} type="button" onClick={() => { setActiveSlug(item.slug); setEditorOpen(false); setNotice(''); }} className={`mb-1 flex w-full items-center justify-between gap-2 rounded-xl px-3 py-3 text-left transition ${active ? 'bg-[#edf4ee] text-[#315d52]' : 'text-[#607b7b] hover:bg-[#f7f9f6]'}`}>
              <span><span className="block text-xs font-semibold">{item.name}</span><span className="mt-1 block text-[10px] text-[#91a19e]">{record?._count.sections ?? 0} sections</span></span>
              <span className={`h-2 w-2 rounded-full ${record?.isPublished ? 'bg-[#4d9674]' : 'bg-[#d4b47a]'}`} title={record?.isPublished ? 'Published' : 'Draft'} />
            </button>;
          })}
          <p className="mt-3 px-3 text-[10px] leading-5 text-[#9aa8a0]">Green means published. Gold means draft.</p>
        </aside>

        <section className="min-w-0 rounded-[1.5rem] border border-[#e4e9e2] bg-white p-5 sm:p-7">
          {loading ? <div className="py-16 text-center text-sm text-[#8a9997]">Loading page content…</div> : page ? <>
            <div className="flex flex-col justify-between gap-4 border-b border-[#edf0eb] pb-6 sm:flex-row sm:items-center">
              <div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#9aa79d]">/{page.slug}</p><h2 className="mt-2 font-serif text-2xl text-[#315666]">{currentPreset?.name ?? page.name}</h2></div>
              <span className={`w-fit rounded-full px-3 py-1.5 text-[10px] font-bold ${page.isPublished ? 'bg-[#edf7ef] text-[#4d805e]' : 'bg-[#f8f1e4] text-[#987846]'}`}>{page.isPublished ? 'PUBLISHED' : 'DRAFT'}</span>
            </div>

            <form onSubmit={handleSavePage} className="mt-6 grid gap-5 md:grid-cols-2">
              <Field label="Page name" value={pageName} onChange={setPageName} />
              <Field label="Page heading" value={pageTitle} onChange={setPageTitle} />
              <Field label="SEO title" value={metaTitle} onChange={setMetaTitle} placeholder="Title shown in search results" />
              <Field label="SEO description" value={metaDescription} onChange={setMetaDescription} placeholder="A short search result description" multiline />
              <div className="flex flex-col justify-between gap-3 rounded-xl bg-[#f7f9f5] p-4 sm:flex-row sm:items-center md:col-span-2">
                <div><p className="text-xs font-semibold text-[#405f64]">Publish this page</p><p className="mt-1 text-[11px] text-[#879895]">Unpublished pages are only visible to authorised staff.</p></div>
                <button type="button" role="switch" aria-checked={isPublished} onClick={() => setIsPublished((value) => !value)} className={`relative h-7 w-12 rounded-full transition ${isPublished ? 'bg-[#4e8b70]' : 'bg-[#cbd5cf]'}`}><span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${isPublished ? 'left-6' : 'left-1'}`} /></button>
              </div>
              <div className="md:col-span-2"><button disabled={saving} className="rounded-full bg-[#315c6e] px-6 py-3 text-xs font-semibold text-white transition hover:bg-[#396a7b] disabled:opacity-60">{saving ? 'Saving…' : 'Save page settings'}</button></div>
            </form>

            <div className="mt-10 flex flex-col justify-between gap-3 border-b border-[#edf0eb] pb-4 sm:flex-row sm:items-center"><div><h3 className="font-serif text-xl text-[#315666]">Page sections</h3><p className="mt-1 text-xs text-[#879895]">Add, edit, show, hide and organise the content blocks on this page.</p></div><button type="button" onClick={startNewSection} className="rounded-full border border-[#cbdcd2] px-4 py-2.5 text-xs font-semibold text-[#356b5a] hover:bg-[#f1f7f2]">+ Add section</button></div>

            <div className="mt-5 space-y-3">
              {page.sections.length === 0 && <div className="rounded-2xl border border-dashed border-[#dce5dc] px-5 py-10 text-center"><p className="font-serif text-lg text-[#48646b]">Your page is ready for its first section.</p><p className="mt-2 text-xs text-[#899995]">Start with a hero, introduction or image-and-text section.</p></div>}
              {page.sections.map((section) => <article key={section.id} className="flex flex-col gap-4 rounded-2xl border border-[#e8ede7] p-4 sm:flex-row sm:items-center sm:justify-between"><div className="flex min-w-0 items-start gap-3"><div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#edf4ee] text-[10px] font-bold text-[#557d6c]">{String(section.sortOrder).padStart(2, '0')}</div><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h4 className="truncate text-sm font-semibold text-[#365c66]">{section.heading || section.key}</h4><span className="rounded-full bg-[#f5f7f3] px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-[#87958d]">{section.type.replaceAll('_', ' ')}</span></div><p className="mt-1 line-clamp-2 text-xs leading-5 text-[#889895]">{section.body || section.subheading || 'No supporting copy added.'}</p></div></div><div className="flex shrink-0 flex-wrap items-center gap-2"><button type="button" onClick={() => void toggleSection(section)} className="rounded-full border border-[#e0e7df] px-3 py-2 text-[10px] font-semibold text-[#658078]">{section.isVisible ? 'Hide' : 'Show'}</button><button type="button" onClick={() => startEditSection(section)} className="rounded-full border border-[#cbdcd2] px-3 py-2 text-[10px] font-semibold text-[#356b5a]">Edit</button><button type="button" onClick={() => void removeSection(section)} className="rounded-full border border-[#f0ddd5] px-3 py-2 text-[10px] font-semibold text-[#a66b58]">Delete</button></div></article>)}
            </div>

            {editorOpen && <form onSubmit={handleSaveSection} className="mt-7 rounded-[1.5rem] border border-[#dfe9df] bg-[#f8faf6] p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#a18150]">Section editor</p><h3 className="mt-1 font-serif text-xl text-[#315666]">{editingId ? 'Edit section' : 'Add a section'}</h3></div><button type="button" onClick={() => setEditorOpen(false)} className="rounded-full px-3 py-2 text-xs text-[#718681] hover:bg-white">Close</button></div>
              <div className="mt-5 grid gap-4 md:grid-cols-2">
                <Field label="Section key" value={draft.key} onChange={(value) => setDraft((current) => ({ ...current, key: value }))} placeholder="e.g. our-approach" />
                <label className="block text-xs font-semibold text-[#526e70]">Section type<select value={draft.type} onChange={(event) => setDraft((current) => ({ ...current, type: event.target.value as SitePageSectionType }))} className="mt-2 w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 text-sm text-[#315564]">{sectionTypes.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}</select><span className="mt-1 block text-[10px] font-normal text-[#91a09b]">{sectionTypes.find((type) => type.value === draft.type)?.description}</span></label>
                <Field label="Eyebrow" value={draft.eyebrow} onChange={(value) => setDraft((current) => ({ ...current, eyebrow: value }))} placeholder="A little about us" />
                <Field label="Heading" value={draft.heading} onChange={(value) => setDraft((current) => ({ ...current, heading: value }))} placeholder="Section heading" />
                <Field label="Subheading" value={draft.subheading} onChange={(value) => setDraft((current) => ({ ...current, subheading: value }))} placeholder="Supporting heading" />
                <div className="md:col-span-2">
                  <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-[#cfded2] bg-white p-4 sm:flex-row sm:items-center">
                    {draft.imageUrl ? (
                      <img src={draft.imageUrl} alt="Selected section visual" className="h-28 w-full rounded-xl bg-[#f1f5ef] object-cover sm:h-24 sm:w-36" />
                    ) : (
                      <div className="grid h-28 w-full place-items-center rounded-xl bg-[#f4f7f2] text-[#7e9990] sm:h-24 sm:w-36">
                        <div className="text-center"><span className="text-2xl">▧</span><span className="mt-1 block text-[10px]">Image preview</span></div>
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[#405f64]">Section photograph</p>
                      <p className="mt-1 text-[11px] leading-5 text-[#879895]">Choose an image from your device. It will upload securely to the studio's Cloudinary website-content folder.</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <input
                          ref={imageInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(event) => void handleImageFile(event.target.files?.[0])}
                        />
                        <button type="button" disabled={uploadingImage} onClick={() => imageInputRef.current?.click()} className="rounded-full bg-[#315c6e] px-4 py-2.5 text-[11px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60">
                          {uploadingImage ? 'Uploading image…' : draft.imageUrl ? 'Choose another image' : 'Choose image'}
                        </button>
                        {draft.imageUrl && <button type="button" disabled={uploadingImage} onClick={() => setDraft((current) => ({ ...current, imageUrl: '' }))} className="rounded-full border border-[#ead8d0] px-4 py-2.5 text-[11px] font-semibold text-[#a66b58] disabled:opacity-60">Remove image</button>}
                      </div>
                      <p className="mt-2 text-[10px] text-[#a0aaa3]">JPG, PNG or WEBP · Maximum 20 MB</p>
                    </div>
                  </div>
                </div>
                <div>
                  <Field label="Button label" value={draft.buttonLabel} onChange={(value) => setDraft((current) => ({ ...current, buttonLabel: value }))} placeholder="e.g. Make an enquiry" />
                  <div className="mt-2 rounded-xl bg-[#f4f7f2] px-3 py-2.5">
                    <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#8a9a91]">Automatically generated destination</p>
                    <p className="mt-1 text-xs font-semibold text-[#456c5d]">{draft.buttonLabel.trim() ? buttonDestinationPreview(draft.buttonLabel) : 'Enter a button label to generate its destination.'}</p>
                    <p className="mt-1 text-[10px] leading-4 text-[#91a09b]">No URL entry needed. The system selects the appropriate studio destination from the button wording.</p>
                  </div>
                </div>
                <Field label="Supporting content" value={draft.body} onChange={(value) => setDraft((current) => ({ ...current, body: value }))} multiline />
                <label className="block text-xs font-semibold text-[#526e70]">Display order<input type="number" min={0} max={10000} value={draft.sortOrder} onChange={(event) => setDraft((current) => ({ ...current, sortOrder: Number(event.target.value) }))} className="mt-2 w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 text-sm text-[#315564]" /></label>
                <label className="flex items-center gap-3 rounded-xl bg-white px-4 py-3 text-xs font-semibold text-[#526e70]"><input type="checkbox" checked={draft.isVisible} onChange={(event) => setDraft((current) => ({ ...current, isVisible: event.target.checked }))} className="h-4 w-4 accent-[#4e8b70]" /> Visible on the public page</label>
              </div>
              <div className="mt-5 flex flex-wrap gap-2"><button disabled={saving || uploadingImage} className="rounded-full bg-[#315c6e] px-5 py-3 text-xs font-semibold text-white disabled:opacity-60">{saving ? 'Saving…' : uploadingImage ? 'Uploading image…' : 'Save section'}</button><button type="button" onClick={() => setEditorOpen(false)} className="rounded-full border border-[#d8e2da] bg-white px-5 py-3 text-xs font-semibold text-[#658078]">Cancel</button></div>
            </form>}
          </> : <div className="py-16 text-center text-sm text-[#879895]">Select a page to manage its content.</div>}
        </section>
      </div>
    </div>
  );
}
