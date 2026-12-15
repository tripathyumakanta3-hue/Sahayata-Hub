import { useEffect, useMemo, useState, type RefObject } from 'react';
import {
  BadgeCheck,
  Building2,
  CheckCircle2,
  CloudOff,
  Handshake,
  Loader2,
  MapPin,
  Send,
  Sparkles,
  Star,
  Truck,
  Wallet,
} from 'lucide-react';
import type { Language } from '../../types';
import type { MandiCropRate } from '../../data/odishaMandiPrices';
import {
  computeOfflineBuyerBrief,
  getVerifiedBuyersForCrop,
  type MandiBuyerBriefResult,
} from '../../data/offlineAiDemoCache';
import { useOfflineDemoMode } from '../../utils/offlineDemoMode';
import { ReadAloudButton } from '../ReadAloudButton';
import { OfflineDemoModeBar } from '../OfflineDemoModeBar';

interface MandiBuyerConnectorPanelProps {
  lang: Language;
  districtId: string;
  districtName: string;
  mandiName: string;
  selectedCrop: MandiCropRate;
  quantityQuintals: number;
  sectionRef?: RefObject<HTMLElement | null>;
}

interface SavedBuyerInquiry {
  id: string;
  bookingCode: string;
  buyerName: string;
  cropName: string;
  quantityQuintals: number;
  offerPricePerQtl: number;
  totalEstimatedInr: number;
  farmerName: string;
  village: string;
  deliveryMode: 'pickup' | 'dropoff';
  createdAt: string;
}

const INQUIRY_STORAGE_KEY = 'sahayata_mandi_buyer_inquiries_v1';

function loadSavedInquiries(): SavedBuyerInquiry[] {
  try {
    const raw = localStorage.getItem(INQUIRY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as SavedBuyerInquiry[];
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function MandiBuyerConnectorPanel({
  lang,
  districtId,
  districtName,
  mandiName,
  selectedCrop,
  quantityQuintals,
  sectionRef,
}: MandiBuyerConnectorPanelProps) {
  const isOr = lang === 'or';
  const { isOfflineDemoActive } = useOfflineDemoMode();

  const safeQty = Math.max(1, Number.isFinite(quantityQuintals) && quantityQuintals > 0 ? quantityQuintals : 10);
  const cropDisplayName = isOr ? selectedCrop.nameOr : selectedCrop.nameEn;
  const varietyDisplay = isOr ? selectedCrop.varietyOr : selectedCrop.varietyEn;

  const verifiedBuyers = useMemo(
    () =>
      getVerifiedBuyersForCrop({
        districtId,
        category: selectedCrop.category,
        modalPrice: selectedCrop.modalPrice,
        mspPrice: selectedCrop.mspPrice,
      }),
    [districtId, selectedCrop.category, selectedCrop.modalPrice, selectedCrop.mspPrice]
  );

  const topBuyer = verifiedBuyers[0];

  const cachedBrief = useMemo(
    () =>
      computeOfflineBuyerBrief({
        cropName: cropDisplayName,
        variety: varietyDisplay,
        mandiName,
        modalPrice: selectedCrop.modalPrice,
        mspPrice: selectedCrop.mspPrice,
        quantityQuintals: safeQty,
        topBuyerName: topBuyer ? (isOr ? topBuyer.nameOr : topBuyer.nameEn) : 'Verified FPO Buyer',
        topBuyerOffer: topBuyer ? topBuyer.offerPrice : selectedCrop.modalPrice + 50,
        lang,
      }),
    [
      cropDisplayName,
      varietyDisplay,
      mandiName,
      selectedCrop.modalPrice,
      selectedCrop.mspPrice,
      safeQty,
      topBuyer,
      isOr,
      lang,
    ]
  );

  const [liveBrief, setLiveBrief] = useState<MandiBuyerBriefResult | null>(null);
  const [loadingBrief, setLoadingBrief] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);

  // Direct Buyer Inquiry Form State
  const [activeBuyerId, setActiveBuyerId] = useState<string | null>(null);
  const [farmerName, setFarmerName] = useState<string>('');
  const [village, setVillage] = useState<string>(districtName);
  const [offerQty, setOfferQty] = useState<string>(String(safeQty));
  const [deliveryMode, setDeliveryMode] = useState<'pickup' | 'dropoff'>('pickup');
  const [inquiries, setInquiries] = useState<SavedBuyerInquiry[]>(() => loadSavedInquiries());
  const [lastBookingCode, setLastBookingCode] = useState<string | null>(null);

  useEffect(() => {
    setLiveBrief(null);
    setFallbackNotice(null);
  }, [selectedCrop.cropId, districtId, mandiName, safeQty, lang]);

  useEffect(() => {
    setOfferQty(String(safeQty));
  }, [safeQty]);

  useEffect(() => {
    setVillage(districtName);
  }, [districtName]);

  const activeBrief: MandiBuyerBriefResult =
    isOfflineDemoActive || !liveBrief ? cachedBrief : liveBrief;

  const handleRefreshLiveBrief = async () => {
    setFallbackNotice(null);
    if (isOfflineDemoActive) {
      setLiveBrief(null);
      return;
    }

    setLoadingBrief(true);
    try {
      const response = await fetch('/api/ai-modules/mandi-buyer-match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cropName: cropDisplayName,
          variety: varietyDisplay,
          mandiName,
          districtName,
          modalPrice: selectedCrop.modalPrice,
          mspPrice: selectedCrop.mspPrice,
          quantityQuintals: safeQty,
          topBuyerName: topBuyer ? (isOr ? topBuyer.nameOr : topBuyer.nameEn) : 'Verified FPO Buyer',
          topBuyerOffer: topBuyer ? topBuyer.offerPrice : selectedCrop.modalPrice + 50,
          lang,
        }),
      });

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.error || 'Live buyer brief failed');
      }

      const data = (await response.json()) as MandiBuyerBriefResult;
      setLiveBrief({ ...data, source: 'live_ai' });
    } catch {
      setLiveBrief(null);
      setFallbackNotice(
        isOr
          ? 'ଲାଇଭ୍ AI ଯୋଗାଯୋଗ ବିଚ୍ଛିନ୍ନ — ପୂର୍ବ-ସଂରକ୍ଷିତ ଅଫଲାଇନ୍ ବିକ୍ରୟ ପରାମର୍ଶ ଦେଖାଯାଉଛି।'
          : 'Live AI unavailable — displaying pre-loaded Offline Demo selling brief.'
      );
    } finally {
      setLoadingBrief(false);
    }
  };

  const handleSubmitInquiry = (
    buyer: (typeof verifiedBuyers)[number],
    e: React.FormEvent
  ) => {
    e.preventDefault();
    const parsedQty = Math.max(1, Number(offerQty) || safeQty);
    const bookingCode = `SHY-${Math.floor(1000 + Math.random() * 9000)}`;
    const newEntry: SavedBuyerInquiry = {
      id: `inq-${Date.now()}`,
      bookingCode,
      buyerName: isOr ? buyer.nameOr : buyer.nameEn,
      cropName: cropDisplayName,
      quantityQuintals: parsedQty,
      offerPricePerQtl: buyer.offerPrice,
      totalEstimatedInr: Math.round(parsedQty * buyer.offerPrice),
      farmerName: farmerName.trim() || (isOr ? 'ପଞ୍ଜୀକୃତ କୃଷକ' : 'Verified Farmer'),
      village: village.trim() || districtName,
      deliveryMode: buyer.pickupSupport ? deliveryMode : 'dropoff',
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const nextList = [newEntry, ...inquiries].slice(0, 6);
    setInquiries(nextList);
    setLastBookingCode(bookingCode);
    setActiveBuyerId(null);
    try {
      localStorage.setItem(INQUIRY_STORAGE_KEY, JSON.stringify(nextList));
    } catch {
      // ignore storage errors
    }
  };

  return (
    <section
      ref={sectionRef}
      className="bg-white border border-indigo-200 rounded-2xl p-5 sm:p-6 space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="space-y-1">
          <p className="text-xs font-bold text-indigo-800 flex items-center gap-1.5">
            <Handshake className="w-4 h-4 shrink-0" />
            <span>
              {isOr
                ? 'ମଣ୍ଡି ଦର ସହ ସିଧାସଳଖ ସଂଯୁକ୍ତ · ଯାଞ୍ଚିତ କ୍ରେତା ସଂଯୋଗ'
                : 'Integrated Mandi Buyer Connector · Verified Direct Buyers'}
            </span>
          </p>
          <h3 className="text-lg sm:text-xl font-bold text-slate-950">
            {isOr
              ? `${cropDisplayName} ପାଇଁ ଯାଞ୍ଚିତ କ୍ରେତା (${districtName})`
              : `Verified Buyers for ${cropDisplayName} · ${districtName}`}
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 font-mono-tabular">
            {mandiName} · {isOr ? 'ମଣ୍ଡି ଦର:' : 'Modal:'} {formatInr(selectedCrop.modalPrice)}/Qtl
            {selectedCrop.mspPrice !== null
              ? ` · MSP: ${formatInr(selectedCrop.mspPrice)}/Qtl`
              : ''}{' '}
            · {safeQty} Qtl
          </p>
        </div>

        <ReadAloudButton text={activeBrief.spokenSummary} lang={lang} />
      </div>

      {/* Shared Offline Demo Mode Bar */}
      <OfflineDemoModeBar lang={lang} compact />

      {/* AI Price & Direct-Selling Negotiation Brief */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-indigo-800">
              {isOr ? 'AI ବିକ୍ରୟ ଓ ଦର ପରାମର୍ଶ' : 'AI Direct-Sale Price Brief'}
            </p>
            <p className="text-lg sm:text-xl font-extrabold text-slate-950 font-mono-tabular mt-0.5">
              {activeBrief.recommendedTargetRange}
            </p>
          </div>

          <button
            type="button"
            onClick={handleRefreshLiveBrief}
            disabled={loadingBrief}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-900 text-white px-4 py-2.5 text-xs sm:text-sm font-bold hover:bg-indigo-950 disabled:opacity-60 cursor-pointer min-h-[42px] shrink-0"
          >
            {loadingBrief ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isOr ? 'AI ବିଶ୍ଳେଷଣ...' : 'Updating AI Brief...'}</span>
              </>
            ) : isOfflineDemoActive ? (
              <>
                <CloudOff className="w-4 h-4" />
                <span>{isOr ? 'ଅଫଲାଇନ୍ କ୍ୟାସ୍ ସକ୍ରିୟ' : 'Offline Cache Active'}</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>{isOr ? 'ଲାଇଭ୍ AI ପରାମର୍ଶ ନିଅନ୍ତୁ' : 'Refresh Live AI Brief'}</span>
              </>
            )}
          </button>
        </div>

        {fallbackNotice && (
          <p className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs text-amber-950 font-medium">
            {fallbackNotice}
          </p>
        )}

        <p className="text-sm font-semibold text-slate-900 leading-relaxed">
          {activeBrief.sellingVerdict}
        </p>
        <p className="text-xs sm:text-sm text-emerald-900 font-semibold">
          {activeBrief.extraProfitEstimateNote}
        </p>

        <ul className="space-y-1.5 pt-2 border-t border-slate-200">
          {activeBrief.qualityChecklist.map((tip, idx) => (
            <li key={idx} className="flex items-start gap-2 text-xs sm:text-sm text-slate-700">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>{tip}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Booking Confirmation Banner */}
      {lastBookingCode && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-800 shrink-0 mt-0.5" />
          <div className="text-sm text-emerald-950">
            <p className="font-bold">
              {isOr
                ? `ଲଟ୍ ଅଫର୍ ସଫଳତାର ସହ ପଞ୍ଜୀକୃତ ହେଲା! ବୁକିଂ କୋଡ୍: ${lastBookingCode}`
                : `Direct Lot Offer Logged! Booking Reference: ${lastBookingCode}`}
            </p>
            <p className="text-xs text-emerald-800 mt-0.5">
              {isOr
                ? 'ଅଫଲାଇନ୍ ରେ ସୁରକ୍ଷିତ ଭାବେ ସଂରକ୍ଷିତ ହୋଇଛି — ଯାଞ୍ଚିତ କ୍ରେତା ଡେସ୍କ ସହ ଯୋଗାଯୋଗ ପ୍ରସ୍ତୁତ।'
                : 'Saved locally for offline review and ready for buyer weighbridge confirmation.'}
            </p>
          </div>
        </div>
      )}

      {/* Verified Buyers List */}
      <div className="space-y-4">
        {verifiedBuyers.map((buyer) => {
          const buyerName = isOr ? buyer.nameOr : buyer.nameEn;
          const premium = buyer.offerPrice - selectedCrop.modalPrice;
          const estLotPayout = buyer.offerPrice * safeQty;
          const isFormOpen = activeBuyerId === buyer.id;

          return (
            <article
              key={buyer.id}
              className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3.5 hover:border-indigo-300 transition-colors"
            >
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-emerald-800">
                    <span className="inline-flex items-center gap-1 font-bold">
                      <BadgeCheck className="w-4 h-4 shrink-0" />
                      {isOr ? buyer.verifiedByOr : buyer.verifiedByEn}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-600 font-mono-tabular">{buyer.licenseCode}</span>
                  </div>

                  <h4 className="text-base sm:text-lg font-bold text-slate-950">{buyerName}</h4>

                  <p className="text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                      <Building2 className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                      {isOr ? buyer.buyerTypeLabelOr : buyer.buyerTypeLabelEn}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono-tabular">
                      <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      {buyer.distanceKm} km
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono-tabular">
                      <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0" />
                      {buyer.rating.toFixed(1)} ({buyer.completedLots}{' '}
                      {isOr ? 'ଲଟ୍' : 'lots'})
                    </span>
                  </p>
                </div>

                {/* Direct Offer Rate & Total Lot Estimate */}
                <div className="flex flex-row md:flex-col items-baseline md:items-end justify-between gap-1 shrink-0 font-mono-tabular">
                  <p className="text-2xl font-extrabold text-slate-950">
                    {formatInr(buyer.offerPrice)}
                    <span className="text-xs font-sans font-medium text-slate-500"> / Qtl</span>
                  </p>
                  <p className="text-xs font-bold text-emerald-800">
                    {premium >= 0
                      ? `+${formatInr(premium)} ${isOr ? 'ମଣ୍ଡିରୁ ଅଧିକ' : 'vs Modal'}`
                      : `${formatInr(premium)} vs Modal`}
                  </p>
                  <p className="text-xs text-slate-600">
                    {safeQty} Qtl ≈ <strong className="text-slate-900">{formatInr(estLotPayout)}</strong>
                  </p>
                </div>
              </div>

              {/* Payment + Pickup + Contact Metadata Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 text-xs text-slate-700">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Wallet className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    {isOr ? buyer.paymentSpeedOr : buyer.paymentSpeedEn}
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Truck className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                    {buyer.pickupSupport
                      ? isOr
                        ? 'ଜମି ପାଖରୁ ଗାଡ଼ି ପିକଅପ୍ ଉପଲବ୍ଧ'
                        : 'Farm-Gate Pickup Available'
                      : isOr
                        ? 'କେନ୍ଦ୍ରରେ ଡ୍ରପ୍-ଅଫ୍ (ଟୋକେନ୍)'
                        : 'Center Drop-Off (Token)'}
                  </span>
                  <span className="font-mono-tabular text-slate-500">{buyer.contactMask}</span>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveBuyerId(isFormOpen ? null : buyer.id)}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer min-h-[42px] shrink-0 ${
                    isFormOpen
                      ? 'bg-slate-200 text-slate-900 hover:bg-slate-300'
                      : 'bg-emerald-800 text-white hover:bg-emerald-900'
                  }`}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {isFormOpen
                      ? isOr
                        ? 'ଫର୍ମ ବନ୍ଦ କରନ୍ତୁ'
                        : 'Close Offer Form'
                      : isOr
                        ? 'ସିଧା ଯୋଗାଯୋଗ / ଅଫର୍ ପଠାନ୍ତୁ'
                        : 'Connect & Send Lot Offer'}
                  </span>
                </button>
              </div>

              {/* Expandable Direct Lot Connection Form */}
              {isFormOpen && (
                <form
                  onSubmit={(e) => handleSubmitInquiry(buyer, e)}
                  className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3.5"
                >
                  <p className="text-xs font-bold text-indigo-950">
                    {isOr
                      ? `${buyerName} ଙ୍କୁ ସିଧା ବିକ୍ରୟ ଅନୁରୋଧ ପଠାନ୍ତୁ (${cropDisplayName})`
                      : `Send Direct Lot Offer to ${buyerName} (${cropDisplayName})`}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {isOr ? 'କୃଷକଙ୍କ ନାମ / ହ୍ୟାଣ୍ଡେଲ୍' : 'Farmer Name / Handle'}
                      </label>
                      <input
                        type="text"
                        required
                        placeholder={isOr ? 'ଯଥା: ରମେଶ ସାହୁ' : 'e.g. @farmer_sonepur'}
                        value={farmerName}
                        onChange={(e) => setFarmerName(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 min-h-[42px]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {isOr ? 'ଗ୍ରାମ / ବ୍ଲକ୍' : 'Village / Block'}
                      </label>
                      <input
                        type="text"
                        required
                        value={village}
                        onChange={(e) => setVillage(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 min-h-[42px]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {isOr ? 'ପରିମାଣ (କ୍ୱିଣ୍ଟାଲ୍)' : 'Quantity (Quintals)'}
                      </label>
                      <input
                        type="number"
                        min={buyer.minQuantityQuintals}
                        max={buyer.maxQuantityQuintals}
                        step="0.5"
                        required
                        value={offerQty}
                        onChange={(e) => setOfferQty(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular text-slate-900 min-h-[42px]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {buyer.pickupSupport ? (
                      <div className="flex items-center gap-4 text-xs font-semibold text-slate-800">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name={`delivery-${buyer.id}`}
                            checked={deliveryMode === 'pickup'}
                            onChange={() => setDeliveryMode('pickup')}
                            className="accent-emerald-800"
                          />
                          <span>{isOr ? 'ଜମିରୁ ପିକଅପ୍' : 'Request Farm Pickup'}</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name={`delivery-${buyer.id}`}
                            checked={deliveryMode === 'dropoff'}
                            onChange={() => setDeliveryMode('dropoff')}
                            className="accent-emerald-800"
                          />
                          <span>{isOr ? 'ନିଜେ ପହଞ୍ଚାଇବି' : 'Self Drop-Off'}</span>
                        </label>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-600">
                        {isOr
                          ? 'ଏହି ସରକାରୀ କେନ୍ଦ୍ରରେ ଟୋକେନ୍ ମାଧ୍ୟମରେ ଡ୍ରପ୍-ଅଫ୍ ବ୍ୟବସ୍ଥା ଅଛି।'
                          : 'Token-based center drop-off with Aadhaar DBT payout.'}
                      </p>
                    )}

                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 text-white px-5 py-2.5 text-xs sm:text-sm font-bold hover:bg-emerald-900 cursor-pointer min-h-[44px]"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {isOr
                          ? `ଅଫର୍ ନିଶ୍ଚିତ କରନ୍ତୁ (${formatInr(
                              (Number(offerQty) || safeQty) * buyer.offerPrice
                            )})`
                          : `Confirm Offer (${formatInr(
                              (Number(offerQty) || safeQty) * buyer.offerPrice
                            )})`}
                      </span>
                    </button>
                  </div>
                </form>
              )}
            </article>
          );
        })}
      </div>

      {/* Saved / Recent Direct Buyer Connections (Offline Persisted) */}
      {inquiries.length > 0 && (
        <div className="pt-4 border-t border-slate-200 space-y-2.5">
          <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wide">
            {isOr ? 'ପଠାଯାଇଥିବା କ୍ରେତା ଅନୁରୋଧ (ଅଫଲାଇନ୍ ରେକର୍ଡ)' : 'Recent Buyer Connections (Saved Offline)'}
          </h4>
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
            {inquiries.map((inq) => (
              <div
                key={inq.id}
                className="px-4 py-3 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 truncate">
                    {inq.bookingCode} · {inq.buyerName}
                  </p>
                  <p className="text-slate-600">
                    {inq.cropName} · {inq.quantityQuintals} Qtl · {inq.farmerName} ({inq.village}) ·{' '}
                    {inq.deliveryMode === 'pickup'
                      ? isOr
                        ? 'ଫାର୍ମ ପିକଅପ୍'
                        : 'Farm Pickup'
                      : isOr
                        ? 'ଡ୍ରପ୍-ଅଫ୍'
                        : 'Drop-Off'}
                  </p>
                </div>
                <div className="sm:text-right shrink-0 font-mono-tabular">
                  <p className="font-extrabold text-emerald-900">
                    {formatInr(inq.totalEstimatedInr)}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {formatInr(inq.offerPricePerQtl)}/Qtl · {inq.createdAt}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
