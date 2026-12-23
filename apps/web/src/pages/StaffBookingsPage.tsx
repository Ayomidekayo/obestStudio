
import { useEffect, useState } from "react";
import {
  bookingManagementApi,
  type BookingAdminRecord,
  type BookingStatus,
} from "../lib/bookings.api";

const formatNaira = (kobo: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(kobo / 100);

const formatBookingStatus = (status: BookingStatus) => {
  // Display older REQUESTED records using the new terminology.
  if (status === "REQUESTED") return "RECEIVED";

  return status.replaceAll("_", " ");
};

const statusOptions: Record<BookingStatus, BookingStatus[]> = {
  RECEIVED: [
    "UNDER_REVIEW",
    "CONFIRMED",
    "SCHEDULED",
    "CANCELLED",
    "ON_HOLD",
  ],

  // Backward compatibility for existing records.
  REQUESTED: [
    "UNDER_REVIEW",
    "CONFIRMED",
    "SCHEDULED",
    "CANCELLED",
    "ON_HOLD",
  ],

  UNDER_REVIEW: [
    "CONFIRMED",
    "SCHEDULED",
    "CANCELLED",
    "ON_HOLD",
  ],

  CONFIRMED: [
    "SCHEDULED",
    "IN_PROGRESS",
    "CANCELLED",
    "ON_HOLD",
  ],

  SCHEDULED: [
    "IN_PROGRESS",
    "CANCELLED",
    "ON_HOLD",
  ],

  IN_PROGRESS: [
    "COMPLETED",
    "ON_HOLD",
  ],

  ON_HOLD: [
    "UNDER_REVIEW",
    "CONFIRMED",
    "SCHEDULED",
    "CANCELLED",
  ],

  COMPLETED: [],
  CANCELLED: [],
};

const filterableStatuses: BookingStatus[] = [
  "RECEIVED",
  "UNDER_REVIEW",
  "CONFIRMED",
  "SCHEDULED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
  "ON_HOLD",
];

export function StaffBookingsPage() {
  const [items, setItems] = useState<BookingAdminRecord[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadBookings() {
    setLoading(true);
    setError("");

    try {
      const response = await bookingManagementApi.list({
        search: search.trim() || undefined,
        status: statusFilter
          ? (statusFilter as BookingStatus)
          : undefined,
      });

      setItems(response.data.items);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not load bookings.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadBookings();
  }, [statusFilter]);

  async function updateStatus(
    item: BookingAdminRecord,
    nextStatus: BookingStatus,
  ) {
    setUpdatingId(item.id);
    setError("");
    setNotice("");

    try {
      await bookingManagementApi.updateStatus(item.id, nextStatus);

      // Update the visible booking without reloading the entire dashboard.
      setItems((current) => {
        const updated = current.map((booking) =>
          booking.id === item.id
            ? { ...booking, status: nextStatus }
            : booking,
        );

        // Remove the booking if it no longer matches the active filter.
        if (statusFilter && statusFilter !== nextStatus) {
          return updated.filter((booking) => booking.id !== item.id);
        }

        return updated;
      });

      setNotice(
        `Booking ${item.reference} updated to ${formatBookingStatus(
          nextStatus,
        ).toLowerCase()}.`,
      );
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not update booking status.",
      );
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f5ef] px-4 py-8 text-[#315767] sm:px-7 lg:px-10 lg:py-10">
      <div className="mx-auto max-w-7xl">

        {/* Page heading */}
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#a17c4e]">
              Customer bookings
            </p>

            <h1 className="mt-3 font-serif text-3xl text-[#254f62] sm:text-4xl">
              Bookings
            </h1>

            <p className="mt-3 max-w-2xl text-sm leading-7 text-[#71838a]">
              Manage submitted bookings, customer details, payment progress
              and scheduling. A preferred date becomes confirmed when your
              team approves the arrangement.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadBookings()}
            disabled={loading}
            className="w-fit rounded-full border border-[#d6dfdc] bg-white px-5 py-3 text-xs font-semibold disabled:opacity-50"
          >
            {loading ? "Refreshing..." : "Refresh bookings"}
          </button>
        </div>

        {/* Feedback */}
        {error && (
          <div
            role="alert"
            className="mt-6 rounded-xl border border-[#eed8d0] bg-[#fff6f2] px-4 py-3 text-xs text-[#a85f4e]"
          >
            {error}
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="mt-6 rounded-xl border border-[#d8e8dc] bg-[#f1f8f1] px-4 py-3 text-xs text-[#47745c]"
          >
            {notice}
          </div>
        )}

        {/* Search and filters */}
        <div className="mt-7 flex flex-col gap-3 rounded-2xl border border-[#e2e8e1] bg-white p-4 sm:flex-row">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void loadBookings();
            }}
            placeholder="Search reference, customer, phone or email"
            className="min-w-0 flex-1 rounded-xl border border-[#e2e8e1] px-4 py-3 text-sm outline-none focus:border-[#8cae9d]"
          />

          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="rounded-xl border border-[#e2e8e1] bg-white px-4 py-3 text-sm"
          >
            <option value="">All booking statuses</option>

            {filterableStatuses.map((status) => (
              <option key={status} value={status}>
                {formatBookingStatus(status)}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void loadBookings()}
            disabled={loading}
            className="rounded-xl bg-[#315c6e] px-5 py-3 text-xs font-semibold text-white disabled:opacity-50"
          >
            Search
          </button>
        </div>

        {/* Booking records */}
        {loading ? (
          <div className="py-20 text-center text-sm text-[#829196]">
            Loading bookings...
          </div>
        ) : items.length ? (
          <div className="mt-6 space-y-4">
            {items.map((item) => (
              <article
                key={item.id}
                className="rounded-[1.5rem] border border-[#e2e8e1] bg-white p-5 sm:p-6"
              >
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">

                  {/* Customer and booking information */}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-serif text-xl text-[#254f62]">
                        {item.client.firstName}{" "}
                        {item.client.lastName ?? ""}
                      </h2>

                      <span className="rounded-full bg-[#f5f2e9] px-3 py-1 text-[10px] font-bold text-[#8c754c]">
                        {formatBookingStatus(item.status)}
                      </span>
                    </div>

                    <p className="mt-1 text-[11px] font-semibold tracking-wide text-[#829196]">
                      {item.reference}
                    </p>

                    <p className="mt-3 text-sm text-[#536f77]">
                      {item.packageNameSnapshot} · {item.occasion}
                    </p>

                    <p className="mt-2 text-xs leading-6 text-[#829196]">
                      {item.client.phone}
                      {item.client.email
                        ? ` · ${item.client.email}`
                        : ""}
                    </p>

                    {item.preferredDate && (
                      <p className="mt-1 text-xs text-[#829196]">
                        Preferred date:{" "}
                        {new Date(item.preferredDate).toLocaleDateString(
                          "en-NG",
                          { dateStyle: "medium" },
                        )}
                      </p>
                    )}

                    {item.serviceLocation && (
                      <p className="mt-1 text-xs text-[#829196]">
                        Location: {item.serviceLocation}
                      </p>
                    )}
                  </div>

                  {/* Payment information */}
                  <div className="grid grid-cols-2 gap-4 rounded-xl bg-[#f8f9f5] p-4 text-sm sm:min-w-[300px]">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[#92a098]">
                        Booking total
                      </p>
                      <p className="mt-1 font-semibold text-[#315767]">
                        {formatNaira(item.totalKobo)}
                      </p>
                    </div>

                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[#92a098]">
                        Paid so far
                      </p>
                      <p className="mt-1 font-semibold text-[#47745c]">
                        {formatNaira(item.amountPaidKobo)}
                      </p>
                    </div>

                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[#92a098]">
                        Payment status
                      </p>
                      <p className="mt-1 text-xs font-semibold text-[#526e70]">
                        {item.paymentStatus.replaceAll("_", " ")}
                      </p>
                    </div>

                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-[#92a098]">
                        Payment preference
                      </p>
                      <p className="mt-1 text-xs font-semibold text-[#526e70]">
                        {item.paymentPlan.replaceAll("_", " ")}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Status management */}
                <div className="mt-5 flex flex-col justify-between gap-3 border-t border-[#edf0eb] pt-4 sm:flex-row sm:items-center">
                  <p className="text-[10px] text-[#99a39d]">
                    Received{" "}
                    {new Date(item.createdAt).toLocaleString("en-NG", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </p>

                  <label className="flex items-center gap-3 text-xs font-semibold text-[#607b7b]">
                    Update status

                    <select
                      disabled={
                        !statusOptions[item.status].length ||
                        updatingId === item.id
                      }
                      value={item.status}
                      onChange={(event) =>
                        void updateStatus(
                          item,
                          event.target.value as BookingStatus,
                        )
                      }
                      className="rounded-xl border border-[#dfe7df] bg-white px-3 py-2.5 text-xs"
                    >
                      <option value={item.status}>
                        {formatBookingStatus(item.status)}
                      </option>

                      {statusOptions[item.status].map((status) => (
                        <option key={status} value={status}>
                          {formatBookingStatus(status)}
                        </option>
                      ))}
                    </select>

                    {updatingId === item.id && (
                      <span className="text-[10px] text-[#829196]">
                        Saving...
                      </span>
                    )}
                  </label>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="mt-6 rounded-2xl border border-dashed border-[#d7e2d7] bg-white px-6 py-16 text-center">
            <h2 className="font-serif text-2xl text-[#315767]">
              No bookings found
            </h2>

            <p className="mt-2 text-sm text-[#849397]">
              New customer bookings will appear here.
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
