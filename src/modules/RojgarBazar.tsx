import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Briefcase,
  Calendar,
  CheckCircle2,
  Cloud,
  Compass,
  HardHat,
  Loader2,
  MapPin,
  Phone,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Sprout,
  Star,
  Tractor,
  UserCheck,
  UserPlus,
  Users,
  Wheat,
  Wrench,
} from 'lucide-react';
import type { Language } from '../types';
import { useFirebaseAuth } from '../contexts/FirebaseAuthContext';
import {
  addDaysIso,
  calculateDistanceKm,
  createRojgarId,
  EQUIPMENT_FALLBACK_IMAGES,
  getEquipmentBookedDates,
  getNextDaysCalendar,
  getPendingRatingsForUser,
  getRoleLabel,
  getTodayIso,
  getUserRatingSummary,
  isWithinGeoMatch,
  loadRojgarStore,
  MACHINERY_CATEGORY_LABELS,
  OPERATING_RADIUS_OPTIONS,
  saveRojgarStore,
  type LaborJob,
  type MachineryBooking,
  type MachineryCategory,
  type MachineryListing,
  type PendingRatingItem,
  type RojgarStore,
  type TrustReview,
  type UserProfile,
  type UserRole,
  type WorkerAvailability,
} from '../utils/rojgarStorage';
import {
  createSevaAvailabilityCloud,
  createSevaBookingCloud,
  createSevaJobCloud,
  createSevaMachineryCloud,
  createSevaReviewCloud,
  saveSevaProfileCloud,
  seedSevaStoreToCloud,
  subscribeToSevaCollections,
  toggleSevaAvailabilityCloud,
  updateSevaBookingStatusCloud,
  updateSevaJobStatusCloud,
  updateSevaMachineryBlockedDatesCloud,
} from '../utils/sevaFirestoreService';
import { playStudyChime } from '../utils/plannerStorage';
import { ReadAloudButton } from '../components/ReadAloudButton';
import { SevaOnboardingModal } from '../components/seva/SevaOnboardingModal';
import { QuickPostSheet, type QuickPostMode } from '../components/seva/QuickPostSheet';
import { EquipmentBookingSheet } from '../components/seva/EquipmentBookingSheet';
import { RatingModal } from '../components/seva/RatingModal';

interface RojgarBazarProps {
  lang: Language;
}

type MainSection = 'seva' | 'bazaar' | 'trust';
type SevaSubView = 'nearby_laborers' | 'job_feed' | 'my_activity';

const EQUIP_FILTERS: Array<{
  id: 'all' | MachineryCategory;
  en: string;
  or: string;
  icon: typeof Tractor;
}> = [
  { id: 'all', en: 'All Equipment', or: 'ସବୁ ଯନ୍ତ୍ର', icon: Tractor },
  { id: 'tractor', en: 'Tractor', or: 'ଟ୍ରାକ୍ଟର', icon: Tractor },
  { id: 'harvester', en: 'Harvester', or: 'ହାର୍ଭେଷ୍ଟର୍', icon: Wheat },
  { id: 'thresher', en: 'Thresher', or: 'ଥ୍ରେସର୍', icon: Wrench },
  { id: 'power_tiller', en: 'Power Tiller', or: 'ପାୱାର୍ ଟିଲର୍', icon: Sprout },
];

export function RojgarBazar({ lang }: RojgarBazarProps) {
  const isOr = lang === 'or';
  const { user, profileReady } = useFirebaseAuth();

  const [store, setStore] = useState<RojgarStore>(() => loadRojgarStore());
  const [activeSection, setActiveSection] = useState<MainSection>('seva');
  const [sevaSubView, setSevaSubView] = useState<SevaSubView>('nearby_laborers');
  const [equipFilter, setEquipFilter] = useState<'all' | MachineryCategory>('all');
  const [strictRadiusOnly, setStrictRadiusOnly] = useState<boolean>(false);
  const [gpsRefreshing, setGpsRefreshing] = useState<boolean>(false);

  // Modals & sheets
  const [onboardingOpen, setOnboardingOpen] = useState<boolean>(false);
  const [onboardingMode, setOnboardingMode] = useState<'register' | 'edit'>('register');
  const [quickPostMode, setQuickPostMode] = useState<QuickPostMode | null>(null);
  const [selectedMachineId, setSelectedMachineId] = useState<string | null>(null);
  const [ratingTarget, setRatingTarget] = useState<PendingRatingItem | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const cloudSeededRef = useRef<string | null>(null);
  const autoPromptedRef = useRef<boolean>(false);

  const activeUser: UserProfile = useMemo(() => {
    return store.profiles.find((p) => p.id === store.activeUserId) ?? store.profiles[0];
  }, [store.profiles, store.activeUserId]);

  // Persist local store automatically
  useEffect(() => {
    saveRojgarStore(store);
  }, [store]);

  // Auto-open Role Selection Registration once for brand-new visitors
  useEffect(() => {
    if (!store.hasCompletedRegistration && !autoPromptedRef.current) {
      autoPromptedRef.current = true;
      setOnboardingMode('register');
      setOnboardingOpen(true);
    }
  }, [store.hasCompletedRegistration]);

  // Set smart default Seva sub-view when active user role changes
  useEffect(() => {
    if (activeUser.role === 'laborer') {
      setSevaSubView('job_feed');
    } else if (activeUser.role === 'farmer') {
      setSevaSubView('nearby_laborers');
    } else {
      setSevaSubView('job_feed');
    }
  }, [activeUser.role]);

  // Real-time Firestore sync when authenticated
  useEffect(() => {
    if (!user || !profileReady) return;
    const teacherId = user.uid;

    const unsubscribe = subscribeToSevaCollections(teacherId, {
      onProfiles: (cloudProfiles) => {
        if (cloudProfiles.length === 0) {
          if (cloudSeededRef.current !== teacherId) {
            cloudSeededRef.current = teacherId;
            void seedSevaStoreToCloud(teacherId, store);
          }
          return;
        }
        setStore((prev) => ({
          ...prev,
          profiles: cloudProfiles,
          activeUserId: cloudProfiles.some((p) => p.id === prev.activeUserId)
            ? prev.activeUserId
            : cloudProfiles[0].id,
        }));
      },
      onJobs: (cloudJobs) => {
        if (cloudJobs.length === 0 && cloudSeededRef.current === teacherId) return;
        setStore((prev) => ({ ...prev, jobs: cloudJobs }));
      },
      onAvailabilities: (cloudAvails) => {
        if (cloudAvails.length === 0 && cloudSeededRef.current === teacherId) return;
        setStore((prev) => ({ ...prev, workerAvailabilities: cloudAvails }));
      },
      onMachinery: (cloudMachinery) => {
        if (cloudMachinery.length === 0 && cloudSeededRef.current === teacherId) return;
        setStore((prev) => ({ ...prev, machinery: cloudMachinery }));
      },
      onBookings: (cloudBookings) => {
        if (cloudBookings.length === 0 && cloudSeededRef.current === teacherId) return;
        setStore((prev) => ({ ...prev, bookings: cloudBookings }));
      },
      onReviews: (cloudReviews) => {
        if (cloudReviews.length === 0 && cloudSeededRef.current === teacherId) return;
        setStore((prev) => ({ ...prev, reviews: cloudReviews }));
      },
    });

    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, profileReady]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3600);
  };

  const nextSevenDays = useMemo(() => getNextDaysCalendar(7), []);

  const activeUserTrust = useMemo(
    () => getUserRatingSummary(activeUser.id, store.reviews),
    [activeUser.id, store.reviews]
  );

  const pendingRatings = useMemo(
    () => getPendingRatingsForUser(activeUser, store),
    [activeUser, store]
  );

  // Geo-ranked Nearby Laborers (Availabilities + Laborer Profiles)
  const geoRankedLaborers = useMemo(() => {
    const items = store.workerAvailabilities
      .filter((a) => a.workerId !== activeUser.id)
      .map((avail) => {
        const distKm = calculateDistanceKm(
          activeUser.latitude,
          activeUser.longitude,
          avail.latitude,
          avail.longitude
        );
        const withinMatch = isWithinGeoMatch(
          distKm,
          activeUser.operatingRadiusKm,
          avail.operatingRadiusKm
        );
        const rating = getUserRatingSummary(avail.workerId, store.reviews);
        const profile = store.profiles.find((p) => p.id === avail.workerId);
        return { avail, distKm, withinMatch, rating, profile };
      })
      .filter((item) => (!strictRadiusOnly ? true : item.withinMatch))
      .sort((a, b) => {
        if (a.withinMatch !== b.withinMatch) return a.withinMatch ? -1 : 1;
        if (a.avail.isAvailableNow !== b.avail.isAvailableNow) {
          return a.avail.isAvailableNow ? -1 : 1;
        }
        return a.distKm - b.distKm;
      });
    return items;
  }, [
    store.workerAvailabilities,
    store.reviews,
    store.profiles,
    activeUser,
    strictRadiusOnly,
  ]);

  // Geo-ranked Live Farm Jobs
  const geoRankedJobs = useMemo(() => {
    return store.jobs
      .filter((j) => j.status !== 'completed')
      .map((job) => {
        const distKm = calculateDistanceKm(
          activeUser.latitude,
          activeUser.longitude,
          job.latitude,
          job.longitude
        );
        const withinMatch = isWithinGeoMatch(
          distKm,
          activeUser.operatingRadiusKm,
          job.operatingRadiusKm
        );
        const employerRating = getUserRatingSummary(job.employerId, store.reviews);
        return { job, distKm, withinMatch, employerRating };
      })
      .filter((item) => (!strictRadiusOnly ? true : item.withinMatch))
      .sort((a, b) => {
        if (a.withinMatch !== b.withinMatch) return a.withinMatch ? -1 : 1;
        return a.distKm - b.distKm;
      });
  }, [store.jobs, store.reviews, activeUser, strictRadiusOnly]);

  // Geo-ranked Equipment Marketplace
  const geoRankedMachinery = useMemo(() => {
    return store.machinery
      .filter((m) => (equipFilter === 'all' ? true : m.category === equipFilter))
      .map((listing) => {
        const distKm = calculateDistanceKm(
          activeUser.latitude,
          activeUser.longitude,
          listing.latitude,
          listing.longitude
        );
        const withinMatch = isWithinGeoMatch(
          distKm,
          activeUser.operatingRadiusKm,
          listing.operatingRadiusKm
        );
        const ownerRating = getUserRatingSummary(listing.ownerId, store.reviews);
        return { listing, distKm, withinMatch, ownerRating };
      })
      .filter((item) => (!strictRadiusOnly ? true : item.withinMatch))
      .sort((a, b) => {
        if (a.withinMatch !== b.withinMatch) return a.withinMatch ? -1 : 1;
        return a.distKm - b.distKm;
      });
  }, [store.machinery, store.reviews, activeUser, equipFilter, strictRadiusOnly]);

  const myActivityJobs = useMemo(() => {
    return store.jobs.filter(
      (j) =>
        j.employerId === activeUser.id ||
        j.acceptedWorkers.some((aw) => aw.workerId === activeUser.id)
    );
  }, [store.jobs, activeUser.id]);

  const myAvailabilities = useMemo(() => {
    return store.workerAvailabilities.filter((a) => a.workerId === activeUser.id);
  }, [store.workerAvailabilities, activeUser.id]);

  const myBookings = useMemo(() => {
    return store.bookings.filter(
      (b) => b.farmerId === activeUser.id || b.ownerId === activeUser.id
    );
  }, [store.bookings, activeUser.id]);

  const selectedMachineEntry = useMemo(
    () => geoRankedMachinery.find((m) => m.listing.id === selectedMachineId) ?? null,
    [geoRankedMachinery, selectedMachineId]
  );

  // Handlers
  const handleSaveProfile = (
    data: {
      role: UserRole;
      name: string;
      village: string;
      phone: string;
      latitude: number;
      longitude: number;
      operatingRadiusKm: number;
      bio: string;
      skills: string[];
    },
    isNewProfile: boolean
  ) => {
    const today = getTodayIso();
    if (isNewProfile) {
      const newProfile: UserProfile = {
        id: createRojgarId(`usr_${data.role}`),
        role: data.role,
        name: data.name,
        village: data.village,
        phone: data.phone,
        latitude: data.latitude,
        longitude: data.longitude,
        operatingRadiusKm: data.operatingRadiusKm,
        verified: true,
        bio: data.bio,
        skills: data.skills,
        joinedAt: today,
      };

      // If registering as a Laborer, also publish an active availability card automatically so Farmers see them!
      let newAvail: WorkerAvailability | null = null;
      if (data.role === 'laborer') {
        newAvail = {
          id: createRojgarId('avail'),
          workerId: newProfile.id,
          workerName: newProfile.name,
          workerPhone: newProfile.phone,
          village: newProfile.village,
          latitude: newProfile.latitude,
          longitude: newProfile.longitude,
          operatingRadiusKm: newProfile.operatingRadiusKm,
          primarySkill: data.skills[0] || 'Paddy Transplanting & Harvesting',
          teamSize: 1,
          expectedWage: 450,
          availableFrom: today,
          availableTo: addDaysIso(10),
          isAvailableNow: true,
          note: newProfile.bio,
          createdAt: today,
        };
      }

      setStore((prev) => ({
        ...prev,
        activeUserId: newProfile.id,
        hasCompletedRegistration: true,
        profiles: [newProfile, ...prev.profiles],
        workerAvailabilities: newAvail
          ? [newAvail, ...prev.workerAvailabilities]
          : prev.workerAvailabilities,
      }));

      if (user && profileReady) {
        void saveSevaProfileCloud(user.uid, newProfile, false);
        if (newAvail) void createSevaAvailabilityCloud(user.uid, newAvail);
      }

      showToast(
        isOr
          ? `${newProfile.name} (${getRoleLabel(newProfile.role, lang)}) ପଞ୍ଜୀକୃତ ହେଲା!`
          : `Registered as ${newProfile.name} (${getRoleLabel(newProfile.role, lang)})!`
      );
      if (newProfile.role === 'equipment_owner') setActiveSection('bazaar');
    } else {
      const updatedProfile: UserProfile = {
        ...activeUser,
        ...data,
      };
      setStore((prev) => ({
        ...prev,
        hasCompletedRegistration: true,
        profiles: prev.profiles.map((p) => (p.id === activeUser.id ? updatedProfile : p)),
      }));
      if (user && profileReady) {
        void saveSevaProfileCloud(user.uid, updatedProfile, true);
      }
      showToast(
        isOr
          ? `ପ୍ରୋଫାଇଲ୍ ଓ ${data.operatingRadiusKm} କି.ମି. ପରିସର ଅପଡେଟ୍ ହେଲା!`
          : `Profile & ${data.operatingRadiusKm} km radius updated!`
      );
    }
  };

  const handleSwitchDemoProfile = (profileId: string) => {
    const found = store.profiles.find((p) => p.id === profileId);
    if (!found) return;
    setStore((prev) => ({
      ...prev,
      activeUserId: profileId,
      hasCompletedRegistration: true,
    }));
    showToast(
      isOr
        ? `${found.name} (${getRoleLabel(found.role, lang)}) ଆକାଉଣ୍ଟ ସକ୍ରିୟ ହେଲା`
        : `Switched to ${found.name} (${getRoleLabel(found.role, lang)})`
    );
  };

  const handleQuickRadiusChange = (nextKm: number) => {
    const updated: UserProfile = { ...activeUser, operatingRadiusKm: nextKm };
    setStore((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) => (p.id === activeUser.id ? updated : p)),
    }));
    if (user && profileReady) {
      void saveSevaProfileCloud(user.uid, updated, true);
    }
  };

  const handleRefreshLiveGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast(
        isOr ? 'ଏହି ଡିଭାଇସ୍‌ରେ GPS ଉପଲବ୍ଧ ନାହିଁ' : 'Geolocation is not supported on this device.'
      );
      return;
    }
    setGpsRefreshing(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Math.round(pos.coords.latitude * 10000) / 10000;
        const lon = Math.round(pos.coords.longitude * 10000) / 10000;
        const updated: UserProfile = { ...activeUser, latitude: lat, longitude: lon };
        setStore((prev) => ({
          ...prev,
          profiles: prev.profiles.map((p) => (p.id === activeUser.id ? updated : p)),
        }));
        if (user && profileReady) {
          void saveSevaProfileCloud(user.uid, updated, true);
        }
        setGpsRefreshing(false);
        showToast(
          isOr
            ? `ଲାଇଭ୍ GPS ଅପଡେଟ୍ ହେଲା (${lat.toFixed(3)}°N, ${lon.toFixed(3)}°E)`
            : `Live GPS locked (${lat.toFixed(3)}°N, ${lon.toFixed(3)}°E)`
        );
      },
      () => {
        setGpsRefreshing(false);
        showToast(
          isOr
            ? 'GPS ଅନୁମତି ମିଳିଲା ନାହିଁ · ଗ୍ରାମର ଅବସ୍ଥାନ ବ୍ୟବହାର ହେଉଛି'
            : 'GPS permission declined · Using saved village coordinates.'
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handlePostJob = (data: {
    taskType: string;
    workDate: string;
    workersNeeded: number;
    dailyWage: number;
    village: string;
    latitude: number;
    longitude: number;
    operatingRadiusKm: number;
    description: string;
  }) => {
    const newJob: LaborJob = {
      id: createRojgarId('job'),
      employerId: activeUser.id,
      employerName: activeUser.name,
      employerPhone: activeUser.phone,
      village: data.village,
      latitude: data.latitude,
      longitude: data.longitude,
      operatingRadiusKm: data.operatingRadiusKm,
      taskType: data.taskType,
      description: data.description,
      workDate: data.workDate,
      workersNeeded: data.workersNeeded,
      dailyWage: data.dailyWage,
      status: 'open',
      acceptedWorkers: [],
      createdAt: getTodayIso(),
    };
    setStore((prev) => ({ ...prev, jobs: [newJob, ...prev.jobs] }));
    if (user && profileReady) void createSevaJobCloud(user.uid, newJob);
    playStudyChime();
    showToast(
      isOr
        ? `${data.operatingRadiusKm} କି.ମି. ପରିସରରେ କାମ ପ୍ରକାଶିତ ହେଲା!`
        : `Job published & prioritized within ${data.operatingRadiusKm} km!`
    );
    setSevaSubView('my_activity');
  };

  const handleDirectHireLaborer = (avail: WorkerAvailability) => {
    const today = getTodayIso();
    const directJob: LaborJob = {
      id: createRojgarId('job_hire'),
      employerId: activeUser.id,
      employerName: activeUser.name,
      employerPhone: activeUser.phone,
      village: activeUser.village,
      latitude: activeUser.latitude,
      longitude: activeUser.longitude,
      operatingRadiusKm: activeUser.operatingRadiusKm,
      taskType: avail.primarySkill,
      description: isOr
        ? `${avail.workerName} ଙ୍କୁ ସିଧାସଳଖ ନିଯୁକ୍ତ କରାଗଲା (${avail.teamSize} ଜଣ · ₹${avail.expectedWage}/ଦିନ)`
        : `Direct booking with ${avail.workerName} (${avail.teamSize} member(s) · ₹${avail.expectedWage}/day)`,
      workDate: addDaysIso(1),
      workersNeeded: avail.teamSize,
      dailyWage: avail.expectedWage,
      status: 'filled',
      acceptedWorkers: [
        {
          workerId: avail.workerId,
          workerName: avail.workerName,
          workerPhone: avail.workerPhone,
          village: avail.village,
          acceptedAt: today,
        },
      ],
      createdAt: today,
    };

    setStore((prev) => ({ ...prev, jobs: [directJob, ...prev.jobs] }));
    if (user && profileReady) void createSevaJobCloud(user.uid, directJob);
    playStudyChime();
    showToast(
      isOr
        ? `${avail.workerName} ଙ୍କ ସହିତ ସିଧାସଳଖ ବୁକିଂ ନିଶ୍ଚିତ ହେଲା!`
        : `Direct booking confirmed with ${avail.workerName}!`
    );
    setSevaSubView('my_activity');
  };

  const handleAcceptJob = (job: LaborJob) => {
    if (job.employerId === activeUser.id) return;
    if (job.acceptedWorkers.some((aw) => aw.workerId === activeUser.id)) return;
    const nextAccepted = [
      ...job.acceptedWorkers,
      {
        workerId: activeUser.id,
        workerName: activeUser.name,
        workerPhone: activeUser.phone,
        village: activeUser.village,
        acceptedAt: getTodayIso(),
      },
    ];
    const nextStatus: 'open' | 'filled' =
      nextAccepted.length >= job.workersNeeded ? 'filled' : 'open';

    setStore((prev) => ({
      ...prev,
      jobs: prev.jobs.map((j) =>
        j.id === job.id ? { ...j, acceptedWorkers: nextAccepted, status: nextStatus } : j
      ),
    }));
    if (user && profileReady) {
      void updateSevaJobStatusCloud(user.uid, job.id, nextAccepted, nextStatus);
    }
    playStudyChime();
    showToast(
      isOr
        ? `"${job.taskType}" କାମ ଗ୍ରହଣ ହେଲା! ଏବେ ଚାଷୀଙ୍କୁ କଲ୍ କରିପାରିବେ।`
        : `Accepted "${job.taskType}"! You can now contact ${job.employerName} directly.`
    );
  };

  const handleCompleteJob = (job: LaborJob) => {
    setStore((prev) => ({
      ...prev,
      jobs: prev.jobs.map((j) => (j.id === job.id ? { ...j, status: 'completed' } : j)),
    }));
    if (user && profileReady) {
      void updateSevaJobStatusCloud(user.uid, job.id, job.acceptedWorkers, 'completed');
    }
    showToast(
      isOr
        ? 'କାମ ସମ୍ପୂର୍ଣ୍ଣ ହେଲା! ଦୟାକରି ପାରସ୍ପରିକ ରେଟିଂ ଦିଅନ୍ତୁ।'
        : 'Job marked completed! Please submit a mutual community rating.'
    );
    // Open rating modal immediately for the counterpart
    if (job.employerId === activeUser.id && job.acceptedWorkers.length > 0) {
      const target = job.acceptedWorkers[0];
      setRatingTarget({
        key: `job_${job.id}_${target.workerId}`,
        engagementType: 'job',
        engagementId: job.id,
        engagementTitle: job.taskType,
        engagementDate: job.workDate,
        targetUserId: target.workerId,
        targetUserName: target.workerName,
        targetRole: 'laborer',
      });
    } else if (job.employerId !== activeUser.id) {
      setRatingTarget({
        key: `job_${job.id}_${job.employerId}`,
        engagementType: 'job',
        engagementId: job.id,
        engagementTitle: job.taskType,
        engagementDate: job.workDate,
        targetUserId: job.employerId,
        targetUserName: job.employerName,
        targetRole: 'farmer',
      });
    }
  };

  const handlePostAvailability = (data: {
    primarySkill: string;
    teamSize: number;
    expectedWage: number;
    availableFrom: string;
    availableTo: string;
    village: string;
    latitude: number;
    longitude: number;
    operatingRadiusKm: number;
    note: string;
  }) => {
    const newAvail: WorkerAvailability = {
      id: createRojgarId('avail'),
      workerId: activeUser.id,
      workerName: activeUser.name,
      workerPhone: activeUser.phone,
      village: data.village,
      latitude: data.latitude,
      longitude: data.longitude,
      operatingRadiusKm: data.operatingRadiusKm,
      primarySkill: data.primarySkill,
      teamSize: data.teamSize,
      expectedWage: data.expectedWage,
      availableFrom: data.availableFrom,
      availableTo: data.availableTo,
      isAvailableNow: true,
      note: data.note,
      createdAt: getTodayIso(),
    };
    setStore((prev) => ({
      ...prev,
      workerAvailabilities: [newAvail, ...prev.workerAvailabilities],
    }));
    if (user && profileReady) void createSevaAvailabilityCloud(user.uid, newAvail);
    playStudyChime();
    showToast(
      isOr
        ? `ଆପଣଙ୍କ ଉପଲବ୍ଧତା ${data.operatingRadiusKm} କି.ମି. ପରିସରରେ ପ୍ରକାଶିତ ହେଲା!`
        : `Availability broadcast within ${data.operatingRadiusKm} km!`
    );
  };

  const handleToggleAvailability = (avail: WorkerAvailability) => {
    const nextState = !avail.isAvailableNow;
    setStore((prev) => ({
      ...prev,
      workerAvailabilities: prev.workerAvailabilities.map((a) =>
        a.id === avail.id ? { ...a, isAvailableNow: nextState } : a
      ),
    }));
    if (user && profileReady) {
      void toggleSevaAvailabilityCloud(user.uid, avail.id, nextState);
    }
  };

  const handlePostMachine = (data: {
    category: MachineryCategory;
    title: string;
    hourlyRate: number;
    dailyRate: number;
    specs: string;
    village: string;
    latitude: number;
    longitude: number;
    operatingRadiusKm: number;
    imageUrl: string;
  }) => {
    const newMachine: MachineryListing = {
      id: createRojgarId('eq'),
      ownerId: activeUser.id,
      ownerName: activeUser.name,
      ownerPhone: activeUser.phone,
      village: data.village,
      latitude: data.latitude,
      longitude: data.longitude,
      operatingRadiusKm: data.operatingRadiusKm,
      category: data.category,
      title: data.title,
      specs: data.specs,
      hourlyRate: data.hourlyRate,
      dailyRate: data.dailyRate,
      imageUrl: data.imageUrl || EQUIPMENT_FALLBACK_IMAGES[data.category],
      availableFrom: getTodayIso(),
      availableTo: addDaysIso(14),
      blockedDates: [],
      available: true,
      createdAt: getTodayIso(),
    };
    setStore((prev) => ({ ...prev, machinery: [newMachine, ...prev.machinery] }));
    if (user && profileReady) void createSevaMachineryCloud(user.uid, newMachine);
    playStudyChime();
    showToast(
      isOr
        ? `"${newMachine.title}" ${data.operatingRadiusKm} କି.ମି. ପରିସରରେ ଯୋଡ଼ାଗଲା!`
        : `"${newMachine.title}" listed for rent within ${data.operatingRadiusKm} km!`
    );
    setActiveSection('bazaar');
  };

  const handleToggleBlockedDate = (listingId: string, dateIso: string) => {
    const target = store.machinery.find((m) => m.id === listingId);
    if (!target) return;
    const exists = target.blockedDates.includes(dateIso);
    const nextBlocked = exists
      ? target.blockedDates.filter((d) => d !== dateIso)
      : [...target.blockedDates, dateIso];
    setStore((prev) => ({
      ...prev,
      machinery: prev.machinery.map((m) =>
        m.id === listingId ? { ...m, blockedDates: nextBlocked } : m
      ),
    }));
    if (user && profileReady) {
      void updateSevaMachineryBlockedDatesCloud(user.uid, listingId, nextBlocked, target.available);
    }
  };

  const handleConfirmEquipmentBooking = (payload: {
    listing: MachineryListing;
    bookingDate: string;
    rateMode: 'hourly' | 'daily';
    units: number;
    notes: string;
  }): MachineryBooking => {
    const unitRate =
      payload.rateMode === 'hourly' ? payload.listing.hourlyRate : payload.listing.dailyRate;
    const created: MachineryBooking = {
      id: createRojgarId('bk'),
      bookingCode: `BZ-${Math.floor(1000 + Math.random() * 9000)}`,
      listingId: payload.listing.id,
      listingTitle: payload.listing.title,
      category: payload.listing.category,
      ownerId: payload.listing.ownerId,
      ownerName: payload.listing.ownerName,
      ownerPhone: payload.listing.ownerPhone,
      farmerId: activeUser.id,
      farmerName: activeUser.name,
      farmerPhone: activeUser.phone,
      village: activeUser.village,
      bookingDate: payload.bookingDate,
      rateMode: payload.rateMode,
      units: payload.units,
      unitRate,
      totalCost: unitRate * payload.units,
      status: 'confirmed',
      notes: payload.notes.trim() || `${payload.listing.village} → ${activeUser.village}`,
      createdAt: getTodayIso(),
    };
    setStore((prev) => ({ ...prev, bookings: [created, ...prev.bookings] }));
    if (user && profileReady) void createSevaBookingCloud(user.uid, created);
    playStudyChime();
    return created;
  };

  const handleCompleteBooking = (bk: MachineryBooking) => {
    setStore((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) => (b.id === bk.id ? { ...b, status: 'completed' } : b)),
    }));
    if (user && profileReady) {
      void updateSevaBookingStatusCloud(user.uid, bk.id, 'completed');
    }
    showToast(
      isOr
        ? 'ଭଡ଼ା ସମ୍ପୂର୍ଣ୍ଣ ହେଲା! ଦୟାକରି ପାରସ୍ପରିକ ରେଟିଂ ଦିଅନ୍ତୁ।'
        : 'Rental marked completed! Please submit a mutual community rating.'
    );
    const isFarmer = bk.farmerId === activeUser.id;
    setRatingTarget({
      key: `rental_${bk.id}_${isFarmer ? bk.ownerId : bk.farmerId}`,
      engagementType: 'rental',
      engagementId: bk.id,
      engagementTitle: bk.listingTitle,
      engagementDate: bk.bookingDate,
      targetUserId: isFarmer ? bk.ownerId : bk.farmerId,
      targetUserName: isFarmer ? bk.ownerName : bk.farmerName,
      targetRole: isFarmer ? 'equipment_owner' : 'farmer',
    });
  };

  const handleSubmitRating = (payload: { rating: number; tags: string[]; comment: string }) => {
    if (!ratingTarget) return;
    const newReview: TrustReview = {
      id: createRojgarId('rev'),
      engagementType: ratingTarget.engagementType,
      engagementId: ratingTarget.engagementId,
      engagementTitle: ratingTarget.engagementTitle,
      fromUserId: activeUser.id,
      fromUserName: activeUser.name,
      fromRole: activeUser.role,
      toUserId: ratingTarget.targetUserId,
      toUserName: ratingTarget.targetUserName,
      toRole: ratingTarget.targetRole,
      rating: payload.rating,
      tags: payload.tags,
      comment: payload.comment,
      createdAt: getTodayIso(),
    };
    setStore((prev) => ({ ...prev, reviews: [newReview, ...prev.reviews] }));
    if (user && profileReady) void createSevaReviewCloud(user.uid, newReview);
    playStudyChime();
    showToast(
      isOr
        ? `${ratingTarget.targetUserName} ଙ୍କ ପାଇଁ ★ ${payload.rating} ରେଟିଂ ସେଭ୍ ହେଲା!`
        : `Verified ★ ${payload.rating} rating submitted for ${ratingTarget.targetUserName}!`
    );
    setRatingTarget(null);
  };

  return (
    <div className="space-y-5">
      {/* Live Feedback Toast */}
      {toastMsg && (
        <div
          role="status"
          className="rounded-2xl bg-emerald-900 text-white px-4 py-3 text-sm font-bold shadow-lg flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-300" />
            <span>{toastMsg}</span>
          </span>
        </div>
      )}

      {/* REGISTRATION PROMPT BANNER (if user dismissed onboarding without registering) */}
      {!store.hasCompletedRegistration && (
        <section className="rounded-3xl bg-gradient-to-br from-emerald-900 to-slate-900 text-white p-5 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
              {isOr ? 'ଭୂମିକା ପଞ୍ଜୀକରଣ ଆବଶ୍ୟକ' : 'Role-Based Geo-Network'}
            </p>
            <h2 className="text-lg font-extrabold tracking-tight">
              {isOr
                ? 'ଚାଷୀ, ଶ୍ରମିକ କିମ୍ବା ଯନ୍ତ୍ର ମାଲିକ ଭାବେ ପଞ୍ଜୀକରଣ କରନ୍ତୁ'
                : 'Register as a Farmer, Laborer, or Equipment Owner'}
            </h2>
            <p className="text-xs text-emerald-100/90 max-w-xl">
              {isOr
                ? 'ଆପଣଙ୍କ ଗ୍ରାମ, GPS ଓ କାର୍ଯ୍ୟ ପରିସର ସେଟ୍ କରି ନିକଟସ୍ଥ କାମ ଓ ଯନ୍ତ୍ରପାତି ତୁରନ୍ତ ପାଆନ୍ତୁ।'
                : 'Set your exact village, GPS coordinates, and operational radius to unlock prioritized local matching.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setOnboardingMode('register');
              setOnboardingOpen(true);
            }}
            className="app-tactile inline-flex items-center justify-center gap-2 rounded-2xl bg-white text-emerald-950 hover:bg-emerald-50 px-5 py-3 text-sm font-extrabold cursor-pointer min-h-[48px] shrink-0"
          >
            <UserPlus className="w-4 h-4" />
            <span>{isOr ? 'ଏବେ ପଞ୍ଜୀକରଣ କରନ୍ତୁ' : 'Register Now'}</span>
          </button>
        </section>
      )}

      {/* ACTIVE PROFILE & GEO-FENCE CONTROL HEADER */}
      <section className="rounded-3xl bg-white border border-slate-200/90 shadow-xs p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* Active Member Identity */}
          <div className="flex items-start gap-3.5 min-w-0">
            <span
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 text-white shadow-sm ${
                activeUser.role === 'farmer'
                  ? 'bg-emerald-900'
                  : activeUser.role === 'laborer'
                  ? 'bg-amber-800'
                  : 'bg-slate-900'
              }`}
            >
              {activeUser.role === 'farmer' ? (
                <Sprout className="w-6 h-6" />
              ) : activeUser.role === 'laborer' ? (
                <HardHat className="w-6 h-6" />
              ) : (
                <Tractor className="w-6 h-6" />
              )}
            </span>

            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-extrabold text-slate-950 truncate">
                  {activeUser.name}
                </h2>
                {activeUser.verified && (
                  <ShieldCheck
                    className="w-4 h-4 text-emerald-700 shrink-0"
                    aria-label="Verified Member"
                  />
                )}
              </div>
              <p className="text-xs font-bold text-slate-600 font-mono-tabular">
                {getRoleLabel(activeUser.role, lang)} · {activeUser.village} ·{' '}
                {activeUser.operatingRadiusKm} km {isOr ? 'ପରିସର' : 'radius'}
              </p>
              <p className="text-xs font-semibold text-slate-500 font-mono-tabular flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span>
                  {activeUserTrust.reviewCount > 0
                    ? `★ ${activeUserTrust.averageRating} (${activeUserTrust.reviewCount} ${
                        isOr ? 'ରେଟିଂ' : 'reviews'
                      })`
                    : isOr
                    ? 'ନୂତନ ସଦସ୍ୟ'
                    : 'New Member'}
                </span>
                <span>·</span>
                <span>{activeUser.phone}</span>
                {user && (
                  <>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 text-emerald-800 font-bold">
                      <Cloud className="w-3.5 h-3.5" />
                      {isOr ? 'କ୍ଲାଉଡ୍ ସିଙ୍କ୍' : 'Cloud Synced'}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>

          {/* Profile & Role Management Actions */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <ReadAloudButton
              lang={lang}
              text={
                isOr
                  ? `ସେବା ଓ ବଜାର। ସକ୍ରିୟ ପ୍ରୋଫାଇଲ୍ ${activeUser.name}, ଗ୍ରାମ ${activeUser.village}, କାର୍ଯ୍ୟ ପରିସର ${activeUser.operatingRadiusKm} କିଲୋମିଟର।`
                  : `Seva and Bazaar agricultural network. Active profile ${activeUser.name} in ${activeUser.village} with ${activeUser.operatingRadiusKm} kilometer operational radius.`
              }
            />
            <button
              type="button"
              onClick={() => {
                setOnboardingMode('edit');
                setOnboardingOpen(true);
              }}
              className="app-tactile inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 px-3.5 py-2.5 text-xs font-extrabold cursor-pointer min-h-[42px]"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{isOr ? 'ପ୍ରୋଫାଇଲ୍ / ଭୂମିକା' : 'Profile & Role'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOnboardingMode('register');
                setOnboardingOpen(true);
              }}
              className="app-tactile inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-3.5 py-2.5 text-xs font-extrabold cursor-pointer min-h-[42px]"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{isOr ? 'ନୂଆ ପଞ୍ଜୀକରଣ' : 'Register'}</span>
            </button>
          </div>
        </div>

        {/* GEO-FENCE RADIUS & LIVE GPS BAR */}
        <div className="pt-3.5 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-extrabold text-slate-700 inline-flex items-center gap-1.5 mr-1">
              <MapPin className="w-4 h-4 text-emerald-800" />
              <span>{isOr ? 'ଜିଓ-ଫେନ୍ସ ପରିସର:' : 'Geo-Fence Radius:'}</span>
            </span>
            {OPERATING_RADIUS_OPTIONS.map((km) => (
              <button
                key={km}
                type="button"
                onClick={() => handleQuickRadiusChange(km)}
                className={`app-tactile px-2.5 py-1.5 rounded-xl border text-xs font-extrabold font-mono-tabular cursor-pointer min-h-[36px] ${
                  activeUser.operatingRadiusKm === km
                    ? 'bg-emerald-900 text-white border-emerald-950'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-emerald-600'
                }`}
              >
                {km} km
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setStrictRadiusOnly((v) => !v)}
              className={`app-tactile px-3 py-1.5 rounded-xl border text-xs font-extrabold cursor-pointer min-h-[38px] ${
                strictRadiusOnly
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:border-slate-500'
              }`}
            >
              {strictRadiusOnly
                ? isOr
                  ? `କେବଳ ${activeUser.operatingRadiusKm} କି.ମି. ଭିତରେ`
                  : `Within ${activeUser.operatingRadiusKm} km Only`
                : isOr
                ? 'ସବୁ ନିକଟସ୍ଥ (ଦୂରତା ଅନୁସାରେ)'
                : 'All Nearby (Prioritized)'}
            </button>

            <button
              type="button"
              disabled={gpsRefreshing}
              onClick={handleRefreshLiveGps}
              className="app-tactile inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 px-3 py-1.5 text-xs font-extrabold cursor-pointer min-h-[38px]"
            >
              {gpsRefreshing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Compass className="w-3.5 h-3.5" />
              )}
              <span>{isOr ? 'GPS ରିଫ୍ରେସ୍' : 'Live GPS'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* PRIMARY ECOSYSTEM NAVIGATION TABS: SEVA | BAZAAR | COMMUNITY TRUST */}
      <nav
        aria-label={isOr ? 'ସେବା ଓ ବଜାର ବିଭାଗ' : 'Seva and Bazaar sections'}
        className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-100 p-1.5 border border-slate-200/80"
      >
        <button
          type="button"
          onClick={() => setActiveSection('seva')}
          className={`app-tactile rounded-xl px-3 py-3 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer min-h-[48px] transition-colors ${
            activeSection === 'seva'
              ? 'bg-emerald-900 text-white shadow-sm'
              : 'text-slate-700 hover:bg-white/70'
          }`}
        >
          <Users className="w-4 h-4 shrink-0" />
          <span className="truncate">{isOr ? 'ସେବା (ଶ୍ରମିକ)' : 'Seva (Labor)'}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('bazaar')}
          className={`app-tactile rounded-xl px-3 py-3 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer min-h-[48px] transition-colors ${
            activeSection === 'bazaar'
              ? 'bg-emerald-900 text-white shadow-sm'
              : 'text-slate-700 hover:bg-white/70'
          }`}
        >
          <Tractor className="w-4 h-4 shrink-0" />
          <span className="truncate">{isOr ? 'ବଜାର (ଯନ୍ତ୍ରପାତି)' : 'Bazaar (Rentals)'}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('trust')}
          className={`app-tactile rounded-xl px-3 py-3 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer min-h-[48px] transition-colors ${
            activeSection === 'trust'
              ? 'bg-emerald-900 text-white shadow-sm'
              : 'text-slate-700 hover:bg-white/70'
          }`}
        >
          <Award className="w-4 h-4 shrink-0" />
          <span className="truncate">
            {isOr ? 'ବିଶ୍ୱାସ' : 'Trust'}
            {pendingRatings.length > 0 ? ` (${pendingRatings.length})` : ''}
          </span>
        </button>
      </nav>

      {/* ===================================================================== */}
      {/* SECTION 1: SEVA (GEO-FENCED LABOR & FARM JOBS)                        */}
      {/* ===================================================================== */}
      {activeSection === 'seva' && (
        <div className="space-y-4">
          {/* Sub-navigation & Role-Contextual Primary Post Button */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSevaSubView('nearby_laborers')}
                className={`app-tactile rounded-xl border px-3.5 py-2 text-xs font-extrabold cursor-pointer min-h-[42px] ${
                  sevaSubView === 'nearby_laborers'
                    ? 'bg-slate-950 text-white border-slate-950'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-600'
                }`}
              >
                {isOr ? 'ନିକଟସ୍ଥ ଶ୍ରମିକ' : 'Nearby Laborers'} ({geoRankedLaborers.length})
              </button>

              <button
                type="button"
                onClick={() => setSevaSubView('job_feed')}
                className={`app-tactile rounded-xl border px-3.5 py-2 text-xs font-extrabold cursor-pointer min-h-[42px] ${
                  sevaSubView === 'job_feed'
                    ? 'bg-slate-950 text-white border-slate-950'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-600'
                }`}
              >
                {isOr ? 'ଲାଇଭ୍ କାମ ଫିଡ୍' : 'Live Job Feed'} ({geoRankedJobs.length})
              </button>

              <button
                type="button"
                onClick={() => setSevaSubView('my_activity')}
                className={`app-tactile rounded-xl border px-3.5 py-2 text-xs font-extrabold cursor-pointer min-h-[42px] ${
                  sevaSubView === 'my_activity'
                    ? 'bg-slate-950 text-white border-slate-950'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-600'
                }`}
              >
                {isOr ? 'ମୋର କାମ' : 'My Engagements'} ({myActivityJobs.length})
              </button>
            </div>

            <div className="flex items-center gap-2">
              {activeUser.role === 'laborer' ? (
                <button
                  type="button"
                  onClick={() => setQuickPostMode('availability')}
                  className="app-tactile inline-flex items-center gap-1.5 rounded-xl bg-amber-800 hover:bg-amber-900 text-white px-4 py-2.5 text-xs font-extrabold shadow-sm cursor-pointer min-h-[44px]"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isOr ? 'ଉପଲବ୍ଧତା ଜଣାନ୍ତୁ' : 'Post Availability'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setQuickPostMode('job')}
                  className="app-tactile inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-4 py-2.5 text-xs font-extrabold shadow-sm cursor-pointer min-h-[44px]"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isOr ? 'ଶ୍ରମିକ ଆବଶ୍ୟକ ପୋଷ୍ଟ' : 'Post Farm Job'}</span>
                </button>
              )}
            </div>
          </div>

          {/* VIEW A: NEARBY LABORERS DIRECTORY (For Farmers to Browse, Distance-Check & Direct Hire) */}
          {sevaSubView === 'nearby_laborers' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {geoRankedLaborers.length === 0 ? (
                <div className="md:col-span-2 rounded-3xl bg-white border border-slate-200 p-8 text-center space-y-2">
                  <p className="text-base font-extrabold text-slate-900">
                    {isOr
                      ? `${activeUser.operatingRadiusKm} କି.ମି. ଭିତରେ କୌଣସି ଶ୍ରମିକ ମିଳିଲେ ନାହିଁ`
                      : `No laborers found within ${activeUser.operatingRadiusKm} km`}
                  </p>
                  <p className="text-xs font-medium text-slate-600">
                    {isOr
                      ? 'ଉପରେ ଥିବା ପରିସର (Radius) ବଢ଼ାନ୍ତୁ କିମ୍ବା "ସବୁ ନିକଟସ୍ଥ" ଦେଖନ୍ତୁ।'
                      : 'Increase your operational radius above or toggle "All Nearby (Prioritized)".'}
                  </p>
                </div>
              ) : (
                geoRankedLaborers.map(({ avail, distKm, withinMatch, rating }) => (
                  <article
                    key={avail.id}
                    className="rounded-3xl bg-white border border-slate-200/90 shadow-xs p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h3 className="text-base font-extrabold text-slate-950 truncate">
                              {avail.workerName}
                            </h3>
                            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                          </div>
                          <p className="text-xs font-bold text-slate-600 font-mono-tabular mt-0.5">
                            {avail.village} ·{' '}
                            <span
                              className={
                                withinMatch ? 'text-emerald-800 font-extrabold' : 'text-slate-600'
                              }
                            >
                              {distKm} km {isOr ? 'ଦୂରରେ' : 'away'}
                            </span>{' '}
                            · {withinMatch ? (isOr ? 'ପରିସର ଭିତରେ' : 'In Radius') : isOr ? 'ପରିସର ବାହାରେ' : 'Extended'}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="text-lg font-extrabold text-emerald-900 font-mono-tabular leading-none">
                            ₹{avail.expectedWage}
                          </p>
                          <p className="text-[11px] font-bold text-slate-500 mt-0.5">
                            {isOr ? 'ପ୍ରତି ଦିନ' : 'per day'}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <p className="text-sm font-extrabold text-slate-900">
                          {avail.primarySkill}
                        </p>
                        <p className="text-xs font-medium text-slate-600 leading-relaxed">
                          {avail.note}
                        </p>
                      </div>

                      <p className="text-xs font-bold text-slate-600 font-mono-tabular pt-2 border-t border-slate-100">
                        {isOr ? 'ଦଳ' : 'Team'}: {avail.teamSize}{' '}
                        {isOr ? 'ଜଣ' : avail.teamSize === 1 ? 'worker' : 'workers'} ·{' '}
                        {rating.reviewCount > 0
                          ? `★ ${rating.averageRating} (${rating.reviewCount})`
                          : isOr
                          ? 'ନୂତନ ଶ୍ରମିକ'
                          : 'New Profile'}{' '}
                        · {avail.isAvailableNow ? (isOr ? 'ଏବେ ଉପଲବ୍ଧ' : 'Available Now') : isOr ? 'ବ୍ୟସ୍ତ' : 'Busy'}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleDirectHireLaborer(avail)}
                        className="app-tactile inline-flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-800 hover:bg-emerald-900 text-white px-3.5 py-3 text-xs sm:text-sm font-extrabold cursor-pointer min-h-[46px]"
                      >
                        <UserCheck className="w-4 h-4 shrink-0" />
                        <span>{isOr ? 'ସିଧା ବୁକ୍ କରନ୍ତୁ' : 'Direct Hire'}</span>
                      </button>

                      <a
                        href={`tel:${avail.workerPhone.replace(/[^0-9+]/g, '')}`}
                        className="app-tactile inline-flex items-center justify-center gap-1.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-3 text-xs sm:text-sm font-extrabold min-h-[46px]"
                      >
                        <Phone className="w-4 h-4 shrink-0" />
                        <span>{isOr ? 'କଲ୍ କରନ୍ତୁ' : 'Call Direct'}</span>
                      </a>
                    </div>
                  </article>
                ))
              )}
            </div>
          )}

          {/* VIEW B: LIVE GEO-FENCED JOB FEED (One-Tap 'Accept Job' for Laborers) */}
          {sevaSubView === 'job_feed' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {geoRankedJobs.length === 0 ? (
                <div className="md:col-span-2 rounded-3xl bg-white border border-slate-200 p-8 text-center space-y-2">
                  <p className="text-base font-extrabold text-slate-900">
                    {isOr
                      ? `${activeUser.operatingRadiusKm} କି.ମି. ଭିତରେ କୌଣସି ଖୋଲା କାମ ନାହିଁ`
                      : `No open farm jobs within ${activeUser.operatingRadiusKm} km`}
                  </p>
                  <p className="text-xs font-medium text-slate-600">
                    {isOr
                      ? 'ପରିସର ବଢ଼ାନ୍ତୁ କିମ୍ବା ନୂଆ କାମ ପୋଷ୍ଟ କରନ୍ତୁ।'
                      : 'Expand your geo-fence radius above or post a new farm job.'}
                  </p>
                </div>
              ) : (
                geoRankedJobs.map(({ job, distKm, withinMatch, employerRating }) => {
                  const isMine = job.employerId === activeUser.id;
                  const alreadyAccepted = job.acceptedWorkers.some(
                    (aw) => aw.workerId === activeUser.id
                  );
                  const slotsLeft = Math.max(0, job.workersNeeded - job.acceptedWorkers.length);

                  return (
                    <article
                      key={job.id}
                      className="rounded-3xl bg-white border border-slate-200/90 shadow-xs p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="text-base font-extrabold text-slate-950 leading-snug">
                              {job.taskType}
                            </h3>
                            <p className="text-xs font-bold text-slate-600 font-mono-tabular mt-0.5">
                              {job.employerName} · {job.village} ·{' '}
                              <span
                                className={
                                  withinMatch ? 'text-emerald-800 font-extrabold' : 'text-slate-600'
                                }
                              >
                                {distKm} km
                              </span>
                            </p>
                          </div>

                          <div className="text-right shrink-0">
                            <p className="text-lg font-extrabold text-emerald-900 font-mono-tabular leading-none">
                              ₹{job.dailyWage}
                            </p>
                            <p className="text-[11px] font-bold text-slate-500 mt-0.5">
                              {isOr ? 'ପ୍ରତି ଦିନ' : 'per day'}
                            </p>
                          </div>
                        </div>

                        <p className="text-xs font-medium text-slate-600 leading-relaxed">
                          {job.description}
                        </p>

                        <p className="text-xs font-bold text-slate-600 font-mono-tabular pt-2 border-t border-slate-100">
                          {isOr ? 'ତାରିଖ' : 'Date'}: {job.workDate} ·{' '}
                          {isOr ? 'ଖାଲି ସ୍ଥାନ' : 'Slots'}: {slotsLeft}/{job.workersNeeded} ·{' '}
                          {employerRating.reviewCount > 0
                            ? `★ ${employerRating.averageRating}`
                            : isOr
                            ? 'ଯାଞ୍ଚ ଚାଷୀ'
                            : 'Verified'}{' '}
                          · {withinMatch ? (isOr ? 'ଜିଓ-ମ୍ୟାଚ୍' : 'In Radius') : `${job.operatingRadiusKm} km`}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        {isMine ? (
                          <button
                            type="button"
                            onClick={() => handleCompleteJob(job)}
                            className="col-span-2 app-tactile inline-flex items-center justify-center gap-1.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-3 text-xs sm:text-sm font-extrabold cursor-pointer min-h-[46px]"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>{isOr ? 'କାମ ସମ୍ପୂର୍ଣ୍ଣ ଚିହ୍ନିତ କରନ୍ତୁ' : 'Mark Job Completed'}</span>
                          </button>
                        ) : alreadyAccepted ? (
                          <>
                            <span className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 px-3 py-3 text-xs font-extrabold min-h-[46px]">
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span>{isOr ? 'ଗ୍ରହଣ ହେଲା' : 'Job Accepted'}</span>
                            </span>
                            <a
                              href={`tel:${job.employerPhone.replace(/[^0-9+]/g, '')}`}
                              className="app-tactile inline-flex items-center justify-center gap-1.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white px-3 py-3 text-xs font-extrabold min-h-[46px]"
                            >
                              <Phone className="w-4 h-4 shrink-0" />
                              <span>{isOr ? 'ଚାଷୀଙ୍କୁ କଲ୍' : 'Call Farmer'}</span>
                            </a>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={slotsLeft === 0}
                              onClick={() => handleAcceptJob(job)}
                              className="app-tactile inline-flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white px-3.5 py-3 text-xs sm:text-sm font-extrabold cursor-pointer min-h-[46px]"
                            >
                              <Briefcase className="w-4 h-4 shrink-0" />
                              <span>
                                {slotsLeft === 0
                                  ? isOr
                                    ? 'ପୂର୍ଣ୍ଣ'
                                    : 'Filled'
                                  : isOr
                                  ? 'କାମ ଗ୍ରହଣ କରନ୍ତୁ'
                                  : 'Accept Job'}
                              </span>
                            </button>
                            <a
                              href={`tel:${job.employerPhone.replace(/[^0-9+]/g, '')}`}
                              className="app-tactile inline-flex items-center justify-center gap-1.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-900 px-3.5 py-3 text-xs sm:text-sm font-extrabold min-h-[46px]"
                            >
                              <Phone className="w-4 h-4 shrink-0" />
                              <span>{isOr ? 'କଲ୍' : 'Call'}</span>
                            </a>
                          </>
                        )}
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          )}

          {/* VIEW C: MY ENGAGEMENTS & AVAILABILITY */}
          {sevaSubView === 'my_activity' && (
            <div className="space-y-4">
              {activeUser.role === 'laborer' && myAvailabilities.length > 0 && (
                <div className="rounded-3xl bg-white border border-slate-200 p-4 sm:p-5 space-y-3">
                  <h3 className="text-sm font-extrabold text-slate-950">
                    {isOr ? 'ମୋର ଉପଲବ୍ଧତା କାର୍ଡ' : 'My Live Availability Cards'}
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {myAvailabilities.map((a) => (
                      <div
                        key={a.id}
                        className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-slate-950 truncate">
                            {a.primarySkill}
                          </p>
                          <p className="text-xs font-semibold text-slate-600 font-mono-tabular">
                            ₹{a.expectedWage}/day · {a.operatingRadiusKm} km · {a.availableFrom} →{' '}
                            {a.availableTo}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleAvailability(a)}
                          className={`app-tactile rounded-xl px-3 py-2 text-xs font-extrabold cursor-pointer min-h-[40px] shrink-0 ${
                            a.isAvailableNow
                              ? 'bg-emerald-800 text-white'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {a.isAvailableNow
                            ? isOr
                              ? 'ଉପଲବ୍ଧ'
                              : 'Available'
                            : isOr
                            ? 'ବନ୍ଦ'
                            : 'Paused'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {myActivityJobs.length === 0 ? (
                  <div className="md:col-span-2 rounded-3xl bg-white border border-slate-200 p-8 text-center space-y-2">
                    <p className="text-base font-extrabold text-slate-900">
                      {isOr ? 'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ସକ୍ରିୟ କାମ ନାହିଁ' : 'No active jobs yet'}
                    </p>
                    <p className="text-xs font-medium text-slate-600">
                      {isOr
                        ? 'ନିକଟସ୍ଥ ଶ୍ରମିକଙ୍କୁ ସିଧା ବୁକ୍ କରନ୍ତୁ କିମ୍ବା କାମ ଗ୍ରହଣ କରନ୍ତୁ।'
                        : 'Hire a nearby laborer directly, post a farm job, or accept an open job.'}
                    </p>
                  </div>
                ) : (
                  myActivityJobs.map((job) => (
                    <article
                      key={job.id}
                      className="rounded-3xl bg-white border border-slate-200 p-5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-base font-extrabold text-slate-950 truncate">
                            {job.taskType}
                          </h3>
                          <p className="text-xs font-bold text-slate-600 font-mono-tabular">
                            {job.workDate} · {job.village} · ₹{job.dailyWage}/day
                          </p>
                        </div>
                        <span
                          className={`text-xs font-extrabold uppercase tracking-wide ${
                            job.status === 'completed'
                              ? 'text-emerald-800'
                              : job.status === 'filled'
                              ? 'text-amber-800'
                              : 'text-slate-700'
                          }`}
                        >
                          {job.status}
                        </span>
                      </div>

                      {job.acceptedWorkers.length > 0 && (
                        <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3 space-y-2">
                          <p className="text-[11px] font-extrabold uppercase tracking-wide text-slate-600">
                            {isOr ? 'ନିଯୁକ୍ତ ଶ୍ରମିକ' : 'Assigned Laborers'} (
                            {job.acceptedWorkers.length}/{job.workersNeeded})
                          </p>
                          {job.acceptedWorkers.map((aw) => (
                            <div
                              key={aw.workerId}
                              className="flex items-center justify-between gap-2 text-xs"
                            >
                              <span className="font-bold text-slate-900">
                                {aw.workerName} · {aw.village}
                              </span>
                              <a
                                href={`tel:${aw.workerPhone.replace(/[^0-9+]/g, '')}`}
                                className="inline-flex items-center gap-1 font-extrabold text-emerald-800 hover:underline"
                              >
                                <Phone className="w-3.5 h-3.5" />
                                <span>{isOr ? 'କଲ୍' : 'Call'}</span>
                              </a>
                            </div>
                          ))}
                        </div>
                      )}

                      {job.status !== 'completed' ? (
                        <button
                          type="button"
                          onClick={() => handleCompleteJob(job)}
                          className="app-tactile w-full inline-flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-800 hover:bg-emerald-900 text-white px-4 py-3 text-xs sm:text-sm font-extrabold cursor-pointer min-h-[46px]"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>
                            {isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ କରନ୍ତୁ ଓ ରେଟିଂ ଦିଅନ୍ତୁ' : 'Mark Completed & Rate'}
                          </span>
                        </button>
                      ) : (
                        <p className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>
                            {isOr
                              ? 'କାମ ସମ୍ପୂର୍ଣ୍ଣ ହୋଇଛି · ବିଶ୍ୱାସ ଟ୍ୟାବ୍‌ରେ ରେଟିଂ ଦେଖନ୍ତୁ'
                              : 'Work completed · Review tracked in Community Trust'}
                          </span>
                        </p>
                      )}
                    </article>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 2: BAZAAR (GEO-FENCED EQUIPMENT RENTAL MARKETPLACE)           */}
      {/* ===================================================================== */}
      {activeSection === 'bazaar' && (
        <div className="space-y-5">
          {/* Category Filter & List Machine CTA */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {EQUIP_FILTERS.map((f) => {
                const Icon = f.icon;
                const active = equipFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setEquipFilter(f.id)}
                    className={`app-tactile inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold cursor-pointer min-h-[42px] ${
                      active
                        ? 'bg-slate-950 text-white border-slate-950'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-600'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{isOr ? f.or : f.en}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setQuickPostMode('machine')}
              className="app-tactile inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-4 py-2.5 text-xs font-extrabold shadow-sm cursor-pointer min-h-[44px] shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{isOr ? 'ଯନ୍ତ୍ରପାତି ଭଡ଼ା ଯୋଡ଼ନ୍ତୁ' : 'List Equipment'}</span>
            </button>
          </div>

          {/* Geo-Ranked Equipment Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {geoRankedMachinery.length === 0 ? (
              <div className="md:col-span-2 rounded-3xl bg-white border border-slate-200 p-8 text-center space-y-2">
                <p className="text-base font-extrabold text-slate-900">
                  {isOr
                    ? `${activeUser.operatingRadiusKm} କି.ମି. ଭିତରେ କୌଣସି ଯନ୍ତ୍ର ମିଳିଲା ନାହିଁ`
                    : `No machinery found within ${activeUser.operatingRadiusKm} km`}
                </p>
                <p className="text-xs font-medium text-slate-600">
                  {isOr
                    ? 'ପରିସର ବଢ଼ାନ୍ତୁ କିମ୍ବା ନୂଆ ଯନ୍ତ୍ର ତାଲିକାଭୁକ୍ତ କରନ୍ତୁ।'
                    : 'Increase your operational radius above or list your equipment.'}
                </p>
              </div>
            ) : (
              geoRankedMachinery.map(({ listing, distKm, withinMatch, ownerRating }) => {
                const isMine = listing.ownerId === activeUser.id;
                const bookedDates = getEquipmentBookedDates(listing, store.bookings);
                const imgSrc =
                  listing.imageUrl || EQUIPMENT_FALLBACK_IMAGES[listing.category];

                return (
                  <article
                    key={listing.id}
                    className="rounded-3xl bg-white border border-slate-200/90 shadow-xs overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div className="relative h-44 bg-slate-100 overflow-hidden">
                        <img
                          src={imgSrc}
                          alt={listing.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent p-3.5 text-white flex items-end justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold text-emerald-300 font-mono-tabular">
                              {MACHINERY_CATEGORY_LABELS[listing.category][isOr ? 'or' : 'en']} ·{' '}
                              {distKm} km{' '}
                              {withinMatch ? (isOr ? '· ପରିସର ଭିତରେ' : '· In Radius') : ''}
                            </p>
                            <h3 className="text-base font-extrabold leading-tight truncate">
                              {listing.title}
                            </h3>
                          </div>
                        </div>
                      </div>

                      <div className="p-4 sm:p-5 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-xs font-bold text-slate-600 font-mono-tabular">
                            {listing.ownerName} · {listing.village} · {isOr ? 'ସେବା' : 'Up to'}{' '}
                            {listing.operatingRadiusKm} km
                            {ownerRating.reviewCount > 0
                              ? ` · ★ ${ownerRating.averageRating}`
                              : ''}
                          </p>
                        </div>

                        <p className="text-xs font-medium text-slate-600 leading-relaxed">
                          {listing.specs}
                        </p>

                        {/* Pricing Strip */}
                        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-50 border border-slate-200/80 p-3">
                          <div>
                            <p className="text-[11px] font-bold text-slate-500">
                              {isOr ? 'ଘଣ୍ଟା ପ୍ରତି' : 'Hourly Rate'}
                            </p>
                            <p className="text-lg font-extrabold text-emerald-900 font-mono-tabular">
                              ₹{listing.hourlyRate.toLocaleString('en-IN')}
                              <span className="text-xs font-semibold text-slate-500">/hr</span>
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] font-bold text-slate-500">
                              {isOr ? 'ପୂରା ଦିନ' : 'Full Day'}
                            </p>
                            <p className="text-lg font-extrabold text-slate-950 font-mono-tabular">
                              ₹{listing.dailyRate.toLocaleString('en-IN')}
                              <span className="text-xs font-semibold text-slate-500">/day</span>
                            </p>
                          </div>
                        </div>

                        {/* Live 7-Day Mini Calendar */}
                        <div className="grid grid-cols-7 gap-1">
                          {nextSevenDays.map((day) => {
                            const booked = bookedDates.has(day.iso);
                            return (
                              <div
                                key={day.iso}
                                className={`rounded-xl py-1.5 text-center border ${
                                  booked
                                    ? 'bg-rose-50 border-rose-200 text-rose-600'
                                    : 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                                }`}
                              >
                                <p className="text-[9px] font-bold opacity-75">{day.dayShort.slice(0, 3)}</p>
                                <p className="text-xs font-extrabold font-mono-tabular">
                                  {day.dayNum}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="px-4 sm:px-5 pb-4 sm:pb-5 grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setSelectedMachineId(listing.id)}
                        className="app-tactile inline-flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-800 hover:bg-emerald-900 text-white px-3.5 py-3 text-xs sm:text-sm font-extrabold cursor-pointer min-h-[46px]"
                      >
                        <Calendar className="w-4 h-4 shrink-0" />
                        <span>
                          {isMine
                            ? isOr
                              ? 'କ୍ୟାଲେଣ୍ଡର୍ ପରିଚାଳନା'
                              : 'Manage Dates'
                            : isOr
                            ? 'ତୁରନ୍ତ ବୁକ୍ କରନ୍ତୁ'
                            : 'Book Machine'}
                        </span>
                      </button>

                      <a
                        href={`tel:${listing.ownerPhone.replace(/[^0-9+]/g, '')}`}
                        className="app-tactile inline-flex items-center justify-center gap-1.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-3 text-xs sm:text-sm font-extrabold min-h-[46px]"
                      >
                        <Phone className="w-4 h-4 shrink-0" />
                        <span>{isOr ? 'ମାଲିକଙ୍କୁ କଲ୍' : 'Call Owner'}</span>
                      </a>
                    </div>
                  </article>
                );
              })
            )}
          </div>

          {/* Active & Completed Rental Bookings */}
          <section className="rounded-3xl bg-white border border-slate-200/90 p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-950">
              {isOr ? 'ମୋର ଯନ୍ତ୍ରପାତି ବୁକିଂ ତାଲିକା' : 'My Equipment Bookings'} ({myBookings.length})
            </h3>

            {myBookings.length === 0 ? (
              <p className="text-xs font-medium text-slate-600">
                {isOr
                  ? 'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ବୁକିଂ ନାହିଁ। ଉପର ତାଲିକାରୁ ଯନ୍ତ୍ର ବାଛି ବୁକ୍ କରନ୍ତୁ।'
                  : 'No bookings yet. Pick an available machine above to reserve directly.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {myBookings.map((bk) => (
                  <div
                    key={bk.id}
                    className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-emerald-900 font-mono-tabular">
                          {bk.bookingCode} · {bk.bookingDate}
                        </p>
                        <h4 className="text-sm font-extrabold text-slate-950 truncate">
                          {bk.listingTitle}
                        </h4>
                        <p className="text-xs font-semibold text-slate-600 font-mono-tabular">
                          {bk.farmerName} ↔ {bk.ownerName} · ₹{bk.totalCost.toLocaleString('en-IN')}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-extrabold uppercase ${
                          bk.status === 'completed' ? 'text-emerald-800' : 'text-amber-800'
                        }`}
                      >
                        {bk.status}
                      </span>
                    </div>

                    {bk.status === 'confirmed' && (
                      <button
                        type="button"
                        onClick={() => handleCompleteBooking(bk)}
                        className="app-tactile w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-3.5 py-2.5 text-xs font-extrabold cursor-pointer min-h-[42px]"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {isOr ? 'ଭଡ଼ା ସମ୍ପୂର୍ଣ୍ଣ ଓ ରେଟିଂ ଦିଅନ୍ତୁ' : 'Mark Completed & Rate'}
                        </span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 3: VERIFIED COMMUNITY TRUST SYSTEM                            */}
      {/* ===================================================================== */}
      {activeSection === 'trust' && (
        <div className="space-y-5">
          {/* Active Profile Trust Scoreboard */}
          <section className="rounded-3xl bg-white border border-slate-200/90 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-800">
                  {isOr ? 'ଯାଞ୍ଚ ଗୋଷ୍ଠୀ ବିଶ୍ୱାସ ସ୍କୋର' : 'Verified Community Trust Score'}
                </p>
                <h3 className="text-lg font-extrabold text-slate-950">
                  {activeUser.name} · {getRoleLabel(activeUser.role, lang)}
                </h3>
              </div>
              <ShieldCheck className="w-7 h-7 text-emerald-800" />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
                <p className="text-[11px] font-bold text-slate-500">
                  {isOr ? 'ହାରାହାରି ରେଟିଂ' : 'Average Rating'}
                </p>
                <p className="text-2xl font-extrabold text-amber-700 font-mono-tabular mt-0.5">
                  {activeUserTrust.reviewCount > 0 ? `★ ${activeUserTrust.averageRating}` : '—'}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
                <p className="text-[11px] font-bold text-slate-500">
                  {isOr ? 'ମୋଟ ସମୀକ୍ଷା' : 'Total Reviews'}
                </p>
                <p className="text-2xl font-extrabold text-slate-950 font-mono-tabular mt-0.5">
                  {activeUserTrust.reviewCount}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
                <p className="text-[11px] font-bold text-slate-500">
                  {isOr ? 'ପାରସ୍ପରିକ ଯାଞ୍ଚ' : 'Mutual Verified'}
                </p>
                <p className="text-2xl font-extrabold text-emerald-900 font-mono-tabular mt-0.5">
                  {activeUserTrust.mutuallyVerifiedCount}
                </p>
              </div>
            </div>
          </section>

          {/* Pending Mutual Ratings Action Queue */}
          <section className="rounded-3xl bg-white border border-slate-200/90 p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-950">
              {isOr ? 'ବକେୟା ପାରସ୍ପରିକ ରେଟିଂ' : 'Pending Mutual Ratings'} ({pendingRatings.length})
            </h3>
            {pendingRatings.length === 0 ? (
              <p className="text-xs font-medium text-slate-600">
                {isOr
                  ? 'ସମସ୍ତ ସମ୍ପୂର୍ଣ୍ଣ କାମ ଓ ଭଡ଼ାର ରେଟିଂ ଦିଆସରିଛି!'
                  : 'All caught up! Complete a farm job or equipment rental to submit a mutual rating.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {pendingRatings.map((item) => (
                  <div
                    key={item.key}
                    className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-slate-950 truncate">
                        {item.targetUserName}
                      </p>
                      <p className="text-xs font-semibold text-slate-700 truncate">
                        {getRoleLabel(item.targetRole, lang)} · {item.engagementTitle} ·{' '}
                        {item.engagementDate}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRatingTarget(item)}
                      className="app-tactile inline-flex items-center gap-1.5 rounded-xl bg-amber-800 hover:bg-amber-900 text-white px-3.5 py-2.5 text-xs font-extrabold cursor-pointer min-h-[42px] shrink-0"
                    >
                      <Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300" />
                      <span>{isOr ? 'ରେଟିଂ ଦିଅନ୍ତୁ' : 'Rate Now'}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Verified Mutual Community Reviews Ledger */}
          <section className="rounded-3xl bg-white border border-slate-200/90 p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-950">
              {isOr ? 'ଯାଞ୍ଚ ଗୋଷ୍ଠୀ ସମୀକ୍ଷା ତାଲିକା' : 'Verified Community Review Ledger'} (
              {store.reviews.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {store.reviews.map((rev) => (
                <article
                  key={rev.id}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-slate-950 truncate">
                        {rev.toUserName}
                      </p>
                      <p className="text-[11px] font-bold text-slate-600">
                        {isOr ? 'ସମୀକ୍ଷକ:' : 'By'} {rev.fromUserName} (
                        {getRoleLabel(rev.fromRole, lang)}) · {rev.engagementTitle}
                      </p>
                    </div>
                    <span className="text-sm font-extrabold text-amber-700 font-mono-tabular shrink-0">
                      ★ {rev.rating}.0
                    </span>
                  </div>
                  <p className="text-xs font-medium text-slate-700 leading-relaxed">
                    "{rev.comment}"
                  </p>
                  <p className="text-[11px] font-bold text-slate-500 font-mono-tabular">
                    {rev.tags.join(' · ')} · {rev.createdAt}
                  </p>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* MODALS & INTERACTIVE SHEETS */}
      <SevaOnboardingModal
        lang={lang}
        isOpen={onboardingOpen}
        mode={onboardingMode}
        activeUser={activeUser}
        profiles={store.profiles}
        onClose={() => setOnboardingOpen(false)}
        onSaveProfile={handleSaveProfile}
        onSwitchDemoProfile={handleSwitchDemoProfile}
      />

      <QuickPostSheet
        lang={lang}
        mode={quickPostMode}
        defaultVillage={activeUser.village}
        defaultLatitude={activeUser.latitude}
        defaultLongitude={activeUser.longitude}
        defaultRadiusKm={activeUser.operatingRadiusKm}
        onClose={() => setQuickPostMode(null)}
        onSubmitJob={handlePostJob}
        onSubmitAvailability={handlePostAvailability}
        onSubmitMachine={handlePostMachine}
      />

      <EquipmentBookingSheet
        lang={lang}
        listing={selectedMachineEntry?.listing ?? null}
        bookings={store.bookings}
        ownerRating={
          selectedMachineEntry?.ownerRating ?? { averageRating: 0, reviewCount: 0 }
        }
        distanceKm={selectedMachineEntry?.distKm}
        isOwnerView={selectedMachineEntry?.listing.ownerId === activeUser.id}
        onClose={() => setSelectedMachineId(null)}
        onToggleBlockedDate={handleToggleBlockedDate}
        onConfirmDirectBooking={handleConfirmEquipmentBooking}
      />

      <RatingModal
        lang={lang}
        pendingItem={ratingTarget}
        onClose={() => setRatingTarget(null)}
        onSubmit={handleSubmitRating}
      />
    </div>
  );
}
