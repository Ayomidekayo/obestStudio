import { useEffect, useMemo, useState } from 'react';
import {
  photoDeliveryApi,
  type CreatedPhotoDeliveryLink,
  type EligiblePhotoDeliveryBooking,
  type PhotoDeliveryLinkRecord,
} from '../lib/photo-delivery.api';

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unknown date';
  return date.toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' });
}

function isActive(link: PhotoDeliveryLinkRecord) {
  return !link.revokedAt && new Date(link.expiresAt).getTime() > Date.now();
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message.trim() ? error.message : fallback;
}

export function StaffPhotoDeliveriesPage() {
  const [bookings, setBookings] = useState<EligiblePhotoDeliveryBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [creatingId, setCreatingId] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<{ booking: EligiblePhotoDeliveryBooking; link: PhotoDeliveryLinkRecord } | null>(null);
  const [createdLink, setCreatedLink] = useState<CreatedPhotoDeliveryLink | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [copied, setCopied] = useState(false);

  const totalApproved = useMemo(
    () => bookings.reduce((sum, booking) => sum + booking.approvedPhotoCount, 0),
    [bookings],
  );

  async function loadBookings() {
    setLoading(true);
    setError('');
    try {
      const response = await photoDeliveryApi.eligibleBookings();
      setBookings(response.data);
    } catch (caught) {
      setError(errorMessage(caught, 'Approved photographs could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadBookings();
  }, []);

  async function createLink(booking: EligiblePhotoDeliveryBooking) {
    setCreatingId(booking.id);
    setError('');
    setNotice('');
    setCreatedLink(null);
    setCopied(false);
    try {
      const response = await photoDeliveryApi.create(booking.id, 14);
      setCreatedLink(response.data);
      setNotice(`A secure delivery gallery has been created for ${booking.reference}.`);
      await loadBookings();
    } catch (caught) {
      setError(errorMessage(caught, 'The customer delivery link could not be created.'));
    } finally {
      setCreatingId(null);
    }
  }

  async function confirmRevoke() {
    if (!revokeTarget || revokingId) return;
    setRevokingId(revokeTarget.link.id);
    setError('');
    setNotice('');
    try {
      await photoDeliveryApi.revoke(revokeTarget.link.id);
      setNotice(`The delivery link for ${revokeTarget.booking.reference} has been revoked.`);
      setRevokeTarget(null);
      await loadBookings();
    } catch (caught) {
      setError(errorMessage(caught, 'The delivery link could not be revoked.'));
    } finally {
      setRevokingId(null);
    }
  }

  async function copyCreatedLink() {
    if (!createdLink) return;
    try {
      await navigator.clipboard.writeText(createdLink.url);
      setCopied(true);
    } catch {
      setError('Copy was blocked by the browser. Select and copy the delivery URL shown below.');
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-[9px] font-bold uppercase tracking-[0.22em] text-[#a18457]">Customer handover</p>
          <h1 className="mt-2 font-serif text-3xl text-[#294f62] sm:text-4xl">Final photo delivery</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#7b8b88]">Create a private gallery containing only photographs approved by the Secretary. Customers can view and download the finished files.</p>
        </div>
        <button type="button" onClick={() => void loadBookings()} disabled={loading} className="rounded-full border border-[#d8e1da] bg-white px-5 py-3 text-xs font-semibold text-[#47656b] transition hover:bg-[#f8faf7] disabled:opacity-50">
          {loading ? 'Refreshing…' : 'Refresh delivery queue'}
        </button>
      </div>

      <div className="mt-7 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#e3e9e1] bg-white p-5"><p className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#91a09a]">Bookings ready</p><p className="mt-2 font-serif text-3xl text-[#315666]">{bookings.length}</p></div>
        <div className="rounded-2xl border border-[#e3e9e1] bg-white p-5"><p className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#91a09a]">Approved photographs</p><p className="mt-2 font-serif text-3xl text-[#315666]">{totalApproved}</p></div>
        <div className="rounded-2xl border border-[#e3e9e1] bg-white p-5"><p className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#91a09a]">Default link validity</p><p className="mt-2 font-serif text-3xl text-[#315666]">14 days</p></div>
      </div>

      {error && <div role="alert" className="mt-5 rounded-xl border border-[#eed8d0] bg-[#fff6f2] px-4 py-3 text-xs text-[#a85f4e]">{error}</div>}
      {notice && <div role="status" className="mt-5 rounded-xl border border-[#d8e8dc] bg-[#f1f8f1] px-4 py-3 text-xs text-[#47745c]">{notice}</div>}

      {createdLink && (
        <section className="mt-5 rounded-2xl border border-[#d8e7da] bg-[#fbfdf9] p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
            <div><p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#60846b]">New customer link</p><h2 className="mt-1 font-serif text-xl text-[#315666]">{createdLink.bookingReference} is ready to share</h2><p className="mt-1 text-xs text-[#82928a]">{createdLink.photoCount} approved photographs · Expires {formatDate(createdLink.expiresAt)}</p></div>
            <button type="button" onClick={() => setCreatedLink(null)} className="text-xs font-semibold text-[#7c8d86] hover:text-[#315666]">Dismiss</button>
          </div>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <input aria-label="Customer delivery URL" readOnly value={createdLink.url} className="min-w-0 flex-1 rounded-xl border border-[#dfe7df] bg-white px-3 py-3 text-xs text-[#536b70] outline-none" />
            <button type="button" onClick={() => void copyCreatedLink()} className="rounded-xl bg-[#315f64] px-5 py-3 text-xs font-semibold text-white transition hover:bg-[#274e53]">{copied ? 'Copied' : 'Copy delivery link'}</button>
          </div>
          <p className="mt-2 text-[10px] leading-5 text-[#87958c]">This private link is a bearer credential. Send it only to the intended customer. Creating another link for this booking revokes the previous active link.</p>
        </section>
      )}

      <section className="mt-8">
        <div className="mb-4 flex items-center justify-between gap-3"><div><h2 className="font-serif text-xl text-[#315666]">Approved bookings</h2><p className="mt-1 text-xs text-[#899892]">Only completed editing work appears here.</p></div><span className="rounded-full bg-[#eef4ee] px-3 py-1.5 text-[9px] font-bold text-[#64806c]">{bookings.length} ready</span></div>
        {loading ? (
          <div className="rounded-2xl border border-[#e4eae3] bg-white px-5 py-12 text-center text-sm text-[#87958d]">Loading approved photographs…</div>
        ) : bookings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#dce5dc] bg-white px-5 py-14 text-center"><p className="font-serif text-xl text-[#315666]">Nothing is waiting for delivery</p><p className="mt-2 text-xs text-[#87958d]">When every photograph in an editing assignment is approved, its booking will appear here.</p></div>
        ) : (
          <div className="space-y-3">
            {bookings.map((booking) => (
              <article key={booking.id} className="rounded-2xl border border-[#e3e9e1] bg-white p-5 shadow-[0_4px_18px_rgba(35,66,65,0.035)] sm:p-6">
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                  <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="font-semibold text-[#315666]">{booking.reference}</span><span className="rounded-full bg-[#eef4ee] px-2.5 py-1 text-[9px] font-semibold text-[#64806c]">{booking.approvedPhotoCount} approved photos</span></div><p className="mt-1 text-xs text-[#708580]">{booking.customer.firstName} {booking.customer.lastName ?? ''} · {booking.packageName}</p>{booking.customer.email && <p className="mt-1 text-[10px] text-[#9aa6a0]">{booking.customer.email}</p>}</div>
                  <button type="button" onClick={() => void createLink(booking)} disabled={creatingId !== null} className="shrink-0 rounded-full bg-[#315f64] px-5 py-3 text-[11px] font-semibold text-white transition hover:bg-[#274e53] disabled:cursor-not-allowed disabled:opacity-50">{creatingId === booking.id ? 'Creating secure link…' : 'Create customer delivery link'}</button>
                </div>
                {booking.links.length > 0 && (
                  <div className="mt-4 border-t border-[#edf0eb] pt-4">
                    <p className="mb-2 text-[9px] font-bold uppercase tracking-[0.16em] text-[#98a49d]">Recent delivery links</p>
                    <div className="space-y-2">
                      {booking.links.map((link) => (
                        <div key={link.id} className="flex flex-col justify-between gap-2 rounded-xl bg-[#fafbf8] px-3 py-3 sm:flex-row sm:items-center">
                          <div><p className="text-[11px] font-medium text-[#607773]">{link.photoCount} photos · Created {formatDate(link.createdAt)}</p><p className="mt-1 text-[10px] text-[#9aa69f]">Expires {formatDate(link.expiresAt)}{link.lastAccessedAt ? ` · Last opened ${formatDate(link.lastAccessedAt)}` : ''}</p></div>
                          <div className="flex items-center gap-2">{isActive(link) ? <span className="rounded-full bg-[#eaf3eb] px-2.5 py-1 text-[9px] font-semibold text-[#5e8067]">Active</span> : <span className="rounded-full bg-[#f2efeb] px-2.5 py-1 text-[9px] font-semibold text-[#91877d]">{link.revokedAt ? 'Revoked' : 'Expired'}</span>}{isActive(link) && <button type="button" onClick={() => setRevokeTarget({ booking, link })} className="rounded-full border border-[#eadbd4] px-3 py-1.5 text-[9px] font-semibold text-[#a36b59] hover:bg-[#fff6f2]">Revoke</button>}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {revokeTarget && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-[#102d39]/55 p-4 backdrop-blur-[3px]" onMouseDown={(event) => { if (event.target === event.currentTarget && !revokingId) setRevokeTarget(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="revoke-delivery-title" className="w-full max-w-md overflow-hidden rounded-2xl border border-white/60 bg-white shadow-[0_24px_90px_rgba(12,35,45,0.28)]">
            <div className="px-6 pb-5 pt-6"><div className="grid h-10 w-10 place-items-center rounded-xl bg-[#fff2ed] text-[#a76c58]"><svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3" strokeLinecap="round" strokeLinejoin="round"/></svg></div><h2 id="revoke-delivery-title" className="mt-4 font-serif text-2xl text-[#315666]">Revoke this delivery link?</h2><p className="mt-2 text-sm leading-6 text-[#798b87]">The customer will no longer be able to open this delivery gallery or request new download links. Previously issued short-lived download URLs may remain valid until they expire.</p><p className="mt-3 text-xs font-semibold text-[#607773]">{revokeTarget.booking.reference}</p></div>
            <div className="flex justify-end gap-2 border-t border-[#edf0eb] bg-[#fafbf8] px-6 py-4"><button type="button" disabled={Boolean(revokingId)} onClick={() => setRevokeTarget(null)} className="rounded-full border border-[#dce5dd] bg-white px-4 py-2.5 text-xs font-semibold text-[#6e827c]">Keep link</button><button type="button" disabled={Boolean(revokingId)} onClick={() => void confirmRevoke()} className="rounded-full bg-[#a46150] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-60">{revokingId ? 'Revoking…' : 'Revoke link'}</button></div>
          </section>
        </div>
      )}
    </main>
  );
}
