import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { photoDeliveryApi, type PublicPhotoDelivery } from '../lib/photo-delivery.api';

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'the stated expiry date';
  return date.toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' });
}

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message.trim() ? error.message : fallback;
}

export function ClientPhotoDeliveryPage() {
  const { token = '' } = useParams<{ token: string }>();
  const [gallery, setGallery] = useState<PublicPhotoDelivery | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    async function loadGallery() {
      setLoading(true);
      setError('');
      try {
        const response = await photoDeliveryApi.getPublic(token);
        if (mounted) setGallery(response.data);
      } catch (caught) {
        if (mounted) setError(errorMessage(caught, 'This delivery gallery is unavailable.'));
      } finally {
        if (mounted) setLoading(false);
      }
    }
    if (token) void loadGallery();
    else {
      setError('This delivery link is incomplete.');
      setLoading(false);
    }
    return () => { mounted = false; };
  }, [token]);

  async function downloadPhoto(photoId: string) {
    if (downloadingId) return;
    setDownloadingId(photoId);
    setError('');
    try {
      const response = await photoDeliveryApi.createDownloadUrl(token, photoId);
      window.location.assign(response.data.downloadUrl);
    } catch (caught) {
      setError(errorMessage(caught, 'The photograph could not be downloaded. Refresh the gallery and try again.'));
    } finally {
      setDownloadingId(null);
    }
  }

  if (loading) {
    return <main className="grid min-h-screen place-items-center bg-[#f5f5f0] px-5"><div className="text-center"><span className="mx-auto block h-9 w-9 animate-spin rounded-full border-2 border-[#dce5dc] border-t-[#527b68]"/><p className="mt-4 text-sm font-medium text-[#47616a]">Preparing your finished photographs…</p></div></main>;
  }

  if (!gallery) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f5f5f0] px-5 py-10">
        <section className="w-full max-w-md rounded-3xl border border-[#e5e9e1] bg-white p-8 text-center shadow-sm">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#f7efeb] text-[#a46f5d]">!</div>
          <p className="mt-5 text-[9px] font-bold uppercase tracking-[0.2em] text-[#a18457]">Obest Photo Studio</p>
          <h1 className="mt-2 font-serif text-2xl text-[#294f62]">Delivery gallery unavailable</h1>
          <p className="mt-3 text-sm leading-6 text-[#7c8c8c]">{error || 'This link may have expired or been revoked.'}</p>
          <p className="mt-5 text-[10px] text-[#a0aaa3]">Contact the studio if you believe this link should still be active.</p>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f5f5f0] pb-20 text-[#294f62]">
      <header className="border-b border-[#e8ebe4] bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
          <div><p className="font-serif text-xl tracking-tight text-[#294f62]">Obest <span className="font-sans text-[9px] font-semibold uppercase tracking-[0.22em] text-[#9a825f]">Photo Studio</span></p><p className="mt-1 text-[9px] uppercase tracking-[0.16em] text-[#9aa69f]">Your final photographs</p></div>
          <span className="rounded-full border border-[#e4eae3] bg-[#f8faf7] px-3 py-2 text-[9px] font-semibold text-[#6f8977]">Private delivery</span>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-5 pt-9 sm:px-8 sm:pt-12">
        <div className="max-w-3xl">
          <p className="text-[9px] font-bold uppercase tracking-[0.22em] text-[#a18457]">The finished collection</p>
          <h1 className="mt-3 font-serif text-3xl leading-tight text-[#294f62] sm:text-5xl">Your photographs are ready, {gallery.customerName || 'and waiting for you'}.</h1>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-[#7b8b88]">These are the final photographs approved by our studio team. Open each image or download the full-resolution file to keep.</p>
        </div>

        <div className="mt-7 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#e4eae3] bg-white p-4"><p className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#9aa69f]">Booking reference</p><p className="mt-1 text-sm font-semibold text-[#42616a]">{gallery.bookingReference}</p></div>
          <div className="rounded-2xl border border-[#e4eae3] bg-white p-4"><p className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#9aa69f]">Photographs</p><p className="mt-1 text-sm font-semibold text-[#42616a]">{gallery.photoCount} approved files</p></div>
          <div className="rounded-2xl border border-[#e4eae3] bg-white p-4"><p className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#9aa69f]">Access expires</p><p className="mt-1 text-sm font-semibold text-[#42616a]">{formatDate(gallery.expiresAt)}</p></div>
        </div>

        {error && <div role="alert" className="mt-5 rounded-xl border border-[#eed8d0] bg-[#fff6f2] px-4 py-3 text-xs text-[#a85f4e]">{error}</div>}

        {gallery.photos.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-[#dce5dc] bg-white px-5 py-14 text-center"><h2 className="font-serif text-xl text-[#315666]">No photographs in this delivery</h2><p className="mt-2 text-xs text-[#87958d]">Please contact the studio for assistance.</p></div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {gallery.photos.map((photo, index) => (
              <article key={photo.id} className="overflow-hidden rounded-2xl border border-[#e4eae3] bg-white shadow-[0_4px_18px_rgba(35,66,65,0.04)]">
                <div className="relative aspect-[4/5] overflow-hidden bg-[#edf0eb]">
                  <img src={photo.previewUrl} alt={`Final photograph ${index + 1}`} loading="lazy" draggable={false} className="h-full w-full object-cover" onError={(event) => { event.currentTarget.style.opacity = '0'; }} />
                  <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[8px] font-bold uppercase tracking-[0.12em] text-[#627a6b] backdrop-blur">Approved final</span>
                </div>
                <div className="p-4">
                  <p className="truncate text-xs font-semibold text-[#42616a]" title={photo.fileName}>{photo.fileName}</p>
                  <p className="mt-1 text-[10px] text-[#9aa69f]">{formatBytes(photo.sizeBytes)}</p>
                  <button type="button" onClick={() => void downloadPhoto(photo.id)} disabled={downloadingId !== null} className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-[#315f64] px-4 py-3 text-[11px] font-semibold text-white transition hover:bg-[#274e53] disabled:cursor-not-allowed disabled:opacity-55">
                    {downloadingId === photo.id ? 'Preparing download…' : <><svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v3h16v-3" strokeLinecap="round" strokeLinejoin="round"/></svg>Download full resolution</>}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}

        <p className="mt-8 text-center text-[10px] leading-5 text-[#9aa69f]">This is a private customer gallery. For help with a photograph or your link, please contact Obest Photo Studio and quote booking {gallery.bookingReference}.</p>
      </section>
    </main>
  );
}
