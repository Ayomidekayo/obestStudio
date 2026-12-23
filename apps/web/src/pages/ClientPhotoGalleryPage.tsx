import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  clientGalleryApi,
  type PublicClientGallery,
  type PublicClientGalleryPhoto,
} from '../lib/client-gallery.api';

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'the stated expiry date';
  return date.toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' });
}

function PhotoCard({
  photo,
  selected,
  disabled,
  onToggle,
}: {
  photo: PublicClientGalleryPhoto;
  selected: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      aria-pressed={selected}
      className={`group relative overflow-hidden rounded-2xl border bg-white text-left shadow-sm transition ${selected ? 'border-[#527b68] ring-2 ring-[#527b68]/15' : 'border-[#e7eae4] hover:border-[#b8c9bc]'} ${disabled ? 'cursor-default' : 'cursor-pointer'}`}
    >
      <div className="relative aspect-[4/5] overflow-hidden bg-[#edf0eb]">
        {photo.previewUrl ? (
          <img
            src={photo.previewUrl}
            alt="Watermarked photograph proof"
            loading="lazy"
            draggable={false}
            onContextMenu={(event) => event.preventDefault()}
            className="h-full w-full select-none object-cover transition duration-500 group-hover:scale-[1.025]"
          />
        ) : (
          <div className="grid h-full place-items-center text-xs text-[#8c9a91]">Preview unavailable</div>
        )}
        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[8px] font-bold uppercase tracking-[0.12em] text-[#627a6b] backdrop-blur">
          Proof image
        </span>
        <span className={`absolute right-3 top-3 grid h-7 w-7 place-items-center rounded-full border ${selected ? 'border-[#527b68] bg-[#527b68] text-white' : 'border-white/90 bg-white/90 text-transparent'}`}>
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m5 12 4 4L19 6" strokeLinecap="round" strokeLinejoin="round"/></svg>
        </span>
        {photo.locked && <span className="absolute bottom-3 left-3 rounded-full bg-[#263f49]/90 px-2.5 py-1 text-[8px] font-semibold text-white">Reserved for editing</span>}
      </div>
      <div className="flex items-center justify-between gap-2 px-3 py-3">
        <span className="min-w-0 truncate text-[10px] font-semibold text-[#536c68]">{photo.originalFileName}</span>
        <span className={`shrink-0 text-[9px] font-bold ${selected ? 'text-[#527b68]' : 'text-[#9aa59d]'}`}>{selected ? 'Selected' : 'Select'}</span>
      </div>
    </button>
  );
}

export function ClientPhotoGalleryPage() {
  const { token = '' } = useParams<{ token: string }>();
  const [gallery, setGallery] = useState<PublicClientGallery | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadGallery = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await clientGalleryApi.getPublic(token);
      setGallery(response.data);
      setSelectedIds(new Set(response.data.photos.filter((photo) => photo.selected).map((photo) => photo.id)));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'This gallery is unavailable.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { void loadGallery(); }, [loadGallery]);

  const lockedCount = useMemo(
    () => gallery?.photos.filter((photo) => photo.locked).length ?? 0,
    [gallery],
  );
  const selectedCount = selectedIds.size;
  const selectionLimit = gallery?.selectionLimit ?? 0;

  function togglePhoto(photo: PublicClientGalleryPhoto) {
    if (photo.locked || !gallery) return;
    setNotice('');
    if (!selectedIds.has(photo.id) && selectedIds.size >= selectionLimit) {
      setNotice(`Your package includes ${selectionLimit} photograph selections.`);
      return;
    }
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(photo.id)) next.delete(photo.id);
      else next.add(photo.id);
      return next;
    });
  }

  async function saveSelection() {
    if (!gallery || saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const lockedIds = new Set(gallery.photos.filter((photo) => photo.locked).map((photo) => photo.id));
      const editableIds = [...selectedIds].filter((id) => !lockedIds.has(id));
      const response = await clientGalleryApi.saveSelections(token, editableIds);
      const finalIds = new Set(response.data.selectedIds);
      setSelectedIds(finalIds);
      setGallery((current) => current ? {
        ...current,
        selectedCount: response.data.selectedCount,
        photos: current.photos.map((photo) => ({
          ...photo,
          selected: finalIds.has(photo.id),
        })),
      } : current);
      setNotice('Your selections have been saved. You may return to this link before it expires to make changes.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Your selections could not be saved. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f5f5f0] px-5">
        <div className="text-center"><span className="mx-auto block h-9 w-9 animate-spin rounded-full border-2 border-[#dce5dc] border-t-[#527b68]"/><p className="mt-4 text-sm font-medium text-[#47616a]">Preparing your private gallery…</p></div>
      </main>
    );
  }

  if (error && !gallery) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f5f5f0] px-5 py-10">
        <section className="w-full max-w-md rounded-3xl border border-[#e5e9e1] bg-white p-8 text-center shadow-sm">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#f7efeb] text-[#a46f5d]">!</div>
          <p className="mt-5 text-[9px] font-bold uppercase tracking-[0.2em] text-[#a18457]">Obest Photo Studio</p>
          <h1 className="mt-2 font-serif text-2xl text-[#294f62]">Gallery unavailable</h1>
          <p className="mt-3 text-sm leading-6 text-[#7c8c8c]">{error}</p>
          <p className="mt-5 text-[10px] text-[#a0aaa3]">Contact the studio if you believe this link should still be active.</p>
        </section>
      </main>
    );
  }

  if (!gallery) return null;

  return (
    <main className="min-h-screen bg-[#f5f5f0] pb-32 text-[#294f62]">
      <header className="border-b border-[#e8ebe4] bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
          <div>
            <p className="font-serif text-xl tracking-tight text-[#294f62]">Obest <span className="font-sans text-[9px] font-semibold uppercase tracking-[0.22em] text-[#9a825f]">Photo Studio</span></p>
            <p className="mt-1 text-[9px] uppercase tracking-[0.16em] text-[#9aa69f]">Private proofing gallery</p>
          </div>
          <span className="rounded-full border border-[#e4eae3] bg-[#f8faf7] px-3 py-2 text-[9px] font-semibold text-[#6f8977]">Private customer link</span>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-5 pt-9 sm:px-8 sm:pt-12">
        <div className="max-w-3xl">
          <p className="text-[9px] font-bold uppercase tracking-[0.22em] text-[#a18457]">Your photographs are ready</p>
          <h1 className="mt-3 font-serif text-3xl leading-tight text-[#294f62] sm:text-5xl">Choose the photographs you'd like us to edit.</h1>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-[#7b8b88]">Hello {gallery.customerName || 'there'}, please review your watermarked proofs and select your favourites. The original high-resolution files remain safely with the studio.</p>
        </div>

        <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#e5eae2] bg-white p-4"><p className="text-[8px] font-bold uppercase tracking-[0.15em] text-[#9aa79e]">Booking reference</p><p className="mt-2 text-sm font-semibold text-[#4b666c]">{gallery.bookingReference}</p></div>
          <div className="rounded-2xl border border-[#e5eae2] bg-white p-4"><p className="text-[8px] font-bold uppercase tracking-[0.15em] text-[#9aa79e]">Package</p><p className="mt-2 text-sm font-semibold text-[#4b666c]">{gallery.packageName}</p></div>
          <div className="rounded-2xl border border-[#e5eae2] bg-white p-4"><p className="text-[8px] font-bold uppercase tracking-[0.15em] text-[#9aa79e]">Selection allowance</p><p className="mt-2 text-sm font-semibold text-[#4b666c]">{gallery.selectionLimit} photographs</p></div>
        </div>

        <div className="mt-8 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div><h2 className="font-serif text-2xl text-[#294f62]">Your proof photographs</h2><p className="mt-1 text-xs text-[#899791]">Select up to {selectionLimit}. Items already assigned for editing are locked.</p></div>
          <div className="rounded-full bg-white px-4 py-2.5 text-[10px] font-semibold text-[#5e796d] shadow-sm">{selectedCount} of {selectionLimit} selected</div>
        </div>

        {error && <div role="alert" className="mt-4 rounded-xl border border-[#efdcd5] bg-[#fff8f5] px-4 py-3 text-xs text-[#9d6959]">{error}</div>}
        {notice && <div role="status" className="mt-4 rounded-xl border border-[#dce9df] bg-[#f0f6f0] px-4 py-3 text-xs leading-5 text-[#557764]">{notice}</div>}

        {gallery.photos.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-[#d8e2d8] bg-white px-5 py-16 text-center text-sm text-[#85938c]">There are no proof photographs available in this gallery yet.</div>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {gallery.photos.map((photo) => (
              <PhotoCard
                key={photo.id}
                photo={photo}
                selected={selectedIds.has(photo.id)}
                disabled={photo.locked}
                onToggle={() => togglePhoto(photo)}
              />
            ))}
          </div>
        )}

        <p className="mt-7 text-[10px] leading-6 text-[#98a39b]">Proof images are reduced-resolution and watermarked for selection only. Downloading originals is not available from this gallery. Please submit your choices before {formatDate(gallery.expiresAt)}.</p>
      </section>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#e5eae2] bg-white/95 px-4 py-3 shadow-[0_-10px_36px_rgba(39,65,57,0.08)] backdrop-blur-xl sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div><p className="text-xs font-semibold text-[#4c666d]">{selectedCount} photograph{selectedCount === 1 ? '' : 's'} selected</p><p className="mt-1 text-[9px] text-[#98a49d]">{lockedCount ? `${lockedCount} already assigned and locked · ` : ''}You can update your choices until the link expires or the studio assigns them.</p></div>
          <button type="button" onClick={() => void saveSelection()} disabled={saving || gallery.photos.length === 0} className="rounded-full bg-[#315c6e] px-7 py-3.5 text-[10px] font-semibold text-white shadow-sm transition hover:bg-[#254e5e] disabled:cursor-not-allowed disabled:opacity-50">{saving ? 'Saving your choices…' : 'Submit selected photographs'}</button>
        </div>
      </div>
    </main>
  );
}
