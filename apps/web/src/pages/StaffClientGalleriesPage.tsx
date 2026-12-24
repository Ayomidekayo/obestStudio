
import { useEffect, useMemo, useState } from 'react';
import {
  bookingManagementApi,
  type BookingAdminRecord,
} from '../lib/bookings.api';
import {
  clientGalleryApi,
  type ClientGalleryLinkRecord,
  type CreatedClientGalleryLink,
} from '../lib/client-gallery.api';

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function clientName(booking: BookingAdminRecord) {
  return [booking.client.firstName, booking.client.lastName]
    .filter(Boolean)
    .join(' ');
}

export function StaffClientGalleriesPage() {
  const [bookings, setBookings] = useState<BookingAdminRecord[]>([]);
  const [bookingId, setBookingId] = useState('');
  const [links, setLinks] = useState<ClientGalleryLinkRecord[]>([]);
  const [createdLink, setCreatedLink] =
    useState<CreatedClientGalleryLink | null>(null);

  const [loading, setLoading] = useState(true);
  const [linksLoading, setLinksLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const selectedBooking = useMemo(
    () => bookings.find((booking) => booking.id === bookingId) ?? null,
    [bookings, bookingId],
  );

  useEffect(() => {
    let active = true;

    bookingManagementApi
      .list({ page: 1, limit: 100 })
      .then((result) => {
        if (!active) return;

        const items = result.data.items;
        setBookings(items);

        if (items[0]) {
          setBookingId(items[0].id);
        }
      })
      .catch((cause) => {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : 'Bookings could not be loaded.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!bookingId) {
      setLinks([]);
      setCreatedLink(null);
      return;
    }

    let active = true;

    setLinksLoading(true);
    setError('');
    setCreatedLink(null);

    clientGalleryApi
      .list(bookingId)
      .then((result) => {
        if (active) setLinks(result.data);
      })
      .catch((cause) => {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : 'Gallery links could not be loaded.',
          );
        }
      })
      .finally(() => {
        if (active) setLinksLoading(false);
      });

    return () => {
      active = false;
    };
  }, [bookingId]);

  async function createLink() {
    if (!bookingId || creating) return;

    setCreating(true);
    setError('');
    setNotice('');

    try {
      const result = await clientGalleryApi.create(bookingId, 7);

      setCreatedLink(result.data);

      const refreshed = await clientGalleryApi.list(bookingId);
      setLinks(refreshed.data);

      setNotice(
        'A secure client gallery link has been created. Copy it and send it to the client.',
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'The client gallery could not be created.',
      );
    } finally {
      setCreating(false);
    }
  }

  async function copyLink(link: CreatedClientGalleryLink) {
    // The backend already returns the complete URL.
    const url = link.url;

    try {
      await navigator.clipboard.writeText(url);
      setNotice('Gallery link copied.');
    } catch {
      setNotice(`Copy this link: ${url}`);
    }
  }

  async function revokeLink(link: ClientGalleryLinkRecord) {
    if (
      !window.confirm(
        'Revoke this client gallery link? Anyone using it will lose access immediately.',
      )
    ) {
      return;
    }

    setError('');

    try {
      await clientGalleryApi.revoke(link.id);

      const refreshed = await clientGalleryApi.list(bookingId);
      setLinks(refreshed.data);

      setNotice('Gallery link revoked.');
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'The gallery link could not be revoked.',
      );
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-5 py-12 text-sm text-[#7d9290]">
        Loading bookings…
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-7 sm:px-6 lg:px-8">
      <header className="mb-7">
        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#b08c5d]">
          Client delivery
        </p>

        <h1 className="mt-2 font-serif text-3xl text-[#355666]">
          Client proof galleries
        </h1>

        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#839392]">
          Create a private, expiring link so a client can review watermarked
          proofs and choose the photographs included in their package.
        </p>
      </header>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-2xl border border-[#f0d7ce] bg-[#fff7f3] px-4 py-3 text-sm text-[#9b5b4a]"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="mb-4 break-words rounded-2xl border border-[#dce9df] bg-[#f5faf5] px-4 py-3 text-sm text-[#426b5c]"
        >
          {notice}
        </div>
      )}

      <section className="rounded-3xl border border-[#e5e9df] bg-white p-5 shadow-sm sm:p-6">
        <label
          htmlFor="gallery-booking"
          className="text-xs font-semibold text-[#57716f]"
        >
          Choose a booking
        </label>

        <div className="mt-2 flex flex-col gap-3 sm:flex-row">
          <select
            id="gallery-booking"
            value={bookingId}
            onChange={(event) => setBookingId(event.target.value)}
            className="min-h-12 min-w-0 flex-1 rounded-xl border border-[#dfe7df] bg-[#fcfdf9] px-3 text-sm text-[#355666] outline-none focus:border-[#7fa28f]"
          >
            {bookings.map((booking) => (
              <option key={booking.id} value={booking.id}>
                {booking.reference} · {clientName(booking)} ·{' '}
                {booking.packageNameSnapshot}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={!bookingId || creating}
            onClick={() => void createLink()}
            className="min-h-12 rounded-xl bg-[#285d50] px-5 text-sm font-semibold text-white transition hover:bg-[#214c42] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {creating ? 'Creating link…' : 'Create 7-day gallery link'}
          </button>
        </div>

        {selectedBooking && (
          <p className="mt-3 text-xs text-[#91a09f]">
            Client: {clientName(selectedBooking)} · Booking:{' '}
            {selectedBooking.reference}. The selection allowance is taken from
            the package.
          </p>
        )}

        {!bookings.length && (
          <p className="mt-3 text-sm text-[#8b9a98]">
            No bookings are available yet.
          </p>
        )}
      </section>

      {createdLink && (
        <section className="mt-5 rounded-3xl border border-[#dce9df] bg-[#f8fbf7] p-5 sm:p-6">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#678c75]">
            New gallery link
          </p>

          <h2 className="mt-2 font-serif text-xl text-[#355666]">
            Ready to send to {createdLink.customerName}
          </h2>

          <p className="mt-1 text-sm text-[#81918f]">
            Expires {formatDate(createdLink.expiresAt)} · Up to{' '}
            {createdLink.selectionLimit} selections
          </p>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <input
              readOnly
              value={createdLink.url}
              aria-label="Client gallery URL"
              className="min-h-11 min-w-0 flex-1 rounded-xl border border-[#dfe7df] bg-white px-3 text-xs text-[#607875]"
            />

            <button
              type="button"
              onClick={() => void copyLink(createdLink)}
              className="min-h-11 rounded-xl border border-[#cbd9d0] bg-white px-5 text-sm font-semibold text-[#426b5c] hover:bg-[#f5faf5]"
            >
              Copy link
            </button>
          </div>

          <p className="mt-3 text-xs leading-5 text-[#91a09f]">
            This is a private bearer link. Send it only to the intended client.
            The full token is shown once and cannot be retrieved later.
          </p>
        </section>
      )}

      <section className="mt-7">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="font-serif text-xl text-[#355666]">
            Previously created links
          </h2>

          {linksLoading && (
            <span className="text-xs text-[#94a29f]">Refreshing…</span>
          )}
        </div>

        {!links.length && !linksLoading ? (
          <div className="rounded-2xl border border-dashed border-[#dce5dc] bg-white/70 p-6 text-sm text-[#8a9996]">
            No gallery links have been created for this booking.
          </div>
        ) : (
          <div className="space-y-3">
            {links.map((link) => {
              const expired =
                new Date(link.expiresAt).getTime() <= Date.now();

              const revoked = Boolean(link.revokedAt);

              return (
                <article
                  key={link.id}
                  className="flex flex-col gap-3 rounded-2xl border border-[#e5e9df] bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#486765]">
                      {link.selectionLimit} allowed selections
                    </p>

                    <p className="mt-1 text-xs text-[#8c9b99]">
                      Created {formatDate(link.createdAt)} · Expires{' '}
                      {formatDate(link.expiresAt)}
                    </p>

                    <p className="mt-1 text-xs text-[#9aa8a4]">
                      {revoked
                        ? 'Revoked'
                        : expired
                          ? 'Expired'
                          : 'Active'}
                      {link.lastAccessedAt
                        ? ` · Last opened ${formatDate(link.lastAccessedAt)}`
                        : ''}
                    </p>
                  </div>

                  {!revoked && !expired && (
                    <button
                      type="button"
                      onClick={() => void revokeLink(link)}
                      className="self-start rounded-xl border border-[#eedbd5] px-4 py-2 text-xs font-semibold text-[#a05f50] hover:bg-[#fff7f3]"
                    >
                      Revoke link
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
