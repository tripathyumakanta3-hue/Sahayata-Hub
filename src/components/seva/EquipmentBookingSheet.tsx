import { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Minus,
  Phone,
  Plus,
  ShieldCheck,
  Sun,
  Tractor,
  X,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  getEquipmentBookedDates,
  getNextDaysCalendar,
  type MachineryBooking,
  type MachineryListing,
} from '../../utils/rojgarStorage';
import { ReadAloudButton } from '../ReadAloudButton';

interface EquipmentBookingSheetProps {
  lang: Language;
  listing: MachineryListing | null;
  bookings: MachineryBooking[];
  ownerRating: { averageRating: number; reviewCount: number };
  distanceKm?: number;
  isOwnerView: boolean;
  onClose: () => void;
  onToggleBlockedDate: (listingId: string, dateIso: string) => void;
  onConfirmDirectBooking: (payload: {
    listing: MachineryListing;
    bookingDate: string;
    rateMode: 'hourly' | 'daily';
    units: number;
    notes: string;
  }) => MachineryBooking;
}

export function EquipmentBookingSheet({
  lang,
  listing,
  bookings,
  ownerRating,
  distanceKm,
  isOwnerView,
  onClose,
  onToggleBlockedDate,
  onConfirmDirectBooking,
}: EquipmentBookingSheetProps) {
  const isOr = lang === 'or';
  const calendarDays = useMemo(() => getNextDaysCalendar(14), []);

  const bookedDates = useMemo(
    () => (listing ? getEquipmentBookedDates(listing, bookings) : new Set<string>()),
    [listing, bookings]
  );

  const firstOpenDay = useMemo(
    () => calendarDays.find((d) => !bookedDates.has(d.iso))?.iso ?? calendarDays[0].iso,
    [calendarDays, bookedDates]
  );

  const [selectedDate, setSelectedDate] = useState<string>(firstOpenDay);
  const [rateMode, setRateMode] = useState<'hourly' | 'daily'>('hourly');
  const [units, setUnits] = useState<number>(3);
  const [notes, setNotes] = useState<string>('');
  const [confirmedReceipt, setConfirmedReceipt] = useState<MachineryBooking | null>(null);

  if (!listing) return null;

  const activeDate = bookedDates.has(selectedDate) ? firstOpenDay : selectedDate;
  const unitRate = rateMode === 'hourly' ? listing.hourlyRate : listing.dailyRate;
  const totalCost = units * unitRate;

  const handleModeSwitch = (nextMode: 'hourly' | 'daily') => {
    setRateMode(nextMode);
    setUnits(nextMode === 'hourly' ? 3 : 1);
  };

  const handleBookNow = () => {
    if (bookedDates.has(activeDate)) return;
    const created = onConfirmDirectBooking({
      listing,
      bookingDate: activeDate,
      rateMode,
      units,
      notes,
    });
    setConfirmedReceipt(created);
  };

  const handleResetAndClose = () => {
    setConfirmedReceipt(null);
    setNotes('');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isOr ? 'ଯନ୍ତ୍ରପାତି ବୁକିଂ କ୍ୟାଲେଣ୍ଡର୍' : 'Equipment availability and booking'}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4 app-backdrop-enter"
      onClick={handleResetAndClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl border border-slate-200 p-5 sm:p-6 space-y-5 app-sheet-enter pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 rounded-full bg-slate-300 mx-auto sm:hidden" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-12 h-12 rounded-2xl bg-emerald-900 text-white flex items-center justify-center shadow-md shrink-0">
              <Tractor className="w-6 h-6" strokeWidth={2.3} />
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold text-slate-950 truncate">
                {listing.title}
              </h2>
              <p className="text-xs font-bold text-slate-600 truncate font-mono-tabular">
                {listing.ownerName} · {listing.village}
                {typeof distanceKm === 'number' ? ` · ${distanceKm} km` : ''}
                {` · ${isOr ? 'ସେବା' : 'Radius'} ${listing.operatingRadiusKm} km`}
                {ownerRating.reviewCount > 0 ? ` · ★ ${ownerRating.averageRating}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetAndClose}
            aria-label={isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Close'}
            className="app-tactile w-11 h-11 rounded-2xl bg-slate-100 text-slate-700 hover:bg-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* DIRECT BOOKING CONFIRMATION RECEIPT */}
        {confirmedReceipt ? (
          <div className="space-y-5 py-2">
            <div className="rounded-3xl bg-emerald-900 text-white p-6 text-center space-y-2 shadow-lg">
              <span className="w-14 h-14 rounded-2xl bg-emerald-700 text-white flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" strokeWidth={2.4} />
              </span>
              <p className="text-xs font-bold text-emerald-200 font-mono-tabular">
                {isOr ? 'ବୁକିଂ କୋଡ୍' : 'Booking ID'}: {confirmedReceipt.bookingCode}
              </p>
              <h3 className="text-2xl font-extrabold">
                {isOr ? 'ବୁକିଂ ନିଶ୍ଚିତ ହେଲା!' : 'Booking Confirmed!'}
              </h3>
              <p className="text-sm text-emerald-100">
                {confirmedReceipt.bookingDate} ·{' '}
                {confirmedReceipt.units}{' '}
                {confirmedReceipt.rateMode === 'hourly'
                  ? isOr
                    ? 'ଘଣ୍ଟା'
                    : 'hr(s)'
                  : isOr
                  ? 'ଦିନ'
                  : 'day(s)'}{' '}
                · ₹{confirmedReceipt.totalCost.toLocaleString('en-IN')}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <a
                href={`tel:${confirmedReceipt.ownerPhone.replace(/[^0-9+]/g, '')}`}
                className="app-tactile inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-900 text-white px-4 py-3.5 font-extrabold min-h-[52px]"
              >
                <Phone className="w-4 h-4 shrink-0" />
                <span>{isOr ? 'ମାଲିକଙ୍କୁ କଲ୍' : 'Call Owner'}</span>
              </a>
              <div className="flex items-center justify-center">
                <ReadAloudButton
                  lang={lang}
                  text={
                    isOr
                      ? `${confirmedReceipt.listingTitle} ବୁକିଂ ନିଶ୍ଚିତ ହେଲା। ତାରିଖ ${confirmedReceipt.bookingDate}, ମୋଟ ଭଡ଼ା ${confirmedReceipt.totalCost} ଟଙ୍କା।`
                      : `Booking ${confirmedReceipt.bookingCode} confirmed for ${confirmedReceipt.listingTitle} on ${confirmedReceipt.bookingDate}. Total ${confirmedReceipt.totalCost} rupees.`
                  }
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleResetAndClose}
              className="app-tactile w-full rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-900 px-5 py-3.5 text-sm font-extrabold cursor-pointer min-h-[48px]"
            >
              {isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ (Done)' : 'Done'}
            </button>
          </div>
        ) : (
          <>
            {/* 14-DAY INTERACTIVE AVAILABILITY CALENDAR */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-extrabold text-slate-950 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-emerald-800" />
                  <span>
                    {isOwnerView
                      ? isOr
                        ? 'ତାରିଖ ବନ୍ଦ / ଖୋଲା କରନ୍ତୁ (୧୪ ଦିନ)'
                        : 'Tap Dates to Block / Open (14 Days)'
                      : isOr
                      ? 'ଉପଲବ୍ଧ ତାରିଖ ବାଛନ୍ତୁ (୧୪ ଦିନ)'
                      : 'Pick Available Date (Next 14 Days)'}
                  </span>
                </p>
                <span className="text-xs font-bold text-slate-500">
                  {isOr ? 'ସବୁଜ = ଖାଲି' : 'Green = Open'}
                </span>
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {calendarDays.map((day) => {
                  const isBooked = bookedDates.has(day.iso);
                  const isSelected = !isOwnerView && activeDate === day.iso && !isBooked;
                  const isOwnerBlocked = (listing.blockedDates ?? []).includes(day.iso);
                  const isConfirmedBookingDay = isBooked && !isOwnerBlocked;

                  return (
                    <button
                      key={day.iso}
                      type="button"
                      disabled={!isOwnerView && isBooked}
                      onClick={() => {
                        if (isOwnerView) {
                          if (!isConfirmedBookingDay) {
                            onToggleBlockedDate(listing.id, day.iso);
                          }
                        } else {
                          setSelectedDate(day.iso);
                        }
                      }}
                      className={`app-tactile flex flex-col items-center justify-center py-2 px-1 rounded-2xl border text-center min-h-[60px] transition-colors ${
                        isSelected
                          ? 'bg-emerald-900 text-white border-emerald-950 shadow-md cursor-pointer'
                          : isBooked
                          ? 'bg-rose-50 text-rose-400 border-rose-200 cursor-not-allowed'
                          : 'bg-emerald-50/70 text-emerald-950 border-emerald-200 hover:border-emerald-600 cursor-pointer'
                      }`}
                    >
                      <span className="text-[10px] font-bold opacity-80">{day.dayShort}</span>
                      <span className="text-sm font-extrabold font-mono-tabular leading-tight">
                        {day.dayNum}
                      </span>
                      <span className="text-[9px] font-bold leading-none mt-0.5">
                        {isBooked
                          ? isConfirmedBookingDay
                            ? isOr
                              ? 'ବୁକ୍'
                              : 'Book'
                            : isOr
                            ? 'ବନ୍ଦ'
                            : 'Off'
                          : isOr
                          ? 'ଖାଲି'
                          : 'Open'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {isOwnerView ? (
              <div className="space-y-3 pt-1">
                <p className="text-xs font-medium text-slate-600">
                  {isOr
                    ? 'ଆପଣ ଯେକୌଣସି ଖାଲି ତାରିଖରେ ଟ୍ୟାପ୍ କରି ତାହାକୁ ବ୍ୟସ୍ତ (Off) କିମ୍ବା ଉପଲବ୍ଧ (Open) କରିପାରିବେ।'
                    : 'Tap any open date above to mark it Off or Open on your live availability calendar.'}
                </p>
                <button
                  type="button"
                  onClick={handleResetAndClose}
                  className="app-tactile w-full rounded-2xl bg-slate-900 text-white px-5 py-3.5 text-sm font-extrabold cursor-pointer min-h-[50px]"
                >
                  {isOr ? 'କ୍ୟାଲେଣ୍ଡର୍ ସେଭ୍ କରନ୍ତୁ' : 'Save Calendar'}
                </button>
              </div>
            ) : (
              <>
                {/* HOURLY vs FULL-DAY RATE SELECTOR */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleModeSwitch('hourly')}
                    className={`app-tactile p-3.5 rounded-2xl border text-left cursor-pointer min-h-[68px] ${
                      rateMode === 'hourly'
                        ? 'bg-slate-950 text-white border-slate-950 shadow-md'
                        : 'bg-slate-50 text-slate-900 border-slate-200 hover:border-emerald-600'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold opacity-80">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{isOr ? 'ଘଣ୍ଟା ହିସାବରେ' : 'Hourly Rate'}</span>
                    </div>
                    <p className="text-xl font-extrabold font-mono-tabular mt-0.5">
                      ₹{listing.hourlyRate.toLocaleString('en-IN')}
                      <span className="text-xs font-semibold opacity-75">/hr</span>
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleModeSwitch('daily')}
                    className={`app-tactile p-3.5 rounded-2xl border text-left cursor-pointer min-h-[68px] ${
                      rateMode === 'daily'
                        ? 'bg-slate-950 text-white border-slate-950 shadow-md'
                        : 'bg-slate-50 text-slate-900 border-slate-200 hover:border-emerald-600'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold opacity-80">
                      <Sun className="w-3.5 h-3.5" />
                      <span>{isOr ? 'ପୂରା ଦିନ ଭଡ଼ା' : 'Full Day Rate'}</span>
                    </div>
                    <p className="text-xl font-extrabold font-mono-tabular mt-0.5">
                      ₹{listing.dailyRate.toLocaleString('en-IN')}
                      <span className="text-xs font-semibold opacity-75">/day</span>
                    </p>
                  </button>
                </div>

                {/* BIG TACTILE QUANTITY STEPPER */}
                <div className="flex items-center justify-between gap-4 rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
                  <div>
                    <p className="text-xs font-bold text-slate-500">
                      {rateMode === 'hourly'
                        ? isOr
                          ? 'କେତେ ଘଣ୍ଟା?'
                          : 'How many hours?'
                        : isOr
                        ? 'କେତେ ଦିନ?'
                        : 'How many days?'}
                    </p>
                    <p className="text-lg font-extrabold text-slate-950 font-mono-tabular">
                      {units}{' '}
                      {rateMode === 'hourly'
                        ? isOr
                          ? 'ଘଣ୍ଟା'
                          : units === 1
                          ? 'Hour'
                          : 'Hours'
                        : isOr
                        ? 'ଦିନ'
                        : units === 1
                        ? 'Day'
                        : 'Days'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setUnits((u) => Math.max(1, u - 1))}
                      aria-label="Decrease duration"
                      className="app-tactile w-12 h-12 rounded-2xl bg-white border border-slate-300 text-slate-900 flex items-center justify-center shadow-2xs cursor-pointer"
                    >
                      <Minus className="w-5 h-5" strokeWidth={2.6} />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setUnits((u) => Math.min(rateMode === 'hourly' ? 12 : 5, u + 1))
                      }
                      aria-label="Increase duration"
                      className="app-tactile w-12 h-12 rounded-2xl bg-emerald-800 text-white flex items-center justify-center shadow-sm cursor-pointer"
                    >
                      <Plus className="w-5 h-5" strokeWidth={2.6} />
                    </button>
                  </div>
                </div>

                {/* Short Field Note */}
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={
                    isOr ? 'ଜମି ସ୍ଥାନ / ସମୟ (ଯଥା: ସକାଳ ୭ଟା)...' : 'Field note (e.g. 7 AM · 2 acres)...'
                  }
                  className="w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-900 min-h-[48px]"
                />

                {/* DIRECT BOOKING CONFIRMATION BAR */}
                <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-100">
                  <div>
                    <p className="text-xs font-bold text-slate-500">
                      {activeDate} · {isOr ? 'ମୋଟ ଭଡ଼ା' : 'Total Cost'}
                    </p>
                    <p className="text-2xl font-extrabold text-emerald-900 font-mono-tabular">
                      ₹{totalCost.toLocaleString('en-IN')}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={bookedDates.has(activeDate)}
                    onClick={handleBookNow}
                    className="app-tactile flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white px-5 py-4 text-sm sm:text-base font-extrabold shadow-lg shadow-emerald-950/20 cursor-pointer min-h-[54px]"
                  >
                    <ShieldCheck className="w-5 h-5 shrink-0" />
                    <span>{isOr ? 'ତୁରନ୍ତ ବୁକ୍ ନିଶ୍ଚିତ' : 'Confirm Booking'}</span>
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
