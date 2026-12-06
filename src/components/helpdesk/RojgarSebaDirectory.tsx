import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ClipboardList,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  Star,
  Users,
  X,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  ROJGAR_SEBA_DISTRICTS,
  ROJGAR_TRADE_CATEGORIES,
  SEED_ROJGAR_WORKERS,
  type RojgarTradeCategory,
  type RojgarWorkerListing,
  type SimulatedWorkerBooking,
} from '../../data/rojgarSebaData';
import { ReadAloudButton } from '../ReadAloudButton';

interface RojgarSebaDirectoryProps {
  lang: Language;
}

const STORAGE_KEY_WORKERS = 'sahayata_rojgar_seba_custom_workers_v1';
const STORAGE_KEY_BOOKINGS = 'sahayata_rojgar_seba_bookings_v1';

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getTomorrowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

export function RojgarSebaDirectory({ lang }: RojgarSebaDirectoryProps) {
  const isOr = lang === 'or';
  const [view, setView] = useState<'directory' | 'bookings'>('directory');
  const [tradeFilter, setTradeFilter] = useState<'all' | RojgarTradeCategory>('all');
  const [districtFilter, setDistrictFilter] = useState<string>('All Odisha');
  const [searchQuery, setSearchQuery] = useState('');
  const [availableOnly, setAvailableOnly] = useState(false);

  const [customWorkers, setCustomWorkers] = useState<RojgarWorkerListing[]>(() =>
    loadJson<RojgarWorkerListing[]>(STORAGE_KEY_WORKERS, [])
  );
  const [bookings, setBookings] = useState<SimulatedWorkerBooking[]>(() =>
    loadJson<SimulatedWorkerBooking[]>(STORAGE_KEY_BOOKINGS, [])
  );

  // Modals
  const [bookingWorker, setBookingWorker] = useState<RojgarWorkerListing | null>(null);
  const [contactWorker, setContactWorker] = useState<RojgarWorkerListing | null>(null);
  const [registerOpen, setRegisterOpen] = useState(false);

  // Booking Form State
  const [workDate, setWorkDate] = useState(getTomorrowIso());
  const [workDays, setWorkDays] = useState(1);
  const [customerName, setCustomerName] = useState('');
  const [locationNote, setLocationNote] = useState('');
  const [workNotes, setWorkNotes] = useState('');

  // Worker Self-Register State
  const [regName, setRegName] = useState('');
  const [regTrade, setRegTrade] = useState<RojgarTradeCategory>('electrician');
  const [regDistrict, setRegDistrict] = useState('Subarnapur');
  const [regArea, setRegArea] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regRate, setRegRate] = useState('650');
  const [regSkills, setRegSkills] = useState('');

  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_WORKERS, JSON.stringify(customWorkers));
    } catch {
      // Ignore storage errors
    }
  }, [customWorkers]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_BOOKINGS, JSON.stringify(bookings));
    } catch {
      // Ignore storage errors
    }
  }, [bookings]);

  useEffect(() => {
    if (!toastMsg) return;
    const timer = window.setTimeout(() => setToastMsg(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toastMsg]);

  const allWorkers = useMemo(
    () => [...customWorkers, ...SEED_ROJGAR_WORKERS],
    [customWorkers]
  );

  const filteredWorkers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allWorkers.filter((w) => {
      if (tradeFilter !== 'all' && w.trade !== tradeFilter) return false;
      if (districtFilter !== 'All Odisha' && w.district !== districtFilter) return false;
      if (availableOnly && !w.availableToday) return false;
      if (!q) return true;
      const hay = [
        w.name,
        w.nameOr,
        w.tradeTitleEn,
        w.tradeTitleOr,
        w.district,
        w.areaEn,
        w.areaOr,
        ...w.skillsEn,
        ...w.skillsOr,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [allWorkers, tradeFilter, districtFilter, availableOnly, searchQuery]);

  const openBookingModal = (worker: RojgarWorkerListing) => {
    setBookingWorker(worker);
    setWorkDate(getTomorrowIso());
    setWorkDays(1);
    setLocationNote(`${worker.district}`);
    setWorkNotes('');
  };

  const handleConfirmBooking = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingWorker) return;

    const code = `RS-${Math.floor(10000 + Math.random() * 90000)}`;
    const created: SimulatedWorkerBooking = {
      id: `rsb_${Date.now()}`,
      bookingCode: code,
      workerId: bookingWorker.id,
      workerName: isOr ? bookingWorker.nameOr : bookingWorker.name,
      tradeTitle: isOr ? bookingWorker.tradeTitleOr : bookingWorker.tradeTitleEn,
      district: bookingWorker.district,
      phone: bookingWorker.phone,
      workDate,
      days: workDays,
      estimatedTotalInr: bookingWorker.dailyRateInr * workDays,
      customerName: customerName.trim() || (isOr ? 'ନାଗରିକ ଗ୍ରାହକ' : 'Local Citizen'),
      locationNote: locationNote.trim() || bookingWorker.areaEn,
      workNotes: workNotes.trim() || (isOr ? 'ସାଧାରଣ କାମ' : 'Standard local service work'),
      status: 'CONFIRMED',
      createdAt: new Date().toISOString(),
    };

    setBookings((prev) => [created, ...prev]);
    setBookingWorker(null);
    setToastMsg(
      isOr
        ? `ବୁକିଂ ନିଶ୍ଚିତ ହେଲା (${code}) · ${created.workerName} ଙ୍କୁ ସୂଚନା ପଠାଗଲା।`
        : `Simulated booking confirmed (${code}) with ${created.workerName}.`
    );
    setView('bookings');
  };

  const handleSimulatedCallback = (channel: 'Call' | 'WhatsApp') => {
    if (!contactWorker) return;
    const wName = isOr ? contactWorker.nameOr : contactWorker.name;
    setContactWorker(null);
    setToastMsg(
      isOr
        ? `${wName} (${contactWorker.phone}) ଙ୍କ ପାଇଁ ${channel} ଅନୁରୋଧ ପଠାଗଲା (ଡେମୋ)।`
        : `Simulated ${channel} request logged for ${wName} (${contactWorker.phone}).`
    );
  };

  const handleRegisterWorker = (e: React.FormEvent) => {
    e.preventDefault();
    if (!regName.trim() || !regPhone.trim()) return;
    const tradeLabel =
      ROJGAR_TRADE_CATEGORIES.find((t) => t.id === regTrade) ?? ROJGAR_TRADE_CATEGORIES[1];
    const skills = regSkills
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const rateNum = Math.max(300, Number(regRate) || 600);

    const newWorker: RojgarWorkerListing = {
      id: `rs-custom-${Date.now()}`,
      name: regName.trim(),
      nameOr: regName.trim(),
      trade: regTrade,
      tradeTitleEn: tradeLabel.labelEn,
      tradeTitleOr: tradeLabel.labelOr,
      district: regDistrict,
      areaEn: regArea.trim() || `${regDistrict} Local Area`,
      areaOr: regArea.trim() || regDistrict,
      phone: regPhone.trim(),
      dailyRateInr: rateNum,
      experienceYears: 3,
      teamSize: 1,
      rating: 4.8,
      completedJobs: 1,
      availableToday: true,
      verified: true,
      skillsEn: skills.length > 0 ? skills : [tradeLabel.labelEn],
      skillsOr: skills.length > 0 ? skills : [tradeLabel.labelOr],
      bioEn: `Registered local ${tradeLabel.labelEn.toLowerCase()} available for bookings in ${regDistrict}.`,
      bioOr: `${regDistrict} ଅଞ୍ଚଳରେ କାମ ପାଇଁ ପଞ୍ଜୀକୃତ ସ୍ଥାନୀୟ କାରିଗର।`,
    };

    setCustomWorkers((prev) => [newWorker, ...prev]);
    setRegisterOpen(false);
    setRegName('');
    setRegArea('');
    setRegPhone('');
    setRegSkills('');
    setToastMsg(
      isOr
        ? `${newWorker.name} ରୋଜଗାର ସେବା ତାଲିକାରେ ଯୋଡ଼ାଗଲେ!`
        : `${newWorker.name} added to the local Rojgar Seba directory.`
    );
  };

  return (
    <div className="space-y-5">
      {/* Header Summary Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <p className="text-xs font-semibold text-emerald-800">
              {isOr
                ? 'ସ୍ଥାନୀୟ କାରିଗର ଓ ଦୈନିକ ଶ୍ରମିକ ନିର୍ଦ୍ଦେଶିକା'
                : 'Local Skilled Trades & Daily-Wage Labor Directory'}
            </p>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950">
              {isOr ? 'ରୋଜଗାର ସେବା (Rojgar Seba)' : 'Rojgar Seba — Local Trades & Workers'}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isOr
                ? 'ଆପଣଙ୍କ ଜିଲ୍ଲାରେ ଯାଞ୍ଚିତ ପ୍ଲମ୍ବର, ଇଲେକ୍ଟ୍ରିସିଆନ୍, ବଢ଼େଇ, କୃଷି ଓ ନିର୍ମାଣ ଶ୍ରମିକ ଖୋଜନ୍ତୁ ଏବଂ ତୁରନ୍ତ ବୁକିଂ ବା ଯୋଗାଯୋଗ କରନ୍ତୁ।'
                : 'Find verified plumbers, electricians, carpenters, agricultural crews, and construction masons near you with transparent daily rates and instant booking.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <ReadAloudButton
              lang={lang}
              text={
                isOr
                  ? `ରୋଜଗାର ସେବା। ${allWorkers.length} ଜଣ ଯାଞ୍ଚିତ ପ୍ଲମ୍ବର, ଇଲେକ୍ଟ୍ରିସିଆନ୍, ବଢ଼େଇ, କୃଷି ଓ ନିର୍ମାଣ ଶ୍ରମିକ ଉପଲବ୍ଧ।`
                  : `Rojgar Seba directory. ${allWorkers.length} verified plumbers, electricians, carpenters, agricultural and construction workers available.`
              }
            />
            <button
              type="button"
              onClick={() => setRegisterOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer min-h-[42px]"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'କାରିଗର ଭାବେ ଯୋଡ଼ନ୍ତୁ' : 'Register as Worker'}</span>
            </button>
          </div>
        </div>

        {/* View Switcher + Search & District Filter */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div
            role="tablist"
            aria-label={isOr ? 'ରୋଜଗାର ସେବା ବିଭାଗ' : 'Rojgar Seba views'}
            className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200 w-fit"
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === 'directory'}
              onClick={() => setView('directory')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer min-h-[40px] ${
                view === 'directory'
                  ? 'bg-slate-950 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>
                {isOr ? 'କାରିଗର ତାଲିକା' : 'Worker Directory'} ({filteredWorkers.length})
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'bookings'}
              onClick={() => setView('bookings')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer min-h-[40px] ${
                view === 'bookings'
                  ? 'bg-slate-950 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              <ClipboardList className="w-4 h-4 shrink-0" />
              <span>
                {isOr ? 'ମୋର ବୁକିଂ' : 'My Bookings'} ({bookings.length})
              </span>
            </button>
          </div>

          {view === 'directory' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[190px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    isOr ? 'କାମ ବା ନାମ ଖୋଜନ୍ତୁ...' : 'Search trade, skill, or name...'
                  }
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-emerald-700"
                />
              </div>

              <select
                aria-label={isOr ? 'ଜିଲ୍ଲା ବାଛନ୍ତୁ' : 'Filter by district'}
                value={districtFilter}
                onChange={(e) => setDistrictFilter(e.target.value)}
                className="h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-900"
              >
                {ROJGAR_SEBA_DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d === 'All Odisha' ? (isOr ? 'ସମସ୍ତ ଓଡ଼ିଶା' : 'All Odisha') : d}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setAvailableOnly((v) => !v)}
                aria-pressed={availableOnly}
                className={`px-3 h-10 rounded-xl border text-xs font-bold whitespace-nowrap cursor-pointer ${
                  availableOnly
                    ? 'bg-emerald-800 text-white border-emerald-900'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                {isOr ? 'ଆଜି ଉପଲବ୍ଧ' : 'Available Today'}
              </button>
            </div>
          )}
        </div>
      </section>

      {toastMsg && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm font-semibold text-emerald-950 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* VIEW 1: WORKER DIRECTORY */}
      {view === 'directory' && (
        <div className="space-y-4">
          {/* Trade Category Filter Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {ROJGAR_TRADE_CATEGORIES.map((cat) => {
              const active = tradeFilter === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setTradeFilter(cat.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 border cursor-pointer min-h-[40px] ${
                    active
                      ? 'bg-slate-950 text-white border-slate-950'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                  }`}
                >
                  {isOr ? cat.labelOr : cat.labelEn}
                </button>
              );
            })}
          </div>

          {filteredWorkers.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
              <p className="text-base font-bold text-slate-900">
                {isOr ? 'ଏହି ଫିଲ୍ଟର୍‌ରେ କୌଣସି କାରିଗର ମିଳିଲେ ନାହିଁ' : 'No workers match your filters'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setTradeFilter('all');
                  setDistrictFilter('All Odisha');
                  setSearchQuery('');
                  setAvailableOnly(false);
                }}
                className="text-sm font-semibold text-emerald-800 hover:underline cursor-pointer"
              >
                {isOr ? 'ସବୁ କାରିଗର ଦେଖନ୍ତୁ' : 'Show all workers'}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredWorkers.map((worker) => (
                <article
                  key={worker.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-base font-extrabold text-slate-950 truncate">
                            {isOr ? worker.nameOr : worker.name}
                          </h3>
                          {worker.verified && (
                            <ShieldCheck
                              className="w-4 h-4 text-emerald-700 shrink-0"
                              aria-label="Verified"
                            />
                          )}
                        </div>
                        <p className="text-xs font-bold text-emerald-800">
                          {isOr ? worker.tradeTitleOr : worker.tradeTitleEn}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="text-base font-extrabold text-slate-950 font-mono-tabular">
                          ₹{worker.dailyRateInr}
                          <span className="text-xs font-semibold text-slate-500">
                            /{isOr ? 'ଦିନ' : 'day'}
                          </span>
                        </p>
                        {worker.visitRateInr && (
                          <p className="text-[11px] font-medium text-slate-500 font-mono-tabular">
                            {isOr ? 'ଭିଜିଟ୍:' : 'Visit:'} ₹{worker.visitRateInr}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Unboxed Metadata Row */}
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        {isOr ? worker.areaOr : worker.areaEn} ({worker.district})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono-tabular font-bold text-slate-800">
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        {worker.rating.toFixed(1)} ({worker.completedJobs})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          worker.availableToday
                            ? 'font-bold text-emerald-800'
                            : 'font-semibold text-slate-500'
                        }
                      >
                        {worker.availableToday
                          ? isOr
                            ? 'ଆଜି ଉପଲବ୍ଧ'
                            : 'Available Today'
                          : isOr
                          ? 'ଆସନ୍ତାକାଲି ଉପଲବ୍ଧ'
                          : 'Next Day Slot'}
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {isOr ? worker.bioOr : worker.bioEn}
                    </p>

                    <p className="text-xs text-slate-500 leading-relaxed">
                      <strong className="text-slate-800">{isOr ? 'ଦକ୍ଷତା:' : 'Skills:'}</strong>{' '}
                      {(isOr ? worker.skillsOr : worker.skillsEn).join(' · ')}
                      {worker.teamSize > 1 && (
                        <>
                          {' · '}
                          {isOr
                            ? `ଦଳ: ${worker.teamSize} ଜଣ`
                            : `Team of ${worker.teamSize}`}
                        </>
                      )}
                    </p>
                  </div>

                  {/* Action Controls */}
                  <div className="pt-3 border-t border-slate-100 flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => openBookingModal(worker)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer min-h-[42px]"
                    >
                      <Calendar className="w-4 h-4 shrink-0" />
                      <span>{isOr ? 'ବୁକ୍ କରନ୍ତୁ' : 'Book Worker'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setContactWorker(worker)}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer min-h-[42px]"
                    >
                      <Phone className="w-4 h-4 shrink-0 text-emerald-700" />
                      <span>{isOr ? 'ଯୋଗାଯୋଗ' : 'Contact'}</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: SIMULATED BOOKINGS LOG */}
      {view === 'bookings' && (
        <div className="space-y-3">
          {bookings.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
              <p className="text-base font-bold text-slate-900">
                {isOr ? 'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ବୁକିଂ ନାହିଁ' : 'No simulated bookings yet'}
              </p>
              <p className="text-xs sm:text-sm text-slate-600">
                {isOr
                  ? 'କାରିଗର ତାଲିକାରୁ ଯେକୌଣସି ଶ୍ରମିକ ବା ମିସ୍ତ୍ରୀ ବାଛି "ବୁକ୍ କରନ୍ତୁ" ରେ କ୍ଲିକ୍ କରନ୍ତୁ।'
                  : 'Select any worker from the directory and tap "Book Worker" to create an instant offline booking confirmation.'}
              </p>
              <button
                type="button"
                onClick={() => setView('directory')}
                className="px-4 py-2.5 rounded-xl bg-slate-950 text-white text-xs font-bold cursor-pointer min-h-[40px]"
              >
                {isOr ? 'କାରିଗର ଖୋଜନ୍ତୁ' : 'Browse Workers'}
              </button>
            </div>
          ) : (
            bookings.map((bk) => (
              <article
                key={bk.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tabular">
                    <span className="font-extrabold text-slate-950">{bk.bookingCode}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-bold ${
                        bk.status === 'CONFIRMED'
                          ? 'text-emerald-800'
                          : bk.status === 'COMPLETED'
                          ? 'text-indigo-800'
                          : 'text-slate-500'
                      }`}
                    >
                      {bk.status}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-600">{bk.workDate}</span>
                  </div>
                  <h3 className="text-base font-extrabold text-slate-950">
                    {bk.workerName} — {bk.tradeTitle}
                  </h3>
                  <p className="text-xs text-slate-600">
                    {bk.locationNote} · {bk.days} {isOr ? 'ଦିନ' : 'day(s)'} ·{' '}
                    <strong className="font-mono-tabular text-slate-900">
                      ₹{bk.estimatedTotalInr}
                    </strong>{' '}
                    · {bk.phone}
                  </p>
                  <p className="text-xs text-slate-500">{bk.workNotes}</p>
                </div>

                {bk.status === 'CONFIRMED' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setBookings((prev) =>
                          prev.map((item) =>
                            item.id === bk.id ? { ...item, status: 'COMPLETED' } : item
                          )
                        )
                      }
                      className="px-3.5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold cursor-pointer min-h-[38px] whitespace-nowrap"
                    >
                      {isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ' : 'Mark Done'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setBookings((prev) =>
                          prev.map((item) =>
                            item.id === bk.id ? { ...item, status: 'CANCELLED' } : item
                          )
                        )
                      }
                      className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer min-h-[38px] whitespace-nowrap"
                    >
                      {isOr ? 'ବାତିଲ୍' : 'Cancel'}
                    </button>
                  </div>
                )}
              </article>
            ))
          )}
        </div>
      )}

      {/* SIMULATED BOOKING MODAL */}
      {bookingWorker && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="rojgar-booking-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs app-backdrop-enter"
          onClick={(e) => {
            if (e.target === e.currentTarget) setBookingWorker(null);
          }}
        >
          <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden app-sheet-enter">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div>
                <h3 id="rojgar-booking-title" className="text-base font-extrabold text-slate-950">
                  {isOr ? 'କାରିଗର ବୁକିଂ (ଡେମୋ)' : 'Book Local Worker (Simulated)'}
                </h3>
                <p className="text-xs text-slate-600">
                  {isOr ? bookingWorker.nameOr : bookingWorker.name} · ₹{bookingWorker.dailyRateInr}/
                  {isOr ? 'ଦିନ' : 'day'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBookingWorker(null)}
                aria-label="Close"
                className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmBooking} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-xs font-bold text-slate-700">
                  <span>{isOr ? 'କାର୍ଯ୍ୟ ତାରିଖ' : 'Work Date'}</span>
                  <input
                    type="date"
                    required
                    value={workDate}
                    onChange={(e) => setWorkDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm text-slate-900"
                  />
                </label>
                <label className="space-y-1 text-xs font-bold text-slate-700">
                  <span>{isOr ? 'ଦିନ ସଂଖ୍ୟା' : 'Days Needed'}</span>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={workDays}
                    onChange={(e) => setWorkDays(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm font-mono-tabular text-slate-900"
                  />
                </label>
              </div>

              <label className="block space-y-1 text-xs font-bold text-slate-700">
                <span>{isOr ? 'ଆପଣଙ୍କ ନାମ' : 'Your Name'}</span>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={isOr ? 'ଉଦା: ରମେଶ ପ୍ରଧାନ' : 'e.g., Ramesh Pradhan'}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </label>

              <label className="block space-y-1 text-xs font-bold text-slate-700">
                <span>{isOr ? 'ଗ୍ରାମ / ୱାର୍ଡ ଠିକଣା' : 'Village / Ward Address'}</span>
                <input
                  type="text"
                  required
                  value={locationNote}
                  onChange={(e) => setLocationNote(e.target.value)}
                  placeholder={isOr ? 'ଉଦା: ୱାର୍ଡ ୬, ସୋନପୁର' : 'e.g., Ward 06, Majhipada, Sonepur'}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </label>

              <label className="block space-y-1 text-xs font-bold text-slate-700">
                <span>{isOr ? 'କାମର ବିବରଣୀ' : 'Work Details'}</span>
                <textarea
                  rows={2}
                  value={workNotes}
                  onChange={(e) => setWorkNotes(e.target.value)}
                  placeholder={
                    isOr ? 'କଣ କାମ କରିବାକୁ ଅଛି ସଂକ୍ଷେପରେ ଲେଖନ୍ତୁ...' : 'Briefly describe the repair or labor task...'
                  }
                  className="w-full p-3 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </label>

              <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 flex items-center justify-between text-sm">
                <span className="font-semibold text-slate-700">
                  {isOr ? 'ଆନୁମାନିକ ମଜୁରୀ:' : 'Estimated Total:'}
                </span>
                <span className="text-base font-extrabold text-slate-950 font-mono-tabular">
                  ₹{bookingWorker.dailyRateInr * workDays}
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setBookingWorker(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer min-h-[42px]"
                >
                  {isOr ? 'ବାତିଲ୍' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold cursor-pointer min-h-[42px]"
                >
                  {isOr ? 'ବୁକିଂ ନିଶ୍ଚିତ କରନ୍ତୁ' : 'Confirm Booking'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SIMULATED CONTACT MODAL */}
      {contactWorker && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="rojgar-contact-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs app-backdrop-enter"
          onClick={(e) => {
            if (e.target === e.currentTarget) setContactWorker(null);
          }}
        >
          <div className="w-full max-w-sm rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden app-sheet-enter">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <h3 id="rojgar-contact-title" className="text-base font-extrabold text-slate-950">
                {isOr ? 'ସିଧାସଳଖ ଯୋଗାଯୋଗ' : 'Contact Worker'}
              </h3>
              <button
                type="button"
                onClick={() => setContactWorker(null)}
                aria-label="Close"
                className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <p className="text-base font-extrabold text-slate-950">
                  {isOr ? contactWorker.nameOr : contactWorker.name}
                </p>
                <p className="text-xs font-semibold text-emerald-800">
                  {isOr ? contactWorker.tradeTitleOr : contactWorker.tradeTitleEn}
                </p>
                <p className="text-lg font-extrabold font-mono-tabular text-slate-900 mt-2">
                  {contactWorker.phone}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {isOr
                    ? 'ଅଫଲାଇନ୍/ଡେମୋ ମୋଡ୍‌ରେ କଲ୍ ଓ WhatsApp ଅନୁରୋଧ ସିମୁଲେଟ୍ ହେବ।'
                    : 'Simulated call and WhatsApp inquiry options work offline without external API keys.'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleSimulatedCallback('Call')}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer min-h-[44px]"
                >
                  <Phone className="w-4 h-4" />
                  <span>{isOr ? 'କଲ୍ କରନ୍ତୁ' : 'Simulate Call'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSimulatedCallback('WhatsApp')}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold cursor-pointer min-h-[44px]"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>{isOr ? 'WhatsApp ବାର୍ତ୍ତା' : 'WhatsApp Msg'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* REGISTER AS LOCAL WORKER MODAL */}
      {registerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="rojgar-register-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs app-backdrop-enter"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRegisterOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden app-sheet-enter">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <h3 id="rojgar-register-title" className="text-base font-extrabold text-slate-950">
                {isOr ? 'ରୋଜଗାର ସେବାରେ ନାମ ପଞ୍ଜୀକରଣ' : 'Register in Rojgar Seba Directory'}
              </h3>
              <button
                type="button"
                onClick={() => setRegisterOpen(false)}
                aria-label="Close"
                className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRegisterWorker} className="p-6 space-y-3.5">
              <label className="block space-y-1 text-xs font-bold text-slate-700">
                <span>{isOr ? 'ପୂର୍ଣ୍ଣ ନାମ *' : 'Full Name *'}</span>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-xs font-bold text-slate-700">
                  <span>{isOr ? 'ବୃତ୍ତି' : 'Trade Category'}</span>
                  <select
                    value={regTrade}
                    onChange={(e) => setRegTrade(e.target.value as RojgarTradeCategory)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm text-slate-900 bg-white"
                  >
                    {ROJGAR_TRADE_CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                      <option key={c.id} value={c.id}>
                        {isOr ? c.labelOr : c.labelEn}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs font-bold text-slate-700">
                  <span>{isOr ? 'ଜିଲ୍ଲା' : 'District'}</span>
                  <select
                    value={regDistrict}
                    onChange={(e) => setRegDistrict(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm text-slate-900 bg-white"
                  >
                    {ROJGAR_SEBA_DISTRICTS.filter((d) => d !== 'All Odisha').map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-xs font-bold text-slate-700">
                  <span>{isOr ? 'ମୋବାଇଲ୍ ନମ୍ବର *' : 'Phone Number *'}</span>
                  <input
                    type="tel"
                    required
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    placeholder="+91 98610 XXXXX"
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm font-mono-tabular text-slate-900"
                  />
                </label>
                <label className="space-y-1 text-xs font-bold text-slate-700">
                  <span>{isOr ? 'ଦୈନିକ ମଜୁରୀ (₹)' : 'Daily Rate (₹)'}</span>
                  <input
                    type="number"
                    min={300}
                    max={3000}
                    value={regRate}
                    onChange={(e) => setRegRate(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm font-mono-tabular text-slate-900"
                  />
                </label>
              </div>

              <label className="block space-y-1 text-xs font-bold text-slate-700">
                <span>{isOr ? 'ବ୍ଲକ୍ / ଗ୍ରାମ ଅଞ୍ଚଳ' : 'Block / Locality'}</span>
                <input
                  type="text"
                  value={regArea}
                  onChange={(e) => setRegArea(e.target.value)}
                  placeholder={isOr ? 'ଉଦା: ସୋନପୁର ଟାଉନ୍' : 'e.g., Sonepur Town'}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </label>

              <label className="block space-y-1 text-xs font-bold text-slate-700">
                <span>{isOr ? 'ମୁଖ୍ୟ ଦକ୍ଷତା (କମା ଦେଇ)' : 'Key Skills (comma separated)'}</span>
                <input
                  type="text"
                  value={regSkills}
                  onChange={(e) => setRegSkills(e.target.value)}
                  placeholder="House wiring, Inverter, Motor repair"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRegisterOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer min-h-[42px]"
                >
                  {isOr ? 'ବାତିଲ୍' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold cursor-pointer min-h-[42px]"
                >
                  {isOr ? 'ତାଲିକାରେ ଯୋଡ଼ନ୍ତୁ' : 'Add to Directory'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
