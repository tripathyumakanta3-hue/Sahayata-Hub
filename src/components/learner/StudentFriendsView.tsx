import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Flame,
  Loader2,
  Search,
  Trophy,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import type { Language } from '../../types';
import { useAuthRbac } from '../../context/AuthRbacContext';
import { useStudentAuthUser } from '../../hooks/useStudentAuthUid';
import {
  addFriend,
  loadFriends,
  readCachedStudentProfile,
  recordDailyCheckIn,
  removeFriend,
  searchStudentsByUsername,
  type StudentFriendRecord,
  type StudentLeaderboardProfile,
} from '../../utils/studentArcadeService';

interface StudentFriendsViewProps {
  lang: Language;
}

export function StudentFriendsView({ lang }: StudentFriendsViewProps) {
  const isOr = lang === 'or';
  const { session, activeStudent } = useAuthRbac();
  const realAuth = useStudentAuthUser();
  const uid = realAuth.uid;

  const [myProfile, setMyProfile] = useState<StudentLeaderboardProfile | null>(() =>
    uid ? readCachedStudentProfile(uid) : null
  );
  const [friends, setFriends] = useState<StudentFriendRecord[]>([]);
  const [loadingFriends, setLoadingFriends] = useState(true);

  const [queryText, setQueryText] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<StudentLeaderboardProfile[] | null>(null);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const refreshFriends = useCallback(async () => {
    if (!uid) return;
    setLoadingFriends(true);
    try {
      const [checkIn, list] = await Promise.all([
        recordDailyCheckIn({
          uid,
          usernameRaw: realAuth.email || session?.email || session?.displayName || uid,
          displayName:
            activeStudent.fullName || realAuth.displayName || session?.displayName || 'Student',
          schoolId: session?.schoolId || activeStudent.schoolId || 'odisha-demo-school',
          grade: activeStudent.grade,
          section: activeStudent.section,
        }),
        loadFriends(uid),
      ]);
      setMyProfile(checkIn.profile);
      setFriends(list);
    } catch {
      setErrorMsg(
        isOr ? 'ସାଙ୍ଗମାନଙ୍କ ତାଲିକା ଲୋଡ୍ ହୋଇପାରିଲା ନାହିଁ।' : 'Could not load friends list.'
      );
    } finally {
      setLoadingFriends(false);
    }
  }, [activeStudent.fullName, activeStudent.grade, activeStudent.schoolId, activeStudent.section, isOr, realAuth.displayName, realAuth.email, session?.displayName, session?.email, session?.schoolId, uid]);

  useEffect(() => {
    void refreshFriends();
  }, [refreshFriends]);

  const friendUidSet = useMemo(() => new Set(friends.map((f) => f.friendUid)), [friends]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleaned = queryText.trim();
    if (!cleaned) {
      setSearchResults(null);
      return;
    }
    setSearching(true);
    try {
      const matches = await searchStudentsByUsername(cleaned);
      setSearchResults(matches.filter((m) => m.uid !== uid));
    } catch {
      setErrorMsg(
        isOr
          ? 'ୟୁଜରନେମ୍ ଖୋଜିବାରେ ସମସ୍ୟା ହେଲା।'
          : 'Could not search usernames right now. Please try again.'
      );
    } finally {
      setSearching(false);
    }
  };

  const handleAddFriend = async (target: StudentLeaderboardProfile) => {
    if (!uid) return;
    setBusyUid(target.uid);
    setErrorMsg(null);
    try {
      await addFriend(uid, target);
      setFriends((prev) =>
        prev.some((f) => f.friendUid === target.uid)
          ? prev
          : [
              ...prev,
              {
                uid,
                friendUid: target.uid,
                friendUsername: target.username,
                profile: target,
              },
            ]
      );
    } catch {
      setErrorMsg(isOr ? 'ସାଙ୍ଗ ଯୋଡାଯାଇପାରିଲା ନାହିଁ।' : 'Could not add friend.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleRemoveFriend = async (friendUid: string) => {
    if (!uid) return;
    setBusyUid(friendUid);
    setErrorMsg(null);
    try {
      await removeFriend(uid, friendUid);
      setFriends((prev) => prev.filter((f) => f.friendUid !== friendUid));
    } catch {
      setErrorMsg(isOr ? 'ସାଙ୍ଗ ହଟାଯାଇପାରିଲା ନାହିଁ।' : 'Could not remove friend.');
    } finally {
      setBusyUid(null);
    }
  };

  const myPoints = myProfile?.totalPoints ?? 0;
  const myStreak = myProfile?.currentStreak ?? 0;
  const myTests = myProfile?.testsCompleted ?? 0;

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <section className="liquid-glass-hero rounded-3xl p-5 sm:p-6 text-white flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <span className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 inline-flex items-center justify-center shrink-0">
            <Users className="w-6 h-6 text-sky-200" />
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-teal-100">
              {myProfile ? `@${myProfile.username}` : isOr ? 'ସାଙ୍ଗମାନେ' : 'Social Study Circle'}
            </p>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              {isOr ? 'ସାଙ୍ଗମାନେ ଓ ତୁଳନା' : 'Friends & Comparisons'}
            </h2>
          </div>
        </div>
        <div className="text-right font-mono tabular-nums text-xs sm:text-sm font-bold text-teal-100">
          {myPoints} pts · {myStreak}d streak · {friends.length} {isOr ? 'ସାଙ୍ଗ' : 'friends'}
        </div>
      </section>

      {/* Search Friends by Username */}
      <section className="liquid-glass-elevated rounded-3xl p-5 sm:p-6 space-y-4">
        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5">
          <label className="relative flex-1">
            <span className="sr-only">{isOr ? 'ୟୁଜରନେମ୍ ଖୋଜନ୍ତୁ' : 'Search by username'}</span>
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              autoCapitalize="none"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder={
                isOr
                  ? 'ୟୁଜରନେମ୍ ଦ୍ୱାରା ସାଙ୍ଗ ଖୋଜନ୍ତୁ (ଉଦା: rahul9a)'
                  : 'Search friends by username (e.g., rahul9a)'
              }
              className="w-full min-h-[44px] rounded-2xl liquid-glass-control pl-10 pr-4 text-sm font-semibold text-slate-950 focus:border-teal-600 focus:outline-none"
            />
          </label>
          <button
            type="submit"
            disabled={searching}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-teal-800 hover:bg-teal-900 disabled:opacity-60 text-white px-5 py-2.5 text-sm font-bold min-h-[44px] cursor-pointer shrink-0"
          >
            {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span>{isOr ? 'ଖୋଜନ୍ତୁ' : 'Find Friend'}</span>
          </button>
        </form>

        {errorMsg && (
          <p
            role="alert"
            className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2 text-xs font-semibold text-rose-800"
          >
            {errorMsg}
          </p>
        )}

        {searchResults !== null && (
          <div className="space-y-2.5 pt-1">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {isOr ? 'ସନ୍ଧାନ ଫଳାଫଳ' : 'Search Results'} ({searchResults.length})
            </p>
            {searchResults.length === 0 ? (
              <p className="text-sm text-slate-600 py-2">
                {isOr
                  ? 'ଏହି ୟୁଜରନେମ୍‌ରେ କୌଣସି ଛାତ୍ର ମିଳିଲେ ନାହିଁ।'
                  : 'No students matched that username. Double-check the spelling.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {searchResults.map((candidate) => {
                  const alreadyAdded = friendUidSet.has(candidate.uid);
                  return (
                    <div
                      key={candidate.uid}
                      className="rounded-2xl bg-white/80 border border-white/90 p-4 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold text-slate-950 truncate">
                          {candidate.displayName}
                        </p>
                        <p className="text-xs font-mono text-slate-500 truncate">
                          @{candidate.username} · {candidate.totalPoints} pts · {candidate.currentStreak}d
                        </p>
                      </div>
                      {alreadyAdded ? (
                        <span className="text-xs font-bold text-teal-800 shrink-0">
                          {isOr ? 'ଯୋଡାଯାଇଛି' : 'Added'}
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busyUid === candidate.uid}
                          onClick={() => void handleAddFriend(candidate)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-800 hover:bg-teal-900 disabled:opacity-60 text-white px-3 py-2 text-xs font-bold cursor-pointer shrink-0"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>{isOr ? 'ଯୋଡନ୍ତୁ' : 'Add'}</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Friends List with Side-by-Side Streak & Point Comparison */}
      <section className="space-y-3">
        <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-700 px-1">
          {isOr ? 'ମୋ ସାଙ୍ଗମାନଙ୍କ ସହ ତୁଳନା' : 'Side-by-Side Profile Comparisons'}
        </h3>

        {loadingFriends ? (
          <div className="liquid-glass-card rounded-3xl p-10 flex flex-col items-center gap-3 text-slate-700">
            <Loader2 className="w-6 h-6 animate-spin text-teal-800" />
            <p className="text-sm font-semibold">{isOr ? 'ଲୋଡ୍ ହେଉଛି...' : 'Loading friends...'}</p>
          </div>
        ) : friends.length === 0 ? (
          <div className="liquid-glass-card rounded-3xl p-10 text-center space-y-2">
            <Users className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-bold text-slate-800">
              {isOr ? 'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ସାଙ୍ଗ ଯୋଡାଯାଇନାହାନ୍ତି।' : 'No friends added yet.'}
            </p>
            <p className="text-xs text-slate-600">
              {isOr
                ? 'ଉପରେ ୟୁଜରନେମ୍ ଖୋଜି ସାଙ୍ଗମାନଙ୍କୁ ଯୋଡନ୍ତୁ ଏବଂ ଷ୍ଟ୍ରିକ୍ ଓ ପଏଣ୍ଟ ତୁଳନା କରନ୍ତୁ।'
                : 'Search a classmate’s username above to compare streaks, points, and test progress side by side.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {friends.map((fr) => {
              const fp = fr.profile;
              const fPoints = fp?.totalPoints ?? 0;
              const fStreak = fp?.currentStreak ?? 0;
              const fTests = fp?.testsCompleted ?? 0;
              const maxPts = Math.max(10, myPoints, fPoints);
              const maxStreak = Math.max(1, myStreak, fStreak);
              const pointDiff = myPoints - fPoints;
              const streakDiff = myStreak - fStreak;

              return (
                <article
                  key={fr.friendUid}
                  className="liquid-glass-elevated rounded-3xl p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="text-lg font-extrabold text-slate-950 truncate">
                        {fp?.displayName || fr.friendUsername}
                      </h4>
                      <p className="text-xs font-mono text-slate-500 truncate">
                        @{fr.friendUsername}
                        {fp?.grade ? ` · ${fp.grade}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyUid === fr.friendUid}
                      onClick={() => void handleRemoveFriend(fr.friendUid)}
                      className="rounded-xl p-2 text-slate-500 hover:text-rose-700 hover:bg-rose-50/80 cursor-pointer shrink-0"
                      aria-label={`Remove ${fr.friendUsername}`}
                    >
                      <UserMinus className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Points Comparison */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="inline-flex items-center gap-1.5 text-slate-800">
                        <Trophy className="w-3.5 h-3.5 text-amber-600" />
                        <span>{isOr ? 'ପଏଣ୍ଟ ତୁଳନା' : 'Points'}</span>
                      </span>
                      <span
                        className={`font-mono tabular-nums ${
                          pointDiff > 0
                            ? 'text-emerald-800'
                            : pointDiff < 0
                            ? 'text-rose-700'
                            : 'text-slate-600'
                        }`}
                      >
                        {pointDiff > 0
                          ? `You lead +${pointDiff}`
                          : pointDiff < 0
                          ? `${fr.friendUsername} leads +${Math.abs(pointDiff)}`
                          : 'Tied'}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="w-12 font-semibold text-slate-600">You</span>
                        <div className="flex-1 h-2.5 rounded-full bg-slate-900/8 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-teal-700"
                            style={{ width: `${Math.round((myPoints / maxPts) * 100)}%` }}
                          />
                        </div>
                        <span className="w-12 text-right font-mono font-extrabold text-slate-950 tabular-nums">
                          {myPoints}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="w-12 font-semibold text-slate-600 truncate">
                          {fp?.displayName?.split(' ')[0] || 'Friend'}
                        </span>
                        <div className="flex-1 h-2.5 rounded-full bg-slate-900/8 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-sky-600"
                            style={{ width: `${Math.round((fPoints / maxPts) * 100)}%` }}
                          />
                        </div>
                        <span className="w-12 text-right font-mono font-extrabold text-slate-950 tabular-nums">
                          {fPoints}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Streak Comparison */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="inline-flex items-center gap-1.5 text-slate-800">
                        <Flame className="w-3.5 h-3.5 text-orange-600" />
                        <span>{isOr ? 'ଷ୍ଟ୍ରିକ୍ ତୁଳନା' : 'Daily Streak'}</span>
                      </span>
                      <span
                        className={`font-mono tabular-nums ${
                          streakDiff > 0
                            ? 'text-emerald-800'
                            : streakDiff < 0
                            ? 'text-rose-700'
                            : 'text-slate-600'
                        }`}
                      >
                        {streakDiff > 0
                          ? `You lead +${streakDiff}d`
                          : streakDiff < 0
                          ? `+${Math.abs(streakDiff)}d behind`
                          : 'Tied'}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="w-12 font-semibold text-slate-600">You</span>
                        <div className="flex-1 h-2.5 rounded-full bg-slate-900/8 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-amber-500"
                            style={{ width: `${Math.round((myStreak / maxStreak) * 100)}%` }}
                          />
                        </div>
                        <span className="w-12 text-right font-mono font-extrabold text-slate-950 tabular-nums">
                          {myStreak}d
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="w-12 font-semibold text-slate-600 truncate">
                          {fp?.displayName?.split(' ')[0] || 'Friend'}
                        </span>
                        <div className="flex-1 h-2.5 rounded-full bg-slate-900/8 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-orange-400"
                            style={{ width: `${Math.round((fStreak / maxStreak) * 100)}%` }}
                          />
                        </div>
                        <span className="w-12 text-right font-mono font-extrabold text-slate-950 tabular-nums">
                          {fStreak}d
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Tests Footer */}
                  <div className="flex items-center justify-between pt-2 border-t border-slate-900/8 text-xs font-semibold text-slate-600 tabular-nums">
                    <span>
                      {isOr ? 'ଟେଷ୍ଟ୍ ସଂଖ୍ୟା' : 'Tests completed'}: You {myTests}
                    </span>
                    <span>
                      {fp?.displayName?.split(' ')[0] || 'Friend'} {fTests}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
