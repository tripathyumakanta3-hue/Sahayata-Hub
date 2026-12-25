import { useCallback, useEffect, useMemo, useState } from 'react';
import { Award, Flame, Loader2, RefreshCw, Trophy, Users } from 'lucide-react';
import type { Language } from '../../types';
import { useAuthRbac } from '../../context/AuthRbacContext';
import { useStudentAuthUser } from '../../hooks/useStudentAuthUid';
import {
  fetchLeaderboard,
  type StudentLeaderboardProfile,
} from '../../utils/studentArcadeService';

interface StudentLeaderboardViewProps {
  lang: Language;
  onOpenFriends: () => void;
}

export function StudentLeaderboardView({ lang, onOpenFriends }: StudentLeaderboardViewProps) {
  const isOr = lang === 'or';
  const { session, activeStudent } = useAuthRbac();
  const realAuth = useStudentAuthUser();
  const uid = realAuth.uid;
  const schoolId = session?.schoolId || activeStudent.schoolId || 'odisha-demo-school';

  const [scope, setScope] = useState<'school' | 'all'>('school');
  const [rows, setRows] = useState<StudentLeaderboardProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchLeaderboard(scope === 'school' ? schoolId : undefined);
      setRows(data);
    } catch {
      setError(
        isOr
          ? 'ଲିଡରବୋର୍ଡ ଲୋଡ୍ ହୋଇପାରିଲା ନାହିଁ। ଦୟାକରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।'
          : 'Could not load the leaderboard right now. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }, [isOr, schoolId, scope]);

  useEffect(() => {
    void load();
  }, [load]);

  const myRankIndex = useMemo(() => rows.findIndex((r) => r.uid === uid), [rows, uid]);
  const myProfile = myRankIndex >= 0 ? rows[myRankIndex] : null;
  const topThree = rows.slice(0, 3);
  const restRows = rows.slice(3);

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <section className="liquid-glass-hero rounded-3xl p-5 sm:p-6 text-white flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <span className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 inline-flex items-center justify-center shrink-0">
            <Trophy className="w-6 h-6 text-amber-200" />
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-teal-100">
              {isOr ? 'ପଏଣ୍ଟ ଓ ଷ୍ଟ୍ରିକ୍ ର‍୍ୟାଙ୍କିଙ୍ଗ୍' : 'Points & Streak Rankings'}
            </p>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              {isOr ? 'ଛାତ୍ର ଲିଡରବୋର୍ଡ' : 'Student Leaderboard'}
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-2xl bg-white/12 p-1 border border-white/20">
            <button
              type="button"
              onClick={() => setScope('school')}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                scope === 'school'
                  ? 'bg-white text-teal-950 shadow-sm'
                  : 'text-white/90 hover:text-white'
              }`}
            >
              {isOr ? 'ମୋ ସ୍କୁଲ୍' : 'My School'}
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                scope === 'all'
                  ? 'bg-white text-teal-950 shadow-sm'
                  : 'text-white/90 hover:text-white'
              }`}
            >
              {isOr ? 'ସମସ୍ତ ସ୍କୁଲ୍' : 'All Students'}
            </button>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 p-2 text-white cursor-pointer"
            aria-label={isOr ? 'ରିଫ୍ରେସ୍ କରନ୍ତୁ' : 'Refresh leaderboard'}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </section>

      {/* Personal Rank Summary */}
      {myProfile && (
        <section className="liquid-glass-card rounded-3xl px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-teal-800 text-white font-mono font-extrabold text-sm inline-flex items-center justify-center tabular-nums">
              #{myRankIndex + 1}
            </span>
            <div>
              <p className="text-sm font-extrabold text-slate-950">
                {isOr ? 'ଆପଣଙ୍କ ବର୍ତ୍ତମାନର ର‍୍ୟାଙ୍କ୍' : 'Your Current Standing'}
              </p>
              <p className="text-xs text-slate-600 font-medium tabular-nums">
                @{myProfile.username} · {myProfile.totalPoints} pts · {myProfile.currentStreak}d streak ·{' '}
                {myProfile.testsCompleted} tests
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenFriends}
            className="inline-flex items-center gap-1.5 rounded-2xl liquid-glass-control hover:bg-white px-4 py-2 text-xs font-bold text-slate-900 cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 text-teal-800" />
            <span>{isOr ? 'ସାଙ୍ଗମାନଙ୍କ ସହ ତୁଳନା' : 'Compare with Friends'}</span>
          </button>
        </section>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-semibold text-rose-800"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="liquid-glass-card rounded-3xl p-10 flex flex-col items-center gap-3 text-slate-700">
          <Loader2 className="w-6 h-6 animate-spin text-teal-800" />
          <p className="text-sm font-semibold">
            {isOr ? 'ଲିଡରବୋର୍ଡ ଲୋଡ୍ ହେଉଛି...' : 'Loading rankings...'}
          </p>
        </div>
      ) : rows.length === 0 ? (
        <div className="liquid-glass-card rounded-3xl p-10 text-center space-y-2">
          <Trophy className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-800">
            {isOr
              ? 'ଏପର୍ଯ୍ୟନ୍ତ କେହି ଲିଡରବୋର୍ଡରେ ନାହାନ୍ତି।'
              : 'No ranked students yet in this view.'}
          </p>
          <p className="text-xs text-slate-600">
            {isOr
              ? 'ଆଜିର ଦୈନିକ ଟେଷ୍ଟ୍ ଦେଇ ପ୍ରଥମ ସ୍ଥାନ ଅଧିକାର କରନ୍ତୁ।'
              : 'Complete today’s daily test to earn points and claim #1.'}
          </p>
        </div>
      ) : (
        <>
          {/* Top 3 Podium */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {topThree.map((entry, idx) => {
              const isMe = entry.uid === uid;
              const ringClass =
                idx === 0
                  ? 'border-amber-300/90 bg-gradient-to-br from-amber-50/90 to-white/80'
                  : idx === 1
                  ? 'border-slate-300/90 bg-gradient-to-br from-slate-50/90 to-white/80'
                  : 'border-orange-200/90 bg-gradient-to-br from-orange-50/85 to-white/80';
              return (
                <article
                  key={entry.uid}
                  className={`rounded-3xl border backdrop-blur-xl p-5 flex flex-col gap-3 shadow-sm ${ringClass} ${
                    isMe ? 'ring-2 ring-teal-700' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-700 font-mono tabular-nums">
                      <Award
                        className={`w-4 h-4 ${
                          idx === 0
                            ? 'text-amber-500'
                            : idx === 1
                            ? 'text-slate-500'
                            : 'text-orange-500'
                        }`}
                      />
                      Rank #{idx + 1}
                    </span>
                    <span className="text-xs font-bold text-slate-600 tabular-nums">
                      {entry.grade || 'Student'}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-lg font-extrabold text-slate-950 truncate">
                      {entry.displayName} {isMe ? '(You)' : ''}
                    </h3>
                    <p className="text-xs font-mono text-slate-500 truncate">@{entry.username}</p>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 pt-2 border-t border-slate-900/10">
                    <div>
                      <p className="text-2xl font-extrabold text-slate-950 font-mono tabular-nums">
                        {entry.totalPoints}
                      </p>
                      <p className="text-[11px] font-semibold text-slate-500">
                        {isOr ? 'ମୋଟ ପଏଣ୍ଟ' : 'total points'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="inline-flex items-center gap-1 text-sm font-extrabold text-orange-700 font-mono tabular-nums">
                        <Flame className="w-3.5 h-3.5" />
                        {entry.currentStreak}d
                      </p>
                      <p className="text-[11px] font-semibold text-slate-500 tabular-nums">
                        {entry.testsCompleted} {isOr ? 'ଟେଷ୍ଟ୍' : 'tests'}
                      </p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Remaining Ranked Table */}
          {restRows.length > 0 && (
            <section className="liquid-glass-card rounded-3xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-900/10 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      <th className="py-3.5 px-4">{isOr ? 'ର‍୍ୟାଙ୍କ୍' : 'Rank'}</th>
                      <th className="py-3.5 px-4">{isOr ? 'ଛାତ୍ର' : 'Student'}</th>
                      <th className="py-3.5 px-4 hidden sm:table-cell">{isOr ? 'ଶ୍ରେଣୀ' : 'Class'}</th>
                      <th className="py-3.5 px-4 text-right">{isOr ? 'ଷ୍ଟ୍ରିକ୍' : 'Streak'}</th>
                      <th className="py-3.5 px-4 text-right hidden sm:table-cell">{isOr ? 'ଟେଷ୍ଟ୍' : 'Tests'}</th>
                      <th className="py-3.5 px-4 text-right">{isOr ? 'ପଏଣ୍ଟ' : 'Points'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900/6 text-sm">
                    {restRows.map((entry, idx) => {
                      const rank = idx + 4;
                      const isMe = entry.uid === uid;
                      return (
                        <tr
                          key={entry.uid}
                          className={isMe ? 'bg-teal-50/80' : 'hover:bg-white/50 transition-colors'}
                        >
                          <td className="py-3 px-4 font-mono font-extrabold text-slate-700 tabular-nums">
                            #{rank}
                          </td>
                          <td className="py-3 px-4 min-w-0">
                            <p className="font-bold text-slate-950 truncate">
                              {entry.displayName} {isMe ? '(You)' : ''}
                            </p>
                            <p className="text-[11px] font-mono text-slate-500">@{entry.username}</p>
                          </td>
                          <td className="py-3 px-4 text-xs font-semibold text-slate-600 hidden sm:table-cell">
                            {entry.grade || '—'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-orange-700 tabular-nums">
                            {entry.currentStreak}d
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-semibold text-slate-700 hidden sm:table-cell tabular-nums">
                            {entry.testsCompleted}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-extrabold text-slate-950 tabular-nums">
                            {entry.totalPoints}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
