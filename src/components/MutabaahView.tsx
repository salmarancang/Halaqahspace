import React, { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  BookOpen,
  CalendarDays,
  Check,
  Droplets,
  Flame,
  HeartHandshake,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  calculateLevel,
  formatDateKey,
  formatMushafRange,
  getTodayDateString,
  getYesterdayDateString,
  HaidDayStatus,
  loadTodayMushafReading,
  MutabaahEntry,
  PrayersChecklist,
  UserProfile,
} from '../types';

const PRAYER_ITEMS: {
  key: keyof PrayersChecklist;
  label: string;
  timeStr: string;
  minutesOfDay: number;
}[] = [
  { key: 'subuh', label: 'Sholat Subuh', timeStr: '04:30', minutesOfDay: 4 * 60 + 30 },
  { key: 'dzuhur', label: 'Sholat Dzuhur', timeStr: '12:00', minutesOfDay: 12 * 60 },
  { key: 'ashar', label: 'Sholat Ashar', timeStr: '15:15', minutesOfDay: 15 * 60 + 15 },
  { key: 'maghrib', label: 'Sholat Maghrib', timeStr: '18:00', minutesOfDay: 18 * 60 },
  { key: 'isya', label: 'Sholat Isya', timeStr: '19:15', minutesOfDay: 19 * 60 + 15 },
];

function getDefaultDateTimeLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

function parseDateTimeLocal(raw: string): { dateStr: string; minutes: number } | null {
  const match = raw.trim().match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/);
  if (!match) return null;
  const hh = Number(match[2]);
  const mm = Number(match[3]);
  if (Number.isNaN(hh) || Number.isNaN(mm)) return null;
  return { dateStr: match[1], minutes: hh * 60 + mm };
}

function computePrayerHaidLocks(params: {
  todayStr: string;
  isHaid: boolean;
  haidStatus: HaidDayStatus;
  haidStartAt: string;
  haidSuciAt: string;
}): Record<keyof PrayersChecklist, boolean> {
  const { todayStr, isHaid, haidStatus, haidStartAt, haidSuciAt } = params;
  const locks: Record<keyof PrayersChecklist, boolean> = {
    subuh: false,
    dzuhur: false,
    ashar: false,
    maghrib: false,
    isya: false,
  };

  if (!isHaid && haidStatus !== 'suci') {
    return locks;
  }

  const startParsed = parseDateTimeLocal(haidStartAt);
  const suciParsed = parseDateTimeLocal(haidSuciAt);

  for (const item of PRAYER_ITEMS) {
    const prayerMins = item.minutesOfDay;

    // Determine whether haid had already started by this prayer's time today
    let startedByPrayer = true;
    if (startParsed) {
      if (startParsed.dateStr < todayStr) {
        startedByPrayer = true;
      } else if (startParsed.dateStr === todayStr) {
        startedByPrayer = prayerMins >= startParsed.minutes;
      } else {
        startedByPrayer = false;
      }
    }

    if (haidStatus === 'suci') {
      if (!suciParsed) {
        locks[item.key] = isHaid ? startedByPrayer : false;
      } else if (suciParsed.dateStr < todayStr) {
        // Sudah suci sebelum hari ini -> seluruh sholat hari ini aktif
        locks[item.key] = false;
      } else if (suciParsed.dateStr === todayStr) {
        // Suci hari ini pada jam tertentu -> terkunci hanya sebelum jam suci
        locks[item.key] = startedByPrayer && prayerMins < suciParsed.minutes;
      } else {
        // Tanggal suci di masa depan -> masih dalam masa haid hari ini
        locks[item.key] = startedByPrayer;
      }
    } else {
      // Status masih haid / aktif
      locks[item.key] = startedByPrayer;
    }
  }

  return locks;
}

export const MutabaahView: React.FC<{
  profile: UserProfile;
  todayEntry: MutabaahEntry | null;
  history: MutabaahEntry[];
  onOpenMushaf?: () => void;
  onOpenCalendar?: () => void;
}> = ({ profile, todayEntry, history, onOpenMushaf, onOpenCalendar }) => {
  const todayStr = getTodayDateString();
  const dayOfWeek = new Date().getDay(); // 1 = Monday, 4 = Thursday
  const isSeninKamis = dayOfWeek === 1 || dayOfWeek === 4;

  const [prayers, setPrayers] = useState<PrayersChecklist>({
    subuh: false,
    dzuhur: false,
    ashar: false,
    maghrib: false,
    isya: false,
  });
  const [sunnahFasting, setSunnahFasting] = useState(false);
  const [istighfarCount, setIstighfarCount] = useState(0);
  const [tilawahPages, setTilawahPages] = useState(0);
  const [isHaid, setIsHaid] = useState(false);
  const [haidStatus, setHaidStatus] = useState<HaidDayStatus>('none');
  const [haidStartAt, setHaidStartAt] = useState('');
  const [haidSuciAt, setHaidSuciAt] = useState('');
  const [tilawahDetail, setTilawahDetail] = useState('');
  const [tilawahSource, setTilawahSource] = useState<'manual' | 'mushaf'>('manual');
  const [mushafDetectMsg, setMushafDetectMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const latestPastEntry =
    [...history]
      .filter((h) => h.date < todayStr)
      .sort((a, b) => b.date.localeCompare(a.date))[0] || null;

  const hasUnconfirmedPastHaid = Boolean(
    !todayEntry &&
      latestPastEntry &&
      latestPastEntry.isHaid &&
      latestPastEntry.haidStatus !== 'suci' &&
      haidStatus === 'none' &&
      !isHaid
  );

  useEffect(() => {
    if (todayEntry) {
      setPrayers(todayEntry.prayers);
      setSunnahFasting(todayEntry.sunnahFasting);
      setIstighfarCount(todayEntry.istighfarCount);
      setTilawahPages(todayEntry.tilawahPages);
      const loadedStatus: HaidDayStatus =
        todayEntry.haidStatus || (todayEntry.isHaid ? 'active' : 'none');
      setHaidStatus(loadedStatus);
      setIsHaid(loadedStatus === 'active' || Boolean(todayEntry.isHaid));
      setHaidStartAt(todayEntry.haidStartAt || '');
      setHaidSuciAt(todayEntry.haidSuciAt || '');
      setTilawahDetail(todayEntry.tilawahDetail || '');
      setTilawahSource(todayEntry.tilawahSource === 'mushaf' ? 'mushaf' : 'manual');
    }
  }, [todayEntry]);

  const handleToggleHaid = (checked: boolean) => {
    setIsHaid(checked);
    if (checked) {
      setHaidStatus('active');
      if (!haidStartAt) {
        const inheritedStart =
          latestPastEntry?.isHaid && latestPastEntry.haidStatus !== 'suci'
            ? latestPastEntry.haidStartAt || `${latestPastEntry.date}T00:00`
            : '';
        setHaidStartAt(inheritedStart || getDefaultDateTimeLocal());
      }
    } else {
      setHaidStatus('none');
      setHaidSuciAt('');
    }
  };

  const handleConfirmMasihHaid = () => {
    setIsHaid(true);
    setHaidStatus('active');
    if (!haidStartAt) {
      const inheritedStart =
        latestPastEntry?.isHaid && latestPastEntry.haidStatus !== 'suci'
          ? latestPastEntry.haidStartAt || `${latestPastEntry.date}T00:00`
          : '';
      setHaidStartAt(inheritedStart || getDefaultDateTimeLocal());
    }
  };

  const handleConfirmSudahSuci = () => {
    setIsHaid(false);
    setHaidStatus('suci');
    if (!haidStartAt && latestPastEntry?.isHaid) {
      setHaidStartAt(latestPastEntry.haidStartAt || `${latestPastEntry.date}T00:00`);
    }
    if (!haidSuciAt) {
      setHaidSuciAt(getDefaultDateTimeLocal());
    }
  };

  const handleSelectTilawahSource = (source: 'manual' | 'mushaf') => {
    setTilawahSource(source);
    setMushafDetectMsg(null);
    if (source === 'mushaf') {
      const session = loadTodayMushafReading(profile.uid);
      if (session) {
        const range = formatMushafRange(session);
        if (range) setTilawahDetail(range);
        if (session.pagesEstimated > 0) {
          setTilawahPages((prev) => Math.max(prev, session.pagesEstimated));
        }
        setMushafDetectMsg(
          `Terdeteksi dari Mushaf hari ini: ${range || 'Bacaan tercatat'} (${session.pagesEstimated} hlm).`
        );
      } else {
        setMushafDetectMsg(
          'Belum ada bacaan Mushaf yang tercatat hari ini. Buka Mushaf Al-Qur’an untuk membaca lalu klik ulang Deteksi Otomatis.'
        );
      }
    }
  };

  const prayerLockMap = computePrayerHaidLocks({
    todayStr,
    isHaid,
    haidStatus,
    haidStartAt,
    haidSuciAt,
  });

  const lockedPrayerCount = PRAYER_ITEMS.filter((item) => prayerLockMap[item.key]).length;
  const activePrayerCount = PRAYER_ITEMS.length - lockedPrayerCount;
  const completedActivePrayers = PRAYER_ITEMS.filter(
    (item) => !prayerLockMap[item.key] && prayers[item.key]
  ).length;
  const hasAnyHaidToday = haidStatus === 'active' || (haidStatus === 'suci' && lockedPrayerCount > 0);

  const calculatedXp =
    Math.max(hasAnyHaidToday ? 20 : 0, completedActivePrayers * 10) +
    (sunnahFasting ? 25 : 0) +
    (istighfarCount >= 100 ? 20 : 0) +
    Math.min(30, tilawahPages * 2);

  const handleSave = async () => {
    setSaving(true);
    setNotice(null);
    const entryId = `${profile.uid}_${todayStr}`.replace(/[^a-zA-Z0-9_-]/g, '_');

    const cleanHaidStartAt =
      haidStatus === 'active' || (haidStatus === 'suci' && haidStartAt.trim())
        ? (haidStartAt.trim() || getDefaultDateTimeLocal()).slice(0, 40)
        : '';
    const cleanHaidSuciAt =
      haidStatus === 'suci'
        ? (haidSuciAt.trim() || getDefaultDateTimeLocal()).slice(0, 40)
        : '';
    const persistedIsHaid = haidStatus === 'active' || (haidStatus === 'suci' && lockedPrayerCount > 0);
    const effectivePrayers: PrayersChecklist = {
      subuh: prayerLockMap.subuh ? false : prayers.subuh,
      dzuhur: prayerLockMap.dzuhur ? false : prayers.dzuhur,
      ashar: prayerLockMap.ashar ? false : prayers.ashar,
      maghrib: prayerLockMap.maghrib ? false : prayers.maghrib,
      isya: prayerLockMap.isya ? false : prayers.isya,
    };
    const cleanTilawahDetail = tilawahDetail.trim().slice(0, 200);

    try {
      const previousXpEarned = todayEntry?.xpEarned || 0;
      const deltaXp = Math.max(0, calculatedXp - previousXpEarned);

      if (todayEntry) {
        try {
          await updateDoc(doc(db, 'mutabaah', entryId), {
            prayers: effectivePrayers,
            sunnahFasting,
            istighfarCount,
            tilawahPages,
            isHaid: persistedIsHaid,
            haidStartAt: cleanHaidStartAt,
            haidStatus,
            haidSuciAt: cleanHaidSuciAt,
            tilawahDetail: cleanTilawahDetail,
            tilawahSource,
            xpEarned: Math.max(previousXpEarned, calculatedXp),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `mutabaah/${entryId}`);
        }
      } else {
        try {
          await setDoc(doc(db, 'mutabaah', entryId), {
            id: entryId,
            uid: profile.uid,
            date: todayStr,
            prayers: effectivePrayers,
            sunnahFasting,
            istighfarCount,
            tilawahPages,
            isHaid: persistedIsHaid,
            haidStartAt: cleanHaidStartAt,
            haidStatus,
            haidSuciAt: cleanHaidSuciAt,
            tilawahDetail: cleanTilawahDetail,
            tilawahSource,
            xpEarned: calculatedXp,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `mutabaah/${entryId}`);
        }
      }

      // Compute streak update if first save today (streak is preserved during Haid or Suci transition)
      const yesterdayStr = getYesterdayDateString();
      let nextStreak = profile.currentStreak;
      if (profile.lastMutabaahDate !== todayStr) {
        const haidCoversGap = (() => {
          if (
            (!persistedIsHaid && haidStatus !== 'suci') ||
            profile.currentStreak <= 0 ||
            !profile.lastMutabaahDate
          ) {
            return false;
          }
          const startDay = (cleanHaidStartAt || `${todayStr}T00:00`).slice(0, 10);
          const lastDate = new Date(`${profile.lastMutabaahDate}T12:00:00`);
          if (Number.isNaN(lastDate.getTime())) return false;
          const nextExpected = new Date(lastDate);
          nextExpected.setDate(nextExpected.getDate() + 1);
          return startDay <= formatDateKey(nextExpected);
        })();

        nextStreak =
          profile.lastMutabaahDate === yesterdayStr || haidCoversGap
            ? profile.currentStreak + 1
            : 1;
      }
      const nextBest = Math.max(profile.bestStreak, nextStreak);
      const nextTotalXp = profile.xp + deltaXp;
      const nextLevel = calculateLevel(nextTotalXp);

      const newBadges = [...profile.badges];
      if (nextStreak >= 7 && !newBadges.includes('Istiqamah 7 Hari')) {
        newBadges.push('Istiqamah 7 Hari');
      }
      if (istighfarCount >= 100 && !newBadges.includes('Ahli Istighfar 100x')) {
        newBadges.push('Ahli Istighfar 100x');
      }

      try {
        await updateDoc(doc(db, 'users', profile.uid), {
          xp: increment(deltaXp),
          level: nextLevel,
          currentStreak: nextStreak,
          bestStreak: nextBest,
          lastMutabaahDate: todayStr,
          badges: newBadges,
          lastActiveAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${profile.uid}`);
      }

      try {
        await addDoc(collection(db, 'activityLogs'), {
          id: `log_${profile.uid}_${Date.now()}`,
          uid: profile.uid,
          userName: profile.fullName,
          event: 'mutabaah',
          detail:
            haidStatus === 'suci'
              ? `Mutabaah ${todayStr}: Sudah Suci (${completedActivePrayers}/${activePrayerCount} sholat), ${istighfarCount} istighfar`
              : persistedIsHaid
                ? `Mutabaah ${todayStr}: Sedang Haid (${completedActivePrayers}/${activePrayerCount} sholat sebelum haid), ${istighfarCount} istighfar`
                : `Mutabaah ${todayStr}: ${completedActivePrayers}/5 sholat, ${istighfarCount} istighfar`,
          createdAt: serverTimestamp(),
        });
      } catch {
        // non-blocking
      }

      setNotice(
        haidStatus === 'suci'
          ? `Status Sudah Suci & mutabaah tersimpan! Sholat setelah jam suci aktif kembali dan streak ${nextStreak} hari terjaga.`
          : persistedIsHaid
            ? `Catatan haid & mutabaah tersimpan! Sholat sebelum jam mulai haid tetap tercatat (${completedActivePrayers}/${activePrayerCount}), tanggal ${todayStr} masuk Kalender Haid, dan streak ${nextStreak} hari tetap terjaga.`
            : deltaXp > 0
              ? `Mutabaah tersimpan! Anda memperoleh +${deltaXp} XP dan menjaga streak ${nextStreak} hari.`
              : 'Pembaruan mutabaah hari ini berhasil disimpan.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="rounded-3xl border border-[#FBCFE8] bg-white p-6 sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold text-[#DB2777]">Mutabaah Yaumiyah</p>
            <h1 className="mt-1 text-2xl font-bold text-[#1F2937]">
              Tracker Ibadah Harian · <span className="font-mono-tabular">{todayStr}</span>
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenCalendar && (
              <button
                type="button"
                onClick={onOpenCalendar}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#FBCFE8] bg-[#FDF2F5] px-3.5 py-2 text-xs font-semibold text-[#BE185D] hover:bg-[#FCE7F3] cursor-pointer"
              >
                <CalendarDays className="h-4 w-4" />
                Lihat Kalender Haid
              </button>
            )}
            <div className="flex items-center gap-2 rounded-xl bg-[#FCE7F3] px-4 py-2 text-xs font-bold text-[#BE185D] tabular-nums">
              <Flame className="h-4 w-4" />
              Streak: {profile.currentStreak} Hari
            </div>
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          {/* Sholat 5 Waktu + Puasa Sunnah */}
          <div className="space-y-5">
            <div className="rounded-2xl border border-[#FBCFE8] bg-[#FDF2F5]/60 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#1F2937]">Sholat Wajib 5 Waktu</h2>
                <span className="text-xs font-semibold text-[#BE185D] tabular-nums">
                  {lockedPrayerCount === 5
                    ? 'Uzur Syar’i (Haid)'
                    : lockedPrayerCount > 0
                      ? `${completedActivePrayers}/${activePrayerCount} Aktif · ${lockedPrayerCount} Uzur Haid`
                      : `${completedActivePrayers}/5 Selesai`}
                </span>
              </div>

              {/* Konfirmasi Harian Status Haid (Jika hari sebelumnya haid atau ingin update harian) */}
              {hasUnconfirmedPastHaid && latestPastEntry && (
                <div className="mt-3 rounded-xl border border-[#DB2777]/40 bg-[#FCE7F3]/80 p-3.5 space-y-2.5">
                  <p className="text-xs font-bold text-[#9D174D]">
                    Konfirmasi Status Haid Hari Ini ({todayStr})
                  </p>
                  <p className="text-[11px] leading-relaxed text-[#1F2937]">
                    Pada catatan sebelumnya ({latestPastEntry.date}) Anda tercatat sedang haid.
                    Apakah hari ini masih haid atau sudah suci?
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleConfirmMasihHaid}
                      className="min-h-[36px] rounded-xl bg-[#DB2777] px-3.5 text-xs font-semibold text-white hover:bg-[#BE185D] cursor-pointer"
                    >
                      Masih Haid
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmSudahSuci}
                      className="min-h-[36px] rounded-xl border border-[#DB2777] bg-white px-3.5 text-xs font-semibold text-[#BE185D] hover:bg-[#FDF2F5] cursor-pointer"
                    >
                      Sudah Suci (Input Tanggal &amp; Jam Suci)
                    </button>
                  </div>
                </div>
              )}

              {/* Opsi Sedang Haid & Update Status Harian di Bagian Sholat Wajib */}
              <div className="mt-3 rounded-xl border border-[#FBCFE8] bg-white p-3.5 space-y-3">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="flex items-center gap-2 text-xs font-semibold text-[#1F2937]">
                    <Droplets className="h-4 w-4 text-[#DB2777]" />
                    Sedang Haid (Catat di Kalender Haid &amp; Jaga Streak)
                  </span>
                  <input
                    type="checkbox"
                    checked={isHaid}
                    onChange={(e) => handleToggleHaid(e.target.checked)}
                    className="h-4 w-4 accent-[#DB2777] cursor-pointer"
                  />
                </label>

                {(isHaid || haidStatus === 'suci') && (
                  <div className="space-y-3 border-t border-[#FCE7F3] pt-3">
                    {/* Tombol Cepat Update Status Harian */}
                    <div>
                      <p className="mb-1.5 text-[11px] font-semibold text-[#6B7280]">
                        Update Status Harian
                      </p>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={handleConfirmMasihHaid}
                          className={`min-h-[38px] rounded-xl border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                            haidStatus === 'active'
                              ? 'border-[#DB2777] bg-[#DB2777] text-white'
                              : 'border-[#FBCFE8] bg-[#FDF2F5] text-[#BE185D] hover:bg-[#FCE7F3]'
                          }`}
                        >
                          Masih Haid
                        </button>
                        <button
                          type="button"
                          onClick={handleConfirmSudahSuci}
                          className={`min-h-[38px] rounded-xl border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                            haidStatus === 'suci'
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-[#FBCFE8] bg-[#FDF2F5] text-[#BE185D] hover:bg-[#FCE7F3]'
                          }`}
                        >
                          Sudah Suci (Input Tanggal &amp; Jam Suci)
                        </button>
                      </div>
                    </div>

                    {haidStatus === 'active' && (
                      <div className="space-y-1.5">
                        <label className="block text-[11px] font-semibold text-[#6B7280]">
                          Tanggal &amp; Jam Mulai Haid
                        </label>
                        <input
                          type="datetime-local"
                          value={haidStartAt}
                          onChange={(e) => setHaidStartAt(e.target.value)}
                          className="h-10 w-full rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 px-3 font-mono-tabular text-xs font-medium text-[#1F2937] outline-none focus:border-[#DB2777]"
                        />
                        <p className="text-[11px] leading-relaxed text-[#BE185D]">
                          Waktu sholat sebelum jam mulai haid tetap aktif &amp; dapat dicentang; sholat mulai jam haid hingga Isya otomatis ditandai &ldquo;Uzur Syar’i (Haid)&rdquo;.
                        </p>
                      </div>
                    )}

                    {haidStatus === 'suci' && (
                      <div className="space-y-1.5">
                        <label className="block text-[11px] font-semibold text-emerald-800">
                          Tanggal &amp; Jam Suci (Selesai Haid)
                        </label>
                        <input
                          type="datetime-local"
                          value={haidSuciAt}
                          onChange={(e) => setHaidSuciAt(e.target.value)}
                          className="h-10 w-full rounded-xl border border-emerald-200 bg-emerald-50/40 px-3 font-mono-tabular text-xs font-medium text-[#1F2937] outline-none focus:border-emerald-600"
                        />
                        <p className="text-[11px] leading-relaxed text-emerald-800">
                          Alhamdulillah, waktu sholat setelah jam suci tersebut otomatis aktif kembali dan bisa Anda centang.
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-3.5 space-y-2.5">
                {PRAYER_ITEMS.map((item) => {
                  const locked = prayerLockMap[item.key];
                  const checked = !locked && prayers[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      disabled={locked}
                      onClick={() => {
                        if (locked) return;
                        setPrayers((prev) => ({ ...prev, [item.key]: !prev[item.key] }));
                      }}
                      className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors ${
                        locked
                          ? 'border-[#FCE7F3] bg-white/70 text-[#9CA3AF] cursor-not-allowed'
                          : checked
                            ? 'border-[#DB2777] bg-[#FCE7F3] text-[#BE185D] cursor-pointer'
                            : 'border-[#FBCFE8] bg-white text-[#1F2937] hover:bg-[#FDF2F5] cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 text-left">
                        <span>{item.label}</span>
                        <span className="font-mono-tabular text-[11px] text-[#6B7280]">
                          {item.timeStr}
                        </span>
                      </div>

                      {locked ? (
                        <span className="rounded-lg border border-[#FBCFE8] bg-[#FDF2F5] px-2.5 py-1 text-[11px] font-semibold text-[#BE185D]">
                          Uzur Syar’i (Haid)
                        </span>
                      ) : (
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
                            checked
                              ? 'border-[#DB2777] bg-[#DB2777] text-white'
                              : 'border-gray-300 bg-white'
                          }`}
                        >
                          {checked && <Check className="h-4 w-4" />}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Puasa Sunnah Senin-Kamis */}
            <div
              className={`rounded-2xl border p-5 ${
                isSeninKamis
                  ? 'border-[#DB2777] bg-[#FCE7F3]/75'
                  : 'border-[#FBCFE8] bg-[#FDF2F5]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-[#1F2937]">
                    Puasa Sunnah Senin-Kamis
                  </p>
                  <p className="mt-0.5 text-xs text-[#6B7280]">
                    {isSeninKamis
                      ? 'Hari ini adalah hari Senin/Kamis! Raih +25 XP ekstra.'
                      : 'Opsional / catat bila sedang menunaikan puasa sunnah.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSunnahFasting(!sunnahFasting)}
                  className={`min-h-[42px] rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    sunnahFasting
                      ? 'bg-[#DB2777] text-white'
                      : 'border border-[#FBCFE8] bg-white text-[#BE185D]'
                  }`}
                >
                  {sunnahFasting ? 'Berpuasa ✓' : 'Tandai Puasa'}
                </button>
              </div>
            </div>
          </div>

          {/* Digital Istighfar Counter & Tilawah */}
          <div className="space-y-5">
            <div className="rounded-2xl border border-[#FBCFE8] bg-[#FDF2F5]/60 p-6 text-center">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#1F2937]">Dzikir Istighfar Harian</h2>
                <span className="text-xs font-semibold text-[#BE185D] tabular-nums">
                  Target: 100x
                </span>
              </div>

              <div className="my-5">
                <p className="font-mono-tabular text-5xl font-bold text-[#BE185D]">
                  {istighfarCount}
                </p>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Astaghfirullahal ‘adzim ({Math.min(100, istighfarCount)}%)
                </p>
                <div className="mx-auto mt-3 h-2.5 max-w-xs overflow-hidden rounded-full bg-white">
                  <div
                    className="h-full rounded-full bg-[#DB2777] transition-all duration-200"
                    style={{ width: `${Math.min(100, istighfarCount)}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIstighfarCount((c) => Math.min(10000, c + 1))}
                  className="min-h-[48px] min-w-[84px] rounded-xl bg-[#DB2777] px-5 text-sm font-bold text-white transition-transform active:scale-95 hover:bg-[#BE185D] cursor-pointer"
                >
                  +1
                </button>
                <button
                  type="button"
                  onClick={() => setIstighfarCount((c) => Math.min(10000, c + 10))}
                  className="min-h-[48px] min-w-[72px] rounded-xl border border-[#FBCFE8] bg-white px-4 text-sm font-semibold text-[#BE185D] hover:bg-[#FCE7F3] cursor-pointer"
                >
                  +10
                </button>
                <button
                  type="button"
                  onClick={() => setIstighfarCount((c) => Math.min(10000, c + 33))}
                  className="min-h-[48px] min-w-[72px] rounded-xl border border-[#FBCFE8] bg-white px-4 text-sm font-semibold text-[#BE185D] hover:bg-[#FCE7F3] cursor-pointer"
                >
                  +33
                </button>
                <button
                  type="button"
                  onClick={() => setIstighfarCount(0)}
                  aria-label="Reset hitungan istighfar"
                  className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border border-gray-200 bg-white text-[#6B7280] hover:bg-gray-50 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Tilawah Al-Qur'an Hari Ini + Opsi Sedang Haid + Detail Bacaan */}
            <div className="rounded-2xl border border-[#FBCFE8] bg-[#FDF2F5]/60 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-[#1F2937]">Tilawah Al-Qur’an Hari Ini</h2>
                  <p className="text-xs text-[#6B7280]">
                    Jumlah halaman &amp; detail ayat yang dibaca (+2 XP/halaman)
                  </p>
                </div>
                <HeartHandshake className="h-5 w-5 text-[#DB2777]" />
              </div>

              {/* Opsi Sedang Haid di Bagian Tilawah Al-Qur'an */}
              <div className="rounded-xl border border-[#FBCFE8] bg-white p-3.5 space-y-2.5">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="flex items-center gap-2 text-xs font-semibold text-[#1F2937]">
                    <Droplets className="h-4 w-4 text-[#DB2777]" />
                    Sedang Haid (Tersinkron ke Kalender Haid)
                  </span>
                  <input
                    type="checkbox"
                    checked={isHaid}
                    onChange={(e) => handleToggleHaid(e.target.checked)}
                    className="h-4 w-4 accent-[#DB2777] cursor-pointer"
                  />
                </label>

                {haidStatus === 'active' && (
                  <div className="space-y-1.5 border-t border-[#FCE7F3] pt-2.5">
                    <label className="block text-[11px] font-semibold text-[#6B7280]">
                      Tanggal &amp; Jam Mulai Haid
                    </label>
                    <input
                      type="datetime-local"
                      value={haidStartAt}
                      onChange={(e) => setHaidStartAt(e.target.value)}
                      className="h-10 w-full rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 px-3 font-mono-tabular text-xs font-medium text-[#1F2937] outline-none focus:border-[#DB2777]"
                    />
                  </div>
                )}

                {haidStatus === 'suci' && (
                  <div className="border-t border-[#FCE7F3] pt-2 text-[11px] font-medium text-emerald-800">
                    Status hari ini: <strong>Sudah Suci</strong> ({haidSuciAt || todayStr}). Tilawah &amp; sholat setelah jam suci dapat dilanjutkan.
                  </div>
                )}
              </div>

              {/* Pilihan Input Manual vs Deteksi Otomatis dari Mushaf */}
              <div>
                <p className="mb-2 text-xs font-semibold text-[#1F2937]">Sumber Detail Bacaan</p>
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-white p-1 border border-[#FBCFE8]">
                  <button
                    type="button"
                    onClick={() => handleSelectTilawahSource('manual')}
                    className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer ${
                      tilawahSource === 'manual'
                        ? 'bg-[#DB2777] text-white'
                        : 'text-[#6B7280] hover:text-[#1F2937]'
                    }`}
                  >
                    Input Manual
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectTilawahSource('mushaf')}
                    className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer ${
                      tilawahSource === 'mushaf'
                        ? 'bg-[#DB2777] text-white'
                        : 'text-[#6B7280] hover:text-[#1F2937]'
                    }`}
                  >
                    Deteksi Otomatis dari Mushaf
                  </button>
                </div>
              </div>

              {mushafDetectMsg && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FBCFE8] bg-white px-3.5 py-2.5 text-xs text-[#BE185D]">
                  <span>{mushafDetectMsg}</span>
                  {onOpenMushaf && (
                    <button
                      type="button"
                      onClick={onOpenMushaf}
                      className="inline-flex items-center gap-1 font-bold underline cursor-pointer"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      Buka Mushaf
                    </button>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#1F2937]">
                  Detail Bacaan (Surat &amp; Ayat)
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={tilawahDetail}
                  onChange={(e) => {
                    setTilawahDetail(e.target.value);
                    if (tilawahSource === 'mushaf') setTilawahSource('manual');
                  }}
                  placeholder="Contoh: Al-Fatihah 1 – Al-Baqarah 50"
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#FBCFE8] bg-white px-3.5 text-sm text-[#1F2937] outline-none focus:border-[#DB2777]"
                />
              </div>

              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min={0}
                  max={604}
                  value={tilawahPages}
                  onChange={(e) =>
                    setTilawahPages(Math.max(0, Math.min(604, Number(e.target.value) || 0)))
                  }
                  className="h-11 w-28 rounded-xl border border-[#FBCFE8] bg-white px-3.5 font-mono-tabular text-sm font-bold text-[#1F2937] outline-none focus:border-[#DB2777]"
                />
                <span className="text-xs font-medium text-[#6B7280]">halaman dibaca</span>
              </div>
            </div>
          </div>
        </div>

        {notice && (
          <p className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
            {notice}
          </p>
        )}

        <div className="mt-6 flex flex-col items-stretch justify-between gap-3 border-t border-[#FCE7F3] pt-5 sm:flex-row sm:items-center">
          <p className="text-xs text-[#6B7280] tabular-nums">
            Estimasi perolehan XP hari ini:{' '}
            <strong className="text-[#BE185D]">{calculatedXp} XP</strong>
          </p>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#DB2777] px-7 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#BE185D] disabled:opacity-60 cursor-pointer"
          >
            <Sparkles className="h-4 w-4" />
            {saving ? 'Menyimpan Mutabaah...' : 'Simpan Mutabaah Hari Ini'}
          </button>
        </div>
      </div>

      {/* Personal Mutabaah History */}
      <div className="rounded-3xl border border-[#FBCFE8] bg-white p-6 sm:p-8">
        <h2 className="text-lg font-bold text-[#1F2937]">Riwayat Mutabaah Pribadi</h2>
        {history.length === 0 ? (
          <p className="mt-4 text-sm text-[#6B7280]">
            Belum ada catatan mutabaah sebelumnya. Mulai hari ini untuk membangun streak!
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#FCE7F3] text-xs text-[#6B7280]">
                  <th className="py-2.5 pr-4 font-semibold">Tanggal</th>
                  <th className="py-2.5 pr-4 font-semibold">Sholat / Status</th>
                  <th className="py-2.5 pr-4 font-semibold">Puasa Sunnah</th>
                  <th className="py-2.5 pr-4 font-semibold">Istighfar</th>
                  <th className="py-2.5 pr-4 font-semibold">Tilawah</th>
                  <th className="py-2.5 font-semibold text-right">XP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FDF2F5]">
                {history.map((item) => {
                  const pCount = Object.values(item.prayers).filter(Boolean).length;
                  return (
                    <tr key={item.id} className="hover:bg-[#FDF2F5]/60">
                      <td className="py-3 pr-4 font-mono-tabular font-medium text-[#1F2937]">
                        {item.date}
                      </td>
                      <td className="py-3 pr-4 tabular-nums">
                        {item.haidStatus === 'suci' ? (
                          <span className="font-semibold text-emerald-700">
                            Sudah Suci · {pCount}/5
                          </span>
                        ) : item.isHaid ? (
                          <span className="font-semibold text-[#BE185D]">
                            {pCount > 0 ? `Haid (${pCount}/5 sebelum haid)` : 'Sedang Haid'}
                          </span>
                        ) : (
                          `${pCount}/5`
                        )}
                      </td>
                      <td className="py-3 pr-4">{item.sunnahFasting ? 'Ya' : 'Tidak'}</td>
                      <td className="py-3 pr-4 tabular-nums">{item.istighfarCount}x</td>
                      <td className="py-3 pr-4">
                        <span className="tabular-nums">{item.tilawahPages} hlm</span>
                        {item.tilawahDetail && (
                          <span className="block text-xs text-[#6B7280]">
                            {item.tilawahDetail}
                          </span>
                        )}
                      </td>
                      <td className="py-3 text-right font-mono-tabular font-semibold text-[#BE185D]">
                        +{item.xpEarned}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
