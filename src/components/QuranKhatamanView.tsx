import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Bell,
  BellRing,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Link2,
  Lock,
  Plus,
  Send,
  Shuffle,
  Unlock,
  Users,
  Video,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  formatMushafRange,
  isSafeExternalUrl,
  KhatamanRoom,
  KhatamanRoomStatus,
  KhatamanSlot,
  loadTodayMushafReading,
  MushafReadingSession,
  saveMushafReading,
  UserProfile,
} from '../types';
import {
  getJuzForSurahAyah,
  getMadinahSurah,
  getSurahPageBounds,
} from '../utils/quranMadinah';

interface PrayerTimings {
  Fajr: string;
  Dhuhr: string;
  Asr: string;
  Maghrib: string;
  Isha: string;
}

interface SurahSummary {
  nomor: number;
  nama: string;
  namaLatin: string;
  jumlahAyat: number;
  tempatTurun: string;
  arti: string;
}

interface SurahDetail {
  nomor: number;
  nama: string;
  namaLatin: string;
  arti: string;
  jumlahAyat: number;
  ayat: {
    nomorAyat: number;
    teksArab: string;
    teksLatin: string;
    teksIndonesia: string;
  }[];
}

interface CloudApiAyah {
  number: number;
  text: string;
  numberInSurah: number;
  juz: number;
  page: number;
  surah: {
    number: number;
    name: string;
    englishName: string;
    englishNameTranslation: string;
    numberOfAyahs: number;
  };
}

interface CloudMushafAyah {
  number: number;
  numberInSurah: number;
  juz: number;
  page: number;
  arabic: string;
  translation: string;
  surahNumber: number;
  surahName: string;
  surahLatin: string;
}

const JUZ_START_SURAH: { juz: number; surah: number; label: string }[] = [
  { juz: 1, surah: 1, label: 'Al-Fatihah 1' },
  { juz: 2, surah: 2, label: 'Al-Baqarah 142' },
  { juz: 3, surah: 2, label: 'Al-Baqarah 253' },
  { juz: 4, surah: 3, label: 'Ali ‘Imran 93' },
  { juz: 5, surah: 4, label: 'An-Nisa’ 24' },
  { juz: 6, surah: 4, label: 'An-Nisa’ 148' },
  { juz: 7, surah: 5, label: 'Al-Ma’idah 82' },
  { juz: 8, surah: 6, label: 'Al-An’am 111' },
  { juz: 9, surah: 7, label: 'Al-A’raf 88' },
  { juz: 10, surah: 8, label: 'Al-Anfal 41' },
  { juz: 11, surah: 9, label: 'At-Taubah 93' },
  { juz: 12, surah: 11, label: 'Hud 6' },
  { juz: 13, surah: 12, label: 'Yusuf 53' },
  { juz: 14, surah: 15, label: 'Al-Hijr 1' },
  { juz: 15, surah: 17, label: 'Al-Isra’ 1' },
  { juz: 16, surah: 18, label: 'Al-Kahf 75' },
  { juz: 17, surah: 21, label: 'Al-Anbiya’ 1' },
  { juz: 18, surah: 23, label: 'Al-Mu’minun 1' },
  { juz: 19, surah: 25, label: 'Al-Furqan 21' },
  { juz: 20, surah: 27, label: 'An-Naml 56' },
  { juz: 21, surah: 29, label: 'Al-‘Ankabut 46' },
  { juz: 22, surah: 33, label: 'Al-Ahzab 31' },
  { juz: 23, surah: 36, label: 'Yasin 28' },
  { juz: 24, surah: 39, label: 'Az-Zumar 32' },
  { juz: 25, surah: 41, label: 'Fussilat 47' },
  { juz: 26, surah: 46, label: 'Al-Ahqaf 1' },
  { juz: 27, surah: 51, label: 'Adz-Dzariyat 31' },
  { juz: 28, surah: 58, label: 'Al-Mujadilah 1' },
  { juz: 29, surah: 67, label: 'Al-Mulk 1' },
  { juz: 30, surah: 78, label: 'An-Naba’ 1' },
];

export const QuranKhatamanView: React.FC<{
  profile: UserProfile;
  initialRoomCode?: string | null;
  initialSubTab?: 'khataman' | 'mushaf' | 'sholat';
  focusRoomRequest?: { roomId: string; roomCode: string; seq: number } | null;
}> = ({ profile, initialRoomCode, initialSubTab, focusRoomRequest }) => {
  const [subTab, setSubTab] = useState<'khataman' | 'mushaf' | 'sholat'>(
    initialRoomCode || focusRoomRequest ? 'khataman' : initialSubTab || 'sholat'
  );

  useEffect(() => {
    if (focusRoomRequest) {
      setSubTab('khataman');
      setActiveRoomId(focusRoomRequest.roomId);
      setJoinCodeInput(focusRoomRequest.roomCode);
    }
  }, [focusRoomRequest]);

  // Prayer Times State
  const [timings, setTimings] = useState<PrayerTimings | null>(null);
  const [locationLabel, setLocationLabel] = useState('Depok / Jakarta (Default)');
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [prayerPopup, setPrayerPopup] = useState<string | null>(null);

  // Mushaf State (3 views: Per Surat, Per Juz, Per Halaman)
  const [mushafMode, setMushafMode] = useState<'surat' | 'juz' | 'halaman'>('surat');
  const [surahs, setSurahs] = useState<SurahSummary[]>([]);
  const [selectedSurahNum, setSelectedSurahNum] = useState<number>(1);
  const [surahDetail, setSurahDetail] = useState<SurahDetail | null>(null);
  const [surahAyahPages, setSurahAyahPages] = useState<Record<number, number>>({});
  const [surahSearch, setSurahSearch] = useState('');
  const [loadingSurah, setLoadingSurah] = useState(false);

  const [selectedJuz, setSelectedJuz] = useState<number>(1);
  const [juzAyahs, setJuzAyahs] = useState<CloudMushafAyah[]>([]);
  const [loadingJuz, setLoadingJuz] = useState(false);
  const [juzError, setJuzError] = useState<string | null>(null);

  const [selectedPage, setSelectedPage] = useState<number>(1);
  const [pageInput, setPageInput] = useState<string>('1');
  const [pageAyahs, setPageAyahs] = useState<CloudMushafAyah[]>([]);
  const [loadingPage, setLoadingPage] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);

  const [mushafSession, setMushafSession] = useState<MushafReadingSession | null>(() =>
    loadTodayMushafReading(profile.uid)
  );
  const [trackedRange, setTrackedRange] = useState<string>(() => {
    const existing = loadTodayMushafReading(profile.uid);
    return existing ? formatMushafRange(existing) : '';
  });

  // Khataman Lobby State
  const [rooms, setRooms] = useState<KhatamanRoom[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [slots, setSlots] = useState<KhatamanSlot[]>([]);
  const [joinCodeInput, setJoinCodeInput] = useState(initialRoomCode || '');

  const [newRoomName, setNewRoomName] = useState('');
  const [newTargetDays, setNewTargetDays] = useState(3);
  const [newMemberCap, setNewMemberCap] = useState(15);
  const [newMeetingLink, setNewMeetingLink] = useState('');
  const [creatingRoom, setCreatingRoom] = useState(false);

  const [roomLinkDraft, setRoomLinkDraft] = useState('');
  const [savingMeetingLink, setSavingMeetingLink] = useState(false);
  const [claimingJuz, setClaimingJuz] = useState<number | null>(null);
  const [togglingJuz, setTogglingJuz] = useState<number | null>(null);
  const [reminderCustomNote, setReminderCustomNote] = useState('');
  const [sendingReminder, setSendingReminder] = useState(false);

  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);
  const [lobbyMsg, setLobbyMsg] = useState<string | null>(null);

  // Load Aladhan Prayer Times
  useEffect(() => {
    const fetchPrayers = async (lat: number, lng: number, label: string) => {
      try {
        const res = await fetch(
          `https://api.aladhan.com/v1/timings?latitude=${lat}&longitude=${lng}&method=20`
        );
        const json = (await res.json()) as {
          data?: { timings?: PrayerTimings };
        };
        if (json?.data?.timings) {
          setTimings(json.data.timings);
          setLocationLabel(label);
        }
      } catch {
        // graceful offline fallback
        setTimings({
          Fajr: '04:12',
          Dhuhr: '11:48',
          Asr: '15:10',
          Maghrib: '17:58',
          Isha: '19:12',
        });
      }
    };

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          void fetchPrayers(
            pos.coords.latitude,
            pos.coords.longitude,
            `GPS (${pos.coords.latitude.toFixed(2)}, ${pos.coords.longitude.toFixed(2)})`
          );
        },
        () => {
          void fetchPrayers(-6.3621, 106.8249, 'Depok / Jakarta');
        },
        { timeout: 6000 }
      );
    } else {
      void fetchPrayers(-6.3621, 106.8249, 'Depok / Jakarta');
    }
  }, []);

  // Prayer Reminder Check
  useEffect(() => {
    if (!timings || !reminderEnabled) return;
    const checkNow = () => {
      const now = new Date();
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const entries: [string, string][] = [
        ['Subuh', timings.Fajr],
        ['Dzuhur', timings.Dhuhr],
        ['Ashar', timings.Asr],
        ['Maghrib', timings.Maghrib],
        ['Isya', timings.Isha],
      ];
      for (const [name, hhmm] of entries) {
        const [h, m] = hhmm.split(':').map(Number);
        const target = h * 60 + m;
        const diff = target - nowMins;
        if (diff >= 0 && diff <= 10) {
          setPrayerPopup(
            diff === 0
              ? `Waktu sholat ${name} telah tiba (${hhmm}). Mari tunaikan sholat tepat waktu.`
              : `Pengingat: ${diff} menit lagi menjelang waktu sholat ${name} (${hhmm}).`
          );
          break;
        }
      }
    };
    checkNow();
    const id = setInterval(checkNow, 60000);
    return () => clearInterval(id);
  }, [timings, reminderEnabled]);

  // Load Surah List
  useEffect(() => {
    if (subTab !== 'mushaf' || surahs.length > 0) return;
    fetch('https://equran.id/api/v2/surat')
      .then((r) => r.json())
      .then((json: { data?: SurahSummary[] }) => {
        if (Array.isArray(json.data)) setSurahs(json.data);
      })
      .catch(() => {
        setSurahs([]);
      });
  }, [subTab, surahs.length]);

  // Load Surah Detail (Per Surat) + Exact Madinah Mushaf Pages per Ayah
  useEffect(() => {
    if (subTab !== 'mushaf' || mushafMode !== 'surat') return;
    let active = true;
    setLoadingSurah(true);

    Promise.all([
      fetch(`https://equran.id/api/v2/surat/${selectedSurahNum}`).then((r) => r.json()),
      fetch(`https://api.alquran.cloud/v1/surah/${selectedSurahNum}/quran-uthmani`)
        .then((r) => r.json())
        .catch(() => null),
    ])
      .then(
        ([eqJson, cloudJson]: [
          { data?: SurahDetail },
          { data?: { ayahs?: { numberInSurah: number; page: number }[] } } | null,
        ]) => {
          if (!active) return;
          if (eqJson.data) {
            setSurahDetail(eqJson.data);

            const pageMap: Record<number, number> = {};
            const cloudAyahs = cloudJson?.data?.ayahs || [];
            for (const ca of cloudAyahs) {
              if (typeof ca.numberInSurah === 'number' && typeof ca.page === 'number') {
                pageMap[ca.numberInSurah] = ca.page;
              }
            }
            setSurahAyahPages(pageMap);

            const fallbackBounds = getSurahPageBounds(eqJson.data.nomor);
            const firstPage = pageMap[1] || fallbackBounds.startPage;
            const lastPage =
              pageMap[eqJson.data.jumlahAyat] ||
              (cloudAyahs.length > 0 ? cloudAyahs[cloudAyahs.length - 1].page : fallbackBounds.endPage);
            const surahDisplayName = getMadinahSurah(eqJson.data.nomor).namaLatin || eqJson.data.namaLatin;

            const session = saveMushafReading(profile.uid, {
              mode: 'surat',
              startLabel: `${surahDisplayName} 1`,
              endLabel: `${surahDisplayName} ${eqJson.data.jumlahAyat}`,
              startSurah: eqJson.data.nomor,
              startAyah: 1,
              startPage: firstPage,
              startJuz: getJuzForSurahAyah(eqJson.data.nomor, 1),
              startSurahName: surahDisplayName,
              endSurah: eqJson.data.nomor,
              endAyah: eqJson.data.jumlahAyat,
              endPage: lastPage,
              endJuz: getJuzForSurahAyah(eqJson.data.nomor, eqJson.data.jumlahAyat),
              endSurahName: surahDisplayName,
              isAutoLoad: true,
            });
            setMushafSession(session);
            setTrackedRange(formatMushafRange(session));
          }
        }
      )
      .catch(() => {
        if (!active) return;
        setSurahDetail(null);
        setSurahAyahPages({});
      })
      .finally(() => {
        if (active) setLoadingSurah(false);
      });

    return () => {
      active = false;
    };
  }, [subTab, mushafMode, selectedSurahNum, profile.uid]);

  // Load Juz Detail (Per Juz 1..30)
  useEffect(() => {
    if (subTab !== 'mushaf' || mushafMode !== 'juz') return;
    let active = true;
    setLoadingJuz(true);
    setJuzError(null);

    Promise.all([
      fetch(`https://api.alquran.cloud/v1/juz/${selectedJuz}/quran-uthmani`).then((r) => r.json()),
      fetch(`https://api.alquran.cloud/v1/juz/${selectedJuz}/id.indonesian`).then((r) => r.json()),
    ])
      .then(
        ([arabJson, idJson]: [
          { data?: { ayahs?: CloudApiAyah[] } },
          { data?: { ayahs?: CloudApiAyah[] } },
        ]) => {
          if (!active) return;
          const arabAyahs = arabJson?.data?.ayahs || [];
          const idAyahs = idJson?.data?.ayahs || [];
          const idByNum = new Map<number, string>();
          for (const item of idAyahs) {
            idByNum.set(item.number, item.text);
          }

          const merged: CloudMushafAyah[] = arabAyahs.map((a, idx) => ({
            number: a.number,
            numberInSurah: a.numberInSurah,
            juz: a.juz,
            page: a.page,
            arabic: a.text,
            translation: idByNum.get(a.number) || idAyahs[idx]?.text || '',
            surahNumber: a.surah.number,
            surahName: a.surah.name,
            surahLatin: getMadinahSurah(a.surah.number).namaLatin || a.surah.englishName,
          }));
          setJuzAyahs(merged);

          if (merged.length > 0) {
            const first = merged[0];
            const last = merged[merged.length - 1];
            const session = saveMushafReading(profile.uid, {
              mode: 'juz',
              startLabel: `${first.surahLatin} ${first.numberInSurah}`,
              endLabel: `${last.surahLatin} ${last.numberInSurah}`,
              startSurah: first.surahNumber,
              startAyah: first.numberInSurah,
              startPage: first.page,
              startJuz: first.juz,
              startSurahName: first.surahLatin,
              endSurah: last.surahNumber,
              endAyah: last.numberInSurah,
              endPage: last.page,
              endJuz: last.juz,
              endSurahName: last.surahLatin,
              isAutoLoad: true,
            });
            setMushafSession(session);
            setTrackedRange(formatMushafRange(session));
          }
        }
      )
      .catch(() => {
        if (!active) return;
        setJuzAyahs([]);
        setJuzError('Gagal memuat ayat untuk Juz ini. Periksa koneksi internet Anda.');
      })
      .finally(() => {
        if (active) setLoadingJuz(false);
      });

    return () => {
      active = false;
    };
  }, [subTab, mushafMode, selectedJuz, profile.uid]);

  // Load Page Detail (Per Halaman 1..604)
  useEffect(() => {
    if (subTab !== 'mushaf' || mushafMode !== 'halaman') return;
    let active = true;
    setLoadingPage(true);
    setPageError(null);

    Promise.all([
      fetch(`https://api.alquran.cloud/v1/page/${selectedPage}/quran-uthmani`).then((r) => r.json()),
      fetch(`https://api.alquran.cloud/v1/page/${selectedPage}/id.indonesian`).then((r) => r.json()),
    ])
      .then(
        ([arabJson, idJson]: [
          { data?: { ayahs?: CloudApiAyah[] } },
          { data?: { ayahs?: CloudApiAyah[] } },
        ]) => {
          if (!active) return;
          const arabAyahs = arabJson?.data?.ayahs || [];
          const idAyahs = idJson?.data?.ayahs || [];
          const idByNum = new Map<number, string>();
          for (const item of idAyahs) {
            idByNum.set(item.number, item.text);
          }

          const merged: CloudMushafAyah[] = arabAyahs.map((a, idx) => ({
            number: a.number,
            numberInSurah: a.numberInSurah,
            juz: a.juz,
            page: a.page,
            arabic: a.text,
            translation: idByNum.get(a.number) || idAyahs[idx]?.text || '',
            surahNumber: a.surah.number,
            surahName: a.surah.name,
            surahLatin: getMadinahSurah(a.surah.number).namaLatin || a.surah.englishName,
          }));
          setPageAyahs(merged);

          if (merged.length > 0) {
            const first = merged[0];
            const last = merged[merged.length - 1];
            const session = saveMushafReading(profile.uid, {
              mode: 'halaman',
              startLabel: `${first.surahLatin} ${first.numberInSurah}`,
              endLabel: `${last.surahLatin} ${last.numberInSurah}`,
              startSurah: first.surahNumber,
              startAyah: first.numberInSurah,
              startPage: selectedPage,
              startJuz: first.juz,
              startSurahName: first.surahLatin,
              endSurah: last.surahNumber,
              endAyah: last.numberInSurah,
              endPage: selectedPage,
              endJuz: last.juz,
              endSurahName: last.surahLatin,
              pageNumber: selectedPage,
              isFullPageSelection: true,
              isAutoLoad: true,
            });
            setMushafSession(session);
            setTrackedRange(formatMushafRange(session));
          }
        }
      )
      .catch(() => {
        if (!active) return;
        setPageAyahs([]);
        setPageError('Gagal memuat halaman Mushaf ini. Periksa koneksi internet Anda.');
      })
      .finally(() => {
        if (active) setLoadingPage(false);
      });

    return () => {
      active = false;
    };
  }, [subTab, mushafMode, selectedPage, profile.uid]);

  const markAyahPosition = (
    mode: 'surat' | 'juz' | 'halaman',
    pos: {
      surahNum: number;
      ayahNum: number;
      surahName: string;
      page: number;
      juz?: number;
    },
    kind: 'start' | 'end',
    fallbackStart?: {
      surahNum: number;
      ayahNum: number;
      surahName: string;
      page: number;
      juz?: number;
    },
    isFullPageSelection?: boolean
  ) => {
    const existing = loadTodayMushafReading(profile.uid);
    const currentLabel = `${pos.surahName} ${pos.ayahNum}`;
    const currentJuz = pos.juz || getJuzForSurahAyah(pos.surahNum, pos.ayahNum);

    const resolvedStartSurah =
      kind === 'start'
        ? pos.surahNum
        : existing?.startSurah ?? fallbackStart?.surahNum ?? pos.surahNum;
    const resolvedStartAyah =
      kind === 'start'
        ? pos.ayahNum
        : existing?.startAyah ?? fallbackStart?.ayahNum ?? pos.ayahNum;
    const resolvedStartName =
      kind === 'start'
        ? pos.surahName
        : existing?.startSurah
          ? getMadinahSurah(existing.startSurah).namaLatin
          : fallbackStart?.surahName || pos.surahName;
    const resolvedStartPage =
      kind === 'start'
        ? pos.page
        : existing?.startPage ?? fallbackStart?.page ?? pos.page;
    const resolvedStartJuz =
      kind === 'start'
        ? currentJuz
        : existing?.startJuz ?? fallbackStart?.juz ?? currentJuz;
    const resolvedStartLabel = `${resolvedStartName} ${resolvedStartAyah}`;

    const useExistingEnd = kind === 'start' && Boolean(existing?.userMarked && existing.endSurah && existing.endAyah);
    const resolvedEndSurah =
      kind === 'end'
        ? pos.surahNum
        : useExistingEnd
          ? existing!.endSurah!
          : pos.surahNum;
    const resolvedEndAyah =
      kind === 'end'
        ? pos.ayahNum
        : useExistingEnd
          ? existing!.endAyah!
          : pos.ayahNum;
    const resolvedEndName =
      kind === 'end'
        ? pos.surahName
        : useExistingEnd
          ? getMadinahSurah(existing!.endSurah!).namaLatin
          : pos.surahName;
    const resolvedEndPage =
      kind === 'end'
        ? pos.page
        : useExistingEnd && typeof existing?.endPage === 'number'
          ? existing.endPage
          : pos.page;
    const resolvedEndJuz =
      kind === 'end'
        ? currentJuz
        : useExistingEnd && typeof existing?.endJuz === 'number'
          ? existing.endJuz
          : currentJuz;
    const resolvedEndLabel = kind === 'end' ? currentLabel : `${resolvedEndName} ${resolvedEndAyah}`;

    const session = saveMushafReading(profile.uid, {
      mode,
      startLabel: resolvedStartLabel,
      endLabel: resolvedEndLabel,
      startSurah: resolvedStartSurah,
      startAyah: resolvedStartAyah,
      startPage: resolvedStartPage,
      startJuz: resolvedStartJuz,
      startSurahName: resolvedStartName,
      endSurah: resolvedEndSurah,
      endAyah: resolvedEndAyah,
      endPage: resolvedEndPage,
      endJuz: resolvedEndJuz,
      endSurahName: resolvedEndName,
      pageNumber: pos.page,
      isFullPageSelection,
      resetStart: kind === 'start',
      userMarked: true,
    });
    setMushafSession(session);
    setTrackedRange(formatMushafRange(session));
  };

  // Listen to Khataman Rooms
  useEffect(() => {
    const q = query(
      collection(db, 'khatamanRooms'),
      where('isPublished', '==', true)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as KhatamanRoom)
          .sort((a, b) => {
            const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
            const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
            return tb - ta;
          });
        setRooms(list);
        if (initialRoomCode && !activeRoomId) {
          const match = list.find(
            (r) => r.roomCode.toUpperCase() === initialRoomCode.toUpperCase()
          );
          if (match) setActiveRoomId(match.id);
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'khatamanRooms')
    );
    return () => unsub();
  }, [initialRoomCode, activeRoomId]);

  // Listen to Active Room Juz Slots (bounded 1..30 to satisfy strict list rules)
  useEffect(() => {
    if (!activeRoomId) {
      setSlots([]);
      return;
    }
    const q = query(
      collection(db, 'khatamanRooms', activeRoomId, 'juzSlots'),
      where('juzNumber', '>=', 1),
      where('juzNumber', '<=', 30),
      orderBy('juzNumber', 'asc')
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const loaded = snap.docs
          .map((d) => d.data() as KhatamanSlot)
          .sort((a, b) => a.juzNumber - b.juzNumber);
        setSlots(loaded);
      },
      (err) =>
        handleFirestoreError(err, OperationType.LIST, `khatamanRooms/${activeRoomId}/juzSlots`)
    );
    return () => unsub();
  }, [activeRoomId]);

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === activeRoomId) || null,
    [rooms, activeRoomId]
  );

  // Sync draft meeting link when switching rooms
  useEffect(() => {
    setRoomLinkDraft(activeRoom?.meetingLink || '');
  }, [activeRoom?.id, activeRoom?.meetingLink]);

  const juzPerMember = Math.max(1, Math.ceil(30 / Math.max(1, newMemberCap)));

  const effectiveClaimedCount = useMemo(() => {
    if (slots.length > 0) {
      return slots.filter((s) => s.assignedUid !== '').length;
    }
    return activeRoom?.claimedCount ?? 0;
  }, [slots, activeRoom?.claimedCount]);

  const effectiveCompletedCount = useMemo(() => {
    if (slots.length > 0) {
      return slots.filter((s) => s.isCompleted).length;
    }
    return activeRoom?.completedCount ?? 0;
  }, [slots, activeRoom?.completedCount]);

  const getRoomStatusMeta = (room: KhatamanRoom, overrideClaimed?: number) => {
    const claimed = typeof overrideClaimed === 'number' ? overrideClaimed : room.claimedCount;
    if (claimed >= 30 || room.status === 'full_in_progress') {
      return {
        isFull: true,
        label: 'Penuh / Sedang Berlangsung',
        badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
      };
    }
    if (room.isLocked) {
      return {
        isFull: false,
        label: 'Terkunci',
        badgeClass: 'border-gray-200 bg-gray-100 text-[#4B5563]',
      };
    }
    return {
      isFull: false,
      label: 'Terbuka',
      badgeClass: 'border-[#FBCFE8] bg-[#FCE7F3] text-[#BE185D]',
    };
  };

  const unfinishedMembers = useMemo(() => {
    const map = new Map<string, { uid: string; name: string; juzList: number[] }>();
    for (const s of slots) {
      if (s.assignedUid !== '' && !s.isCompleted) {
        const cur = map.get(s.assignedUid);
        if (cur) {
          cur.juzList.push(s.juzNumber);
        } else {
          map.set(s.assignedUid, {
            uid: s.assignedUid,
            name: s.assignedName || 'Peserta',
            juzList: [s.juzNumber],
          });
        }
      }
    }
    return Array.from(map.values()).map((item) => ({
      ...item,
      juzList: [...item.juzList].sort((a, b) => a - b),
    }));
  }, [slots]);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setLobbyMsg(null);
    if (!newRoomName.trim() || newRoomName.trim().length < 2) {
      setLobbyMsg('Masukkan nama room khataman minimal 2 karakter.');
      return;
    }

    const cleanMeetingLink = newMeetingLink.trim();
    if (cleanMeetingLink && !isSafeExternalUrl(cleanMeetingLink)) {
      setLobbyMsg('Link Ngaji Bareng harus diawali https:// atau http:// yang valid.');
      return;
    }

    setCreatingRoom(true);
    try {
      const roomId = `room_${Date.now()}_${profile.uid.slice(0, 6)}`;
      const roomCode = Math.random().toString(36).substring(2, 8).toUpperCase();
      const batch = writeBatch(db);
      const roomRef = doc(db, 'khatamanRooms', roomId);

      batch.set(roomRef, {
        id: roomId,
        roomCode,
        name: newRoomName.trim().slice(0, 100),
        targetDays: newTargetDays,
        memberCapacity: newMemberCap,
        juzPerMember,
        isLocked: false,
        isPublished: true,
        status: 'open',
        meetingLink: cleanMeetingLink.slice(0, 500),
        creatorUid: profile.uid,
        creatorName: profile.fullName.slice(0, 100),
        completedCount: 0,
        claimedCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (let juz = 1; juz <= 30; juz += 1) {
        const slotRef = doc(db, 'khatamanRooms', roomId, 'juzSlots', String(juz));
        batch.set(slotRef, {
          juzNumber: juz,
          assignedUid: '',
          assignedName: '',
          isCompleted: false,
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
        const createdTitle = newRoomName.trim();
        setNewRoomName('');
        setNewMeetingLink('');
        setActiveRoomId(roomId);
        setLobbyMsg(`Room "${createdTitle}" berhasil dibuat! Kode Room: ${roomCode}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `khatamanRooms/${roomId}`);
      }
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleJoinByCode = () => {
    setLobbyMsg(null);
    const found = rooms.find(
      (r) => r.roomCode.toUpperCase() === joinCodeInput.trim().toUpperCase()
    );
    if (!found) {
      setLobbyMsg('Kode Room tidak ditemukan. Periksa kembali huruf dan angkanya.');
      return;
    }
    setActiveRoomId(found.id);
  };

  const handleClaimSlot = async (juzNumber: number) => {
    if (!activeRoom || claimingJuz !== null) return;
    setLobbyMsg(null);
    if (activeRoom.isLocked) {
      setLobbyMsg('Room ini sudah dikunci oleh pembuat/admin. Slot baru tidak dapat diambil.');
      return;
    }
    const targetSlot = slots.find((s) => s.juzNumber === juzNumber);
    if (!targetSlot || targetSlot.assignedUid !== '') return;

    const prevSlots = slots;
    const prevRooms = rooms;
    const nextClaimedCount = Math.min(
      30,
      slots.filter((s) => s.assignedUid !== '' || s.juzNumber === juzNumber).length
    );
    const nextStatus: KhatamanRoomStatus = nextClaimedCount >= 30 ? 'full_in_progress' : 'open';

    setClaimingJuz(juzNumber);
    // Immediate optimistic real-time update in UI
    setSlots((current) =>
      current.map((s) =>
        s.juzNumber === juzNumber
          ? {
              ...s,
              assignedUid: profile.uid,
              assignedName: profile.fullName,
              isCompleted: false,
            }
          : s
      )
    );
    setRooms((current) =>
      current.map((r) =>
        r.id === activeRoom.id
          ? {
              ...r,
              claimedCount: nextClaimedCount,
              status: nextStatus,
            }
          : r
      )
    );

    const batch = writeBatch(db);
    const slotRef = doc(db, 'khatamanRooms', activeRoom.id, 'juzSlots', String(juzNumber));
    const roomRef = doc(db, 'khatamanRooms', activeRoom.id);

    batch.update(slotRef, {
      assignedUid: profile.uid,
      assignedName: profile.fullName.slice(0, 100),
      isCompleted: false,
      updatedAt: serverTimestamp(),
    });
    batch.update(roomRef, {
      claimedCount: nextClaimedCount,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      if (nextClaimedCount >= 30) {
        setLobbyMsg(
          `Juz ${juzNumber} berhasil dipilih! Seluruh 30 Juz kini telah terisi — status room otomatis berubah menjadi "Penuh / Sedang Berlangsung".`
        );
      } else {
        setLobbyMsg(`Juz ${juzNumber} berhasil dipilih atas nama ${profile.fullName}.`);
      }
    } catch (err) {
      setSlots(prevSlots);
      setRooms(prevRooms);
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `khatamanRooms/${activeRoom.id}/juzSlots/${juzNumber}`
      );
    } finally {
      setClaimingJuz(null);
    }
  };

  const handleRandomClaim = async () => {
    if (!activeRoom || claimingJuz !== null) return;
    if (activeRoom.isLocked) {
      setLobbyMsg('Room sudah dikunci.');
      return;
    }
    const emptySlots = slots.filter((s) => s.assignedUid === '');
    if (emptySlots.length === 0) {
      setLobbyMsg('Semua 30 Juz sudah terisi penuh!');
      return;
    }
    const pick = emptySlots[Math.floor(Math.random() * emptySlots.length)];
    await handleClaimSlot(pick.juzNumber);
  };

  const handleToggleComplete = async (slot: KhatamanSlot) => {
    if (!activeRoom || togglingJuz !== null) return;
    if (slot.assignedUid !== profile.uid && profile.role !== 'admin') return;

    const prevSlots = slots;
    const prevRooms = rooms;
    const nextCompleted = !slot.isCompleted;
    const completedTotal = Math.max(
      0,
      Math.min(30, slots.filter((s) => s.isCompleted).length + (nextCompleted ? 1 : -1))
    );
    const currentClaimed = slots.filter((s) => s.assignedUid !== '').length;
    const nextStatus: KhatamanRoomStatus =
      currentClaimed >= 30 ? 'full_in_progress' : activeRoom.status || 'open';

    setTogglingJuz(slot.juzNumber);
    setSlots((current) =>
      current.map((s) =>
        s.juzNumber === slot.juzNumber ? { ...s, isCompleted: nextCompleted } : s
      )
    );
    setRooms((current) =>
      current.map((r) =>
        r.id === activeRoom.id ? { ...r, completedCount: completedTotal, status: nextStatus } : r
      )
    );

    const batch = writeBatch(db);
    const slotRef = doc(db, 'khatamanRooms', activeRoom.id, 'juzSlots', String(slot.juzNumber));
    const roomRef = doc(db, 'khatamanRooms', activeRoom.id);

    batch.update(slotRef, {
      isCompleted: nextCompleted,
      updatedAt: serverTimestamp(),
    });
    batch.update(roomRef, {
      completedCount: completedTotal,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      setSlots(prevSlots);
      setRooms(prevRooms);
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `khatamanRooms/${activeRoom.id}/juzSlots/${slot.juzNumber}`
      );
    } finally {
      setTogglingJuz(null);
    }
  };

  const handleSaveMeetingLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom) return;
    if (activeRoom.creatorUid !== profile.uid && profile.role !== 'admin') return;

    const clean = roomLinkDraft.trim();
    if (clean && !isSafeExternalUrl(clean)) {
      setLobbyMsg('Link Ngaji Bareng harus diawali https:// atau http:// yang valid.');
      return;
    }

    setSavingMeetingLink(true);
    setLobbyMsg(null);
    try {
      await updateDoc(doc(db, 'khatamanRooms', activeRoom.id), {
        meetingLink: clean.slice(0, 500),
        updatedAt: serverTimestamp(),
      });
      setLobbyMsg(
        clean
          ? 'Link Ngaji Bareng (GMeet/Zoom) berhasil disimpan dan dapat diakses seluruh anggota room.'
          : 'Link Ngaji Bareng dihapus dari room.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `khatamanRooms/${activeRoom.id}`);
    } finally {
      setSavingMeetingLink(false);
    }
  };

  const handleSendReminders = async () => {
    if (!activeRoom || sendingReminder) return;
    setLobbyMsg(null);

    if (unfinishedMembers.length === 0) {
      setLobbyMsg('Belum ada anggota yang perlu diingatkan (semua juz terambil sudah selesai).');
      return;
    }

    setSendingReminder(true);
    try {
      const batch = writeBatch(db);
      const allUnfinishedJuz = unfinishedMembers.flatMap((m) => m.juzList).sort((a, b) => a - b);
      const cleanNote = reminderCustomNote.trim();
      const summaryMsg = cleanNote
        ? cleanNote.slice(0, 300)
        : `Pengingat Khataman "${activeRoom.name}": mohon selesaikan amanah tilawah Juz Anda dan klik "Tandai Selesai".`;

      for (const member of unfinishedMembers) {
        const notifId = `rem_${activeRoom.id}_${member.uid}_${Date.now()}`
          .replace(/[^a-zA-Z0-9_-]/g, '_')
          .slice(0, 128);
        const juzText = member.juzList.map((j) => `Juz ${j}`).join(', ');
        const memberMessage = cleanNote
          ? `${cleanNote.slice(0, 210)} (${juzText})`.slice(0, 300)
          : `Pengingat Khataman "${activeRoom.name}": ${juzText} Anda belum ditandai selesai. Yuk lanjutkan tilawahnya!`.slice(
              0,
              300
            );

        batch.set(doc(db, 'notifications', notifId), {
          id: notifId,
          recipientUid: member.uid,
          senderUid: profile.uid,
          senderName: profile.fullName.slice(0, 100),
          roomId: activeRoom.id,
          roomCode: activeRoom.roomCode,
          roomName: activeRoom.name.slice(0, 100),
          juzNumbers: member.juzList.slice(0, 30),
          message: memberMessage,
          isRead: false,
          createdAt: serverTimestamp(),
        });
      }

      batch.update(doc(db, 'khatamanRooms', activeRoom.id), {
        lastReminderAt: serverTimestamp(),
        lastReminderBy: profile.fullName.slice(0, 100),
        lastReminderMessage: summaryMsg,
        remindedJuzList: allUnfinishedJuz.slice(0, 30),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      const detailSummary = unfinishedMembers
        .map((m) => `${m.name} (Juz ${m.juzList.join(', ')})`)
        .join('; ');
      setReminderCustomNote('');
      setLobbyMsg(
        `Notifikasi pengingat berhasil dikirim ke ${unfinishedMembers.length} anggota: ${detailSummary}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `notifications`);
    } finally {
      setSendingReminder(false);
    }
  };

  const copyWhatsAppReminder = async () => {
    if (!activeRoom) return;
    if (unfinishedMembers.length === 0) {
      setCopiedMsg('Semua juz terambil sudah selesai.');
      return;
    }
    const lines = unfinishedMembers.map(
      (m) => `• ${m.name}: Juz ${m.juzList.join(', ')}`
    );
    const linkPart =
      activeRoom.meetingLink && isSafeExternalUrl(activeRoom.meetingLink)
        ? `\nLink Ngaji Bareng: ${activeRoom.meetingLink}`
        : '';
    const text = `Assalamu'alaikum, pengingat Khataman "${activeRoom.name}" (Kode: ${activeRoom.roomCode}). Anggota yang belum menandai selesai:\n${lines.join('\n')}${linkPart}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsg('Teks pengingat untuk WhatsApp disalin ke clipboard.');
      setTimeout(() => setCopiedMsg(null), 3500);
    } catch {
      setCopiedMsg('Gagal menyalin otomatis.');
    }
  };

  const handleToggleLockRoom = async () => {
    if (!activeRoom) return;
    const batch = writeBatch(db);
    batch.update(doc(db, 'khatamanRooms', activeRoom.id), {
      isLocked: !activeRoom.isLocked,
      updatedAt: serverTimestamp(),
    });
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `khatamanRooms/${activeRoom.id}`);
    }
  };

  const copyInviteLink = async (roomCode: string) => {
    const inviteUrl = `${window.location.origin}/?room=${roomCode}`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedMsg(`Link undangan & kode ${roomCode} disalin.`);
      setTimeout(() => setCopiedMsg(null), 3000);
    } catch {
      setCopiedMsg(`Kode Room: ${roomCode}`);
    }
  };

  const playReminderTone = () => {
    try {
      const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(528, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.8);
    } catch {
      // audio blocked
    }
    if ('Notification' in window && Notification.permission === 'default') {
      void Notification.requestPermission();
    }
    setPrayerPopup('Pengingat adzan aktif! Suara lembut & notifikasi siap mengingatkan menjelang sholat.');
  };

  const filteredSurahs = surahs.filter(
    (s) =>
      s.namaLatin.toLowerCase().includes(surahSearch.toLowerCase()) ||
      String(s.nomor) === surahSearch.trim()
  );

  return (
    <div className="space-y-6">
      {/* Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FBCFE8] bg-white p-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('sholat')}
            className={`min-h-[42px] rounded-xl px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'sholat'
                ? 'bg-[#DB2777] text-white'
                : 'text-[#6B7280] hover:bg-[#FDF2F5] hover:text-[#1F2937]'
            }`}
          >
            Jadwal Sholat
          </button>
          <button
            type="button"
            onClick={() => setSubTab('mushaf')}
            className={`min-h-[42px] rounded-xl px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'mushaf'
                ? 'bg-[#DB2777] text-white'
                : 'text-[#6B7280] hover:bg-[#FDF2F5] hover:text-[#1F2937]'
            }`}
          >
            Mushaf Al-Qur’an
          </button>
          <button
            type="button"
            onClick={() => setSubTab('khataman')}
            className={`min-h-[42px] rounded-xl px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'khataman'
                ? 'bg-[#DB2777] text-white'
                : 'text-[#6B7280] hover:bg-[#FDF2F5] hover:text-[#1F2937]'
            }`}
          >
            Lobi Khataman Bersama
          </button>
        </div>
      </div>

      {prayerPopup && (
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-[#FBCFE8] bg-[#FCE7F3] px-5 py-3.5 text-sm text-[#BE185D]">
          <div className="flex items-center gap-2.5">
            <BellRing className="h-5 w-5 shrink-0" />
            <span className="font-medium">{prayerPopup}</span>
          </div>
          <button
            type="button"
            onClick={() => setPrayerPopup(null)}
            className="text-xs font-bold underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* TAB 1: JADWAL SHOLAT */}
      {subTab === 'sholat' && (
        <div className="rounded-3xl border border-[#FBCFE8] bg-white p-6 sm:p-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold text-[#DB2777]">Jadwal Sholat Otomatis</p>
              <h2 className="mt-1 text-xl font-bold text-[#1F2937]">
                Wilayah: {locationLabel}
              </h2>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setReminderEnabled(!reminderEnabled);
                  if (!reminderEnabled) playReminderTone();
                }}
                className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  reminderEnabled
                    ? 'border-[#DB2777] bg-[#FCE7F3] text-[#BE185D]'
                    : 'border-gray-200 bg-white text-[#6B7280]'
                }`}
              >
                <Bell className="h-4 w-4" />
                {reminderEnabled ? 'Pengingat Aktif' : 'Aktifkan Pengingat'}
              </button>
              <button
                type="button"
                onClick={playReminderTone}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#DB2777] px-4 py-2 text-xs font-semibold text-white hover:bg-[#BE185D] cursor-pointer"
              >
                Tes Nada Pengingat
              </button>
            </div>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { name: 'Subuh', time: timings?.Fajr || '--:--' },
              { name: 'Dzuhur', time: timings?.Dhuhr || '--:--' },
              { name: 'Ashar', time: timings?.Asr || '--:--' },
              { name: 'Maghrib', time: timings?.Maghrib || '--:--' },
              { name: 'Isya', time: timings?.Isha || '--:--' },
            ].map((item) => (
              <div
                key={item.name}
                className="rounded-2xl border border-[#FBCFE8] bg-[#FDF2F5]/65 p-5 text-center"
              >
                <p className="text-xs font-semibold text-[#6B7280]">{item.name}</p>
                <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#BE185D]">
                  {item.time}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: MUSHAF AL-QUR'AN DIGITAL (PER SURAT, PER JUZ, PER HALAMAN) */}
      {subTab === 'mushaf' && (
        <div className="space-y-5">
          {/* 3-Mode Mushaf Tab Selector + Mutabaah Auto-Detection Info */}
          <div className="flex flex-col gap-3 rounded-3xl border border-[#FBCFE8] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex flex-wrap gap-1.5 rounded-xl bg-[#FDF2F5] p-1 border border-[#FCE7F3]">
              {[
                { id: 'surat', label: 'Per Surat' },
                { id: 'juz', label: 'Per Juz' },
                { id: 'halaman', label: 'Per Halaman' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMushafMode(tab.id as 'surat' | 'juz' | 'halaman')}
                  className={`min-h-[38px] rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    mushafMode === tab.id
                      ? 'bg-[#DB2777] text-white'
                      : 'text-[#6B7280] hover:text-[#1F2937]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 rounded-2xl border-2 border-[#DB2777]/35 bg-[#FCE7F3] px-4 py-2.5 shadow-sm">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white shadow-xs">
                <CheckCircle2 className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#9D174D]">
                  Terekam untuk Mutabaah (Standar Mushaf Madinah)
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-sm sm:text-base font-bold text-[#1F2937]">
                    {trackedRange || 'Pilih bacaan untuk mulai merekam'}
                  </strong>
                </div>
                {mushafSession && (
                  <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold text-[#BE185D] tabular-nums">
                    {(mushafSession.ayahCount || 0) >= 1 && (
                      <span className="rounded-md border border-[#FBCFE8] bg-white px-2 py-0.5">
                        {mushafSession.ayahCount} Ayat
                      </span>
                    )}
                    {!mushafSession.isLessThanOnePage &&
                      (mushafSession.pageSpan ?? mushafSession.pagesEstimated) >= 1 && (
                        <span className="rounded-md border border-[#FBCFE8] bg-white px-2 py-0.5">
                          {mushafSession.pageSpan ?? mushafSession.pagesEstimated} Halaman
                        </span>
                      )}
                    {(mushafSession.surahCount || 0) >= 1 && (
                      <span className="rounded-md border border-[#FBCFE8] bg-white px-2 py-0.5">
                        {mushafSession.surahCount} Surat
                      </span>
                    )}
                    {(mushafSession.juzCount || 0) >= 1 && (
                      <span className="rounded-md border border-[#FBCFE8] bg-white px-2 py-0.5">
                        {mushafSession.juzCount} Juz
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* MODE 1: PER SURAT */}
          {mushafMode === 'surat' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="rounded-3xl border border-[#FBCFE8] bg-white p-5 lg:col-span-4 space-y-4">
                <div>
                  <h2 className="text-base font-bold text-[#1F2937]">Daftar 114 Surat</h2>
                  <input
                    type="text"
                    value={surahSearch}
                    onChange={(e) => setSurahSearch(e.target.value)}
                    placeholder="Cari surat atau nomor..."
                    className="mt-2.5 h-10 w-full rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 px-3.5 text-sm outline-none focus:border-[#DB2777]"
                  />
                </div>

                <div>
                  <p className="text-[11px] font-semibold text-[#6B7280]">Lompat Cepat per Juz</p>
                  <div className="mt-1.5 flex max-h-28 flex-wrap gap-1.5 overflow-y-auto pr-1">
                    {JUZ_START_SURAH.map((j) => (
                      <button
                        key={j.juz}
                        type="button"
                        onClick={() => setSelectedSurahNum(j.surah)}
                        title={`Juz ${j.juz}: ${j.label}`}
                        className="rounded-lg border border-[#FBCFE8] bg-[#FDF2F5] px-2.5 py-1 text-xs font-medium text-[#BE185D] hover:bg-[#FCE7F3] cursor-pointer tabular-nums"
                      >
                        Juz {j.juz}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="max-h-[420px] space-y-1 overflow-y-auto pr-1">
                  {filteredSurahs.map((s) => (
                    <button
                      key={s.nomor}
                      type="button"
                      onClick={() => setSelectedSurahNum(s.nomor)}
                      className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                        selectedSurahNum === s.nomor
                          ? 'bg-[#FCE7F3] text-[#BE185D] font-semibold'
                          : 'hover:bg-[#FDF2F5] text-[#1F2937]'
                      }`}
                    >
                      <span className="tabular-nums">
                        {s.nomor}. {s.namaLatin}
                      </span>
                      <span className="text-xs text-[#6B7280] tabular-nums">{s.jumlahAyat} ayat</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-3xl border border-[#FBCFE8] bg-white p-6 sm:p-8 lg:col-span-8">
                {loadingSurah || !surahDetail ? (
                  <div className="py-16 text-center text-sm text-[#6B7280]">
                    {loadingSurah ? 'Memuat ayat Al-Qur’an...' : 'Pilih surat untuk mulai membaca.'}
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#FCE7F3] pb-4">
                      <div>
                        <h2 className="text-xl font-bold text-[#1F2937]">
                          {surahDetail.nomor}. {surahDetail.namaLatin}
                        </h2>
                        <p className="text-xs text-[#6B7280]">
                          {surahDetail.arti} · {surahDetail.jumlahAyat} Ayat
                        </p>
                      </div>
                      <span className="font-arabic text-2xl font-bold text-[#BE185D]">
                        {surahDetail.nama}
                      </span>
                    </div>

                    <div className="max-h-[560px] space-y-5 overflow-y-auto pr-2">
                      {surahDetail.ayat.map((a) => {
                        const surahDisplayName =
                          getMadinahSurah(surahDetail.nomor).namaLatin || surahDetail.namaLatin;
                        const ayahRef = `${surahDisplayName} ${a.nomorAyat}`;
                        const fallbackBounds = getSurahPageBounds(surahDetail.nomor);
                        const ayahPage = surahAyahPages[a.nomorAyat] || fallbackBounds.startPage;
                        const firstAyahPage = surahAyahPages[1] || fallbackBounds.startPage;
                        const ayahJuz = getJuzForSurahAyah(surahDetail.nomor, a.nomorAyat);
                        const firstAyahJuz = getJuzForSurahAyah(surahDetail.nomor, 1);
                        const isMarkedStart = Boolean(
                          mushafSession?.userMarked &&
                            (mushafSession.startSurah
                              ? mushafSession.startSurah === surahDetail.nomor &&
                                mushafSession.startAyah === a.nomorAyat
                              : mushafSession.startLabel === ayahRef)
                        );
                        const isMarkedEnd = Boolean(
                          mushafSession?.userMarked &&
                            (mushafSession.endSurah
                              ? mushafSession.endSurah === surahDetail.nomor &&
                                mushafSession.endAyah === a.nomorAyat
                              : mushafSession.endLabel === ayahRef)
                        );

                        return (
                          <div
                            key={a.nomorAyat}
                            className={`transition-all ${
                              isMarkedStart && isMarkedEnd
                                ? 'rounded-2xl border-2 border-[#DB2777] bg-[#FCE7F3]/75 p-4 shadow-sm'
                                : isMarkedStart
                                  ? 'rounded-2xl border-2 border-[#DB2777]/70 bg-[#FDF2F5] p-4 shadow-sm'
                                  : isMarkedEnd
                                    ? 'rounded-2xl border-2 border-emerald-500/75 bg-emerald-50/75 p-4 shadow-sm'
                                    : 'border-b border-[#FDF2F5] pb-5'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-4">
                              <div className="shrink-0 space-y-1">
                                <span
                                  className={`inline-flex h-8 w-8 items-center justify-center rounded-lg font-mono-tabular text-xs font-bold ${
                                    isMarkedStart
                                      ? 'bg-[#DB2777] text-white'
                                      : isMarkedEnd
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-[#FCE7F3] text-[#BE185D]'
                                  }`}
                                >
                                  {a.nomorAyat}
                                </span>
                                <span className="block text-center text-[10px] font-medium text-[#6B7280] tabular-nums">
                                  Hal. {ayahPage}
                                </span>
                              </div>
                              <p className="font-arabic flex-1 text-right text-2xl text-[#1F2937]">
                                {a.teksArab}
                              </p>
                            </div>
                            <p className="mt-3 text-xs italic text-[#DB2777]">{a.teksLatin}</p>
                            <p className="mt-1.5 text-sm leading-relaxed text-[#4B5563]">
                              {a.teksIndonesia}
                            </p>
                            <div className="mt-3 flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  markAyahPosition(
                                    'surat',
                                    {
                                      surahNum: surahDetail.nomor,
                                      ayahNum: a.nomorAyat,
                                      surahName: surahDisplayName,
                                      page: ayahPage,
                                      juz: ayahJuz,
                                    },
                                    'start',
                                    {
                                      surahNum: surahDetail.nomor,
                                      ayahNum: 1,
                                      surahName: surahDisplayName,
                                      page: firstAyahPage,
                                      juz: firstAyahJuz,
                                    }
                                  )
                                }
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] transition-colors cursor-pointer ${
                                  isMarkedStart
                                    ? 'border-[#DB2777] bg-[#DB2777] font-bold text-white shadow-sm'
                                    : 'border-[#FBCFE8] bg-[#FDF2F5] font-medium text-[#6B7280] hover:text-[#BE185D]'
                                }`}
                              >
                                {isMarkedStart && <Check className="h-3.5 w-3.5" />}
                                {isMarkedStart ? `Mulai Ditandai (${ayahRef})` : `Tandai Mulai (${ayahRef})`}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  markAyahPosition(
                                    'surat',
                                    {
                                      surahNum: surahDetail.nomor,
                                      ayahNum: a.nomorAyat,
                                      surahName: surahDisplayName,
                                      page: ayahPage,
                                      juz: ayahJuz,
                                    },
                                    'end',
                                    {
                                      surahNum: surahDetail.nomor,
                                      ayahNum: 1,
                                      surahName: surahDisplayName,
                                      page: firstAyahPage,
                                      juz: firstAyahJuz,
                                    }
                                  )
                                }
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] transition-colors cursor-pointer ${
                                  isMarkedEnd
                                    ? 'border-emerald-600 bg-emerald-600 font-bold text-white shadow-sm'
                                    : 'border-[#FBCFE8] bg-[#FCE7F3]/70 font-semibold text-[#BE185D] hover:bg-[#FCE7F3]'
                                }`}
                              >
                                {isMarkedEnd && <Check className="h-3.5 w-3.5" />}
                                {isMarkedEnd ? `Terakhir Dibaca (${ayahRef})` : 'Tandai Terakhir Dibaca'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MODE 2: PER JUZ (1–30) */}
          {mushafMode === 'juz' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="rounded-3xl border border-[#FBCFE8] bg-white p-5 lg:col-span-4 space-y-4">
                <div>
                  <h2 className="text-base font-bold text-[#1F2937]">Pilih Juz (1 – 30)</h2>
                  <p className="mt-1 text-xs text-[#6B7280]">
                    Menampilkan seluruh ayat pada Juz terpilih beserta terjemahan Indonesia.
                  </p>
                </div>

                <div className="grid max-h-[480px] grid-cols-2 gap-2 overflow-y-auto pr-1">
                  {JUZ_START_SURAH.map((j) => (
                    <button
                      key={j.juz}
                      type="button"
                      onClick={() => setSelectedJuz(j.juz)}
                      className={`rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                        selectedJuz === j.juz
                          ? 'border-[#DB2777] bg-[#FCE7F3] text-[#BE185D]'
                          : 'border-[#FBCFE8] bg-[#FDF2F5]/50 text-[#1F2937] hover:bg-[#FDF2F5]'
                      }`}
                    >
                      <p className="font-mono-tabular text-xs font-bold">Juz {j.juz}</p>
                      <p className="mt-0.5 truncate text-[11px] text-[#6B7280]">{j.label}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-3xl border border-[#FBCFE8] bg-white p-6 sm:p-8 lg:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#FCE7F3] pb-4">
                  <div>
                    <h2 className="text-xl font-bold text-[#1F2937] tabular-nums">
                      Mushaf Juz {selectedJuz}
                    </h2>
                    <p className="text-xs text-[#6B7280]">
                      Mulai: {JUZ_START_SURAH[selectedJuz - 1]?.label || ''} · {juzAyahs.length} ayat
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={selectedJuz <= 1}
                      onClick={() => setSelectedJuz((j) => Math.max(1, j - 1))}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#FBCFE8] bg-[#FDF2F5] px-3 text-xs font-semibold text-[#BE185D] disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      Juz {Math.max(1, selectedJuz - 1)}
                    </button>
                    <button
                      type="button"
                      disabled={selectedJuz >= 30}
                      onClick={() => setSelectedJuz((j) => Math.min(30, j + 1))}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#FBCFE8] bg-[#FDF2F5] px-3 text-xs font-semibold text-[#BE185D] disabled:opacity-40 cursor-pointer"
                    >
                      Juz {Math.min(30, selectedJuz + 1)}
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {loadingJuz ? (
                  <div className="py-16 text-center text-sm text-[#6B7280]">
                    Memuat ayat Juz {selectedJuz}...
                  </div>
                ) : juzError ? (
                  <div className="py-12 text-center text-sm text-rose-700">{juzError}</div>
                ) : (
                  <div className="mt-5 max-h-[560px] space-y-5 overflow-y-auto pr-2">
                    {juzAyahs.map((a, index) => {
                      const showSurahHeader =
                        index === 0 || juzAyahs[index - 1].surahNumber !== a.surahNumber;
                      const ayahRef = `${a.surahLatin} ${a.numberInSurah}`;
                      const firstJuzAyah = juzAyahs[0];
                      const isMarkedStart = Boolean(
                        mushafSession?.userMarked &&
                          (mushafSession.startSurah
                            ? mushafSession.startSurah === a.surahNumber &&
                              mushafSession.startAyah === a.numberInSurah
                            : mushafSession.startLabel === ayahRef)
                      );
                      const isMarkedEnd = Boolean(
                        mushafSession?.userMarked &&
                          (mushafSession.endSurah
                            ? mushafSession.endSurah === a.surahNumber &&
                              mushafSession.endAyah === a.numberInSurah
                            : mushafSession.endLabel === ayahRef)
                      );

                      return (
                        <div key={a.number} className="space-y-4">
                          {showSurahHeader && (
                            <div className="flex items-center justify-between rounded-2xl border border-[#FBCFE8] bg-[#FCE7F3]/60 px-4 py-3">
                              <span className="text-sm font-bold text-[#BE185D]">
                                {a.surahNumber}. {a.surahLatin}
                              </span>
                              <span className="font-arabic text-lg font-bold text-[#BE185D]">
                                {a.surahName}
                              </span>
                            </div>
                          )}

                          <div
                            className={`transition-all ${
                              isMarkedStart && isMarkedEnd
                                ? 'rounded-2xl border-2 border-[#DB2777] bg-[#FCE7F3]/75 p-4 shadow-sm'
                                : isMarkedStart
                                  ? 'rounded-2xl border-2 border-[#DB2777]/70 bg-[#FDF2F5] p-4 shadow-sm'
                                  : isMarkedEnd
                                    ? 'rounded-2xl border-2 border-emerald-500/75 bg-emerald-50/75 p-4 shadow-sm'
                                    : 'border-b border-[#FDF2F5] pb-5'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-4">
                              <div className="shrink-0 space-y-1">
                                <span
                                  className={`inline-flex h-8 min-w-[2rem] items-center justify-center rounded-lg px-2 font-mono-tabular text-xs font-bold ${
                                    isMarkedStart
                                      ? 'bg-[#DB2777] text-white'
                                      : isMarkedEnd
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-[#FCE7F3] text-[#BE185D]'
                                  }`}
                                >
                                  {a.numberInSurah}
                                </span>
                                <span className="block text-[10px] text-[#6B7280] tabular-nums">
                                  Hal. {a.page}
                                </span>
                              </div>
                              <p className="font-arabic flex-1 text-right text-2xl text-[#1F2937]">
                                {a.arabic}
                              </p>
                            </div>
                            <p className="mt-2.5 text-sm leading-relaxed text-[#4B5563]">
                              {a.translation}
                            </p>
                            <div className="mt-3 flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  markAyahPosition(
                                    'juz',
                                    {
                                      surahNum: a.surahNumber,
                                      ayahNum: a.numberInSurah,
                                      surahName: a.surahLatin,
                                      page: a.page,
                                      juz: a.juz,
                                    },
                                    'start',
                                    {
                                      surahNum: firstJuzAyah.surahNumber,
                                      ayahNum: firstJuzAyah.numberInSurah,
                                      surahName: firstJuzAyah.surahLatin,
                                      page: firstJuzAyah.page,
                                      juz: firstJuzAyah.juz,
                                    }
                                  )
                                }
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] transition-colors cursor-pointer ${
                                  isMarkedStart
                                    ? 'border-[#DB2777] bg-[#DB2777] font-bold text-white shadow-sm'
                                    : 'border-[#FBCFE8] bg-[#FDF2F5] font-medium text-[#6B7280] hover:text-[#BE185D]'
                                }`}
                              >
                                {isMarkedStart && <Check className="h-3.5 w-3.5" />}
                                {isMarkedStart ? `Mulai Ditandai (${ayahRef})` : `Tandai Mulai (${ayahRef})`}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  markAyahPosition(
                                    'juz',
                                    {
                                      surahNum: a.surahNumber,
                                      ayahNum: a.numberInSurah,
                                      surahName: a.surahLatin,
                                      page: a.page,
                                      juz: a.juz,
                                    },
                                    'end',
                                    {
                                      surahNum: firstJuzAyah.surahNumber,
                                      ayahNum: firstJuzAyah.numberInSurah,
                                      surahName: firstJuzAyah.surahLatin,
                                      page: firstJuzAyah.page,
                                      juz: firstJuzAyah.juz,
                                    }
                                  )
                                }
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] transition-colors cursor-pointer ${
                                  isMarkedEnd
                                    ? 'border-emerald-600 bg-emerald-600 font-bold text-white shadow-sm'
                                    : 'border-[#FBCFE8] bg-[#FCE7F3]/70 font-semibold text-[#BE185D] hover:bg-[#FCE7F3]'
                                }`}
                              >
                                {isMarkedEnd && <Check className="h-3.5 w-3.5" />}
                                {isMarkedEnd ? `Terakhir Dibaca (${ayahRef})` : 'Tandai Terakhir Dibaca'}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MODE 3: PER HALAMAN (1–604) */}
          {mushafMode === 'halaman' && (
            <div className="rounded-3xl border border-[#FBCFE8] bg-white p-6 sm:p-8 space-y-6">
              <div className="flex flex-col gap-4 border-b border-[#FCE7F3] pb-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-xl font-bold text-[#1F2937] tabular-nums">
                    Mushaf Halaman {selectedPage} / 604
                  </h2>
                  <p className="text-xs text-[#6B7280]">
                    {pageAyahs.length > 0
                      ? `Juz ${pageAyahs[0].juz} · ${pageAyahs[0].surahLatin} ${pageAyahs[0].numberInSurah} – ${pageAyahs[pageAyahs.length - 1].surahLatin} ${pageAyahs[pageAyahs.length - 1].numberInSurah}`
                      : 'Mushaf standar Madinah (604 halaman)'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={selectedPage <= 1}
                    onClick={() => {
                      const next = Math.max(1, selectedPage - 1);
                      setSelectedPage(next);
                      setPageInput(String(next));
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[#FBCFE8] bg-[#FDF2F5] px-3.5 text-xs font-semibold text-[#BE185D] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Sebelumnya
                  </button>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const parsed = Math.max(1, Math.min(604, Number(pageInput) || 1));
                      setSelectedPage(parsed);
                      setPageInput(String(parsed));
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="number"
                      min={1}
                      max={604}
                      value={pageInput}
                      onChange={(e) => setPageInput(e.target.value)}
                      className="h-10 w-20 rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 px-2.5 text-center font-mono-tabular text-sm font-bold text-[#1F2937] outline-none focus:border-[#DB2777]"
                    />
                    <button
                      type="submit"
                      className="min-h-[40px] rounded-xl bg-[#DB2777] px-3.5 text-xs font-semibold text-white hover:bg-[#BE185D] cursor-pointer"
                    >
                      Buka
                    </button>
                  </form>

                  <button
                    type="button"
                    disabled={selectedPage >= 604}
                    onClick={() => {
                      const next = Math.min(604, selectedPage + 1);
                      setSelectedPage(next);
                      setPageInput(String(next));
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[#FBCFE8] bg-[#FDF2F5] px-3.5 text-xs font-semibold text-[#BE185D] disabled:opacity-40 cursor-pointer"
                  >
                    Berikutnya
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {loadingPage ? (
                <div className="py-16 text-center text-sm text-[#6B7280]">
                  Memuat halaman {selectedPage}...
                </div>
              ) : pageError ? (
                <div className="py-12 text-center text-sm text-rose-700">{pageError}</div>
              ) : (
                <div className="max-h-[580px] space-y-5 overflow-y-auto pr-2">
                  {pageAyahs.map((a, index) => {
                    const showSurahHeader =
                      index === 0 || pageAyahs[index - 1].surahNumber !== a.surahNumber;
                    const ayahRef = `${a.surahLatin} ${a.numberInSurah}`;
                    const firstPageAyah = pageAyahs[0];
                    const lastPageAyah = pageAyahs[pageAyahs.length - 1];
                    const coversWholePageFromFirst = Boolean(
                      firstPageAyah &&
                        lastPageAyah &&
                        a.surahNumber === lastPageAyah.surahNumber &&
                        a.numberInSurah === lastPageAyah.numberInSurah &&
                        mushafSession?.startSurah === firstPageAyah.surahNumber &&
                        mushafSession?.startAyah === firstPageAyah.numberInSurah
                    );
                    const isMarkedStart = Boolean(
                      mushafSession?.userMarked &&
                        (mushafSession.startSurah
                          ? mushafSession.startSurah === a.surahNumber &&
                            mushafSession.startAyah === a.numberInSurah
                          : mushafSession.startLabel === ayahRef)
                    );
                    const isMarkedEnd = Boolean(
                      mushafSession?.userMarked &&
                        (mushafSession.endSurah
                          ? mushafSession.endSurah === a.surahNumber &&
                            mushafSession.endAyah === a.numberInSurah
                          : mushafSession.endLabel === ayahRef)
                    );

                    return (
                      <div key={a.number} className="space-y-4">
                        {showSurahHeader && (
                          <div className="flex items-center justify-between rounded-2xl border border-[#FBCFE8] bg-[#FCE7F3]/60 px-4 py-3">
                            <span className="text-sm font-bold text-[#BE185D]">
                              {a.surahNumber}. {a.surahLatin}
                            </span>
                            <span className="font-arabic text-lg font-bold text-[#BE185D]">
                              {a.surahName}
                            </span>
                          </div>
                        )}

                        <div
                          className={`transition-all ${
                            isMarkedStart && isMarkedEnd
                              ? 'rounded-2xl border-2 border-[#DB2777] bg-[#FCE7F3]/75 p-4 shadow-sm'
                              : isMarkedStart
                                ? 'rounded-2xl border-2 border-[#DB2777]/70 bg-[#FDF2F5] p-4 shadow-sm'
                                : isMarkedEnd
                                  ? 'rounded-2xl border-2 border-emerald-500/75 bg-emerald-50/75 p-4 shadow-sm'
                                  : 'border-b border-[#FDF2F5] pb-5'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-4">
                            <span
                              className={`inline-flex h-8 min-w-[2rem] items-center justify-center rounded-lg px-2 font-mono-tabular text-xs font-bold ${
                                isMarkedStart
                                  ? 'bg-[#DB2777] text-white'
                                  : isMarkedEnd
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-[#FCE7F3] text-[#BE185D]'
                              }`}
                            >
                              {a.numberInSurah}
                            </span>
                            <p className="font-arabic flex-1 text-right text-2xl text-[#1F2937]">
                              {a.arabic}
                            </p>
                          </div>
                          <p className="mt-2.5 text-sm leading-relaxed text-[#4B5563]">
                            {a.translation}
                          </p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                markAyahPosition(
                                  'halaman',
                                  {
                                    surahNum: a.surahNumber,
                                    ayahNum: a.numberInSurah,
                                    surahName: a.surahLatin,
                                    page: selectedPage,
                                    juz: a.juz,
                                  },
                                  'start',
                                  {
                                    surahNum: firstPageAyah.surahNumber,
                                    ayahNum: firstPageAyah.numberInSurah,
                                    surahName: firstPageAyah.surahLatin,
                                    page: selectedPage,
                                    juz: firstPageAyah.juz,
                                  }
                                )
                              }
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] transition-colors cursor-pointer ${
                                isMarkedStart
                                  ? 'border-[#DB2777] bg-[#DB2777] font-bold text-white shadow-sm'
                                  : 'border-[#FBCFE8] bg-[#FDF2F5] font-medium text-[#6B7280] hover:text-[#BE185D]'
                              }`}
                            >
                              {isMarkedStart && <Check className="h-3.5 w-3.5" />}
                              {isMarkedStart ? `Mulai Ditandai (${ayahRef})` : `Tandai Mulai (${ayahRef})`}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                markAyahPosition(
                                  'halaman',
                                  {
                                    surahNum: a.surahNumber,
                                    ayahNum: a.numberInSurah,
                                    surahName: a.surahLatin,
                                    page: selectedPage,
                                    juz: a.juz,
                                  },
                                  'end',
                                  {
                                    surahNum: firstPageAyah.surahNumber,
                                    ayahNum: firstPageAyah.numberInSurah,
                                    surahName: firstPageAyah.surahLatin,
                                    page: selectedPage,
                                    juz: firstPageAyah.juz,
                                  },
                                  coversWholePageFromFirst
                                )
                              }
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] transition-colors cursor-pointer ${
                                isMarkedEnd
                                  ? 'border-emerald-600 bg-emerald-600 font-bold text-white shadow-sm'
                                  : 'border-[#FBCFE8] bg-[#FCE7F3]/70 font-semibold text-[#BE185D] hover:bg-[#FCE7F3]'
                              }`}
                            >
                              {isMarkedEnd && <Check className="h-3.5 w-3.5" />}
                              {isMarkedEnd ? `Terakhir Dibaca (${ayahRef})` : 'Tandai Terakhir Dibaca'}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: LOBI KHATAMAN BERSAMA */}
      {subTab === 'khataman' && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Create Room */}
            <form
              onSubmit={(e) => void handleCreateRoom(e)}
              className="rounded-3xl border border-[#FBCFE8] bg-white p-6 lg:col-span-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#1F2937]">Buat Room Khataman Baru</h2>
                <Plus className="h-4 w-4 text-[#DB2777]" />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1F2937]">
                  Nama Kelompok / Room
                </label>
                <input
                  type="text"
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  placeholder="Contoh: Khataman Jumat Halaqah Mawar"
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 px-3.5 text-sm outline-none focus:border-[#DB2777]"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#1F2937]">
                    Target Selesai (Hari)
                  </label>
                  <select
                    value={newTargetDays}
                    onChange={(e) => setNewTargetDays(Number(e.target.value))}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 px-3 text-sm outline-none focus:border-[#DB2777]"
                  >
                    <option value={1}>1 Hari (One Day Khatam)</option>
                    <option value={3}>3 Hari</option>
                    <option value={7}>7 Hari (Sepekan)</option>
                    <option value={14}>14 Hari</option>
                    <option value={30}>30 Hari</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#1F2937]">
                    Kuota Anggota &amp; Pembagian Juz
                  </label>
                  <select
                    value={newMemberCap}
                    onChange={(e) => setNewMemberCap(Number(e.target.value))}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 px-3 text-sm outline-none focus:border-[#DB2777]"
                  >
                    <option value={30}>30 orang (@ 1 Juz)</option>
                    <option value={15}>15 orang (@ 2 Juz)</option>
                    <option value={10}>10 orang (@ 3 Juz)</option>
                    <option value={6}>6 orang (@ 5 Juz)</option>
                    <option value={5}>5 orang (@ 6 Juz)</option>
                    <option value={3}>3 orang (@ 10 Juz)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1F2937]">
                  Link Ngaji Bareng (GMeet/Zoom){' '}
                  <span className="font-normal text-[#6B7280]">(Opsional)</span>
                </label>
                <div className="relative mt-1.5">
                  <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
                  <input
                    type="url"
                    value={newMeetingLink}
                    onChange={(e) => setNewMeetingLink(e.target.value)}
                    placeholder="https://meet.google.com/... atau https://zoom.us/j/..."
                    className="h-11 w-full rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 pl-10 pr-3.5 text-sm outline-none focus:border-[#DB2777]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={creatingRoom}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#DB2777] px-5 text-sm font-semibold text-white hover:bg-[#BE185D] disabled:opacity-60 cursor-pointer"
              >
                <BookOpen className="h-4 w-4" />
                {creatingRoom ? 'Menyiapkan 30 Juz...' : 'Buat Room Khataman'}
              </button>
            </form>

            {/* Join Room by Code + Available Rooms */}
            <div className="rounded-3xl border border-[#FBCFE8] bg-white p-6 lg:col-span-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#1F2937]">Gabung Room Khataman</h2>
                <Users className="h-4 w-4 text-[#DB2777]" />
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  placeholder="Masukkan Kode Room (misal: AB12CD)"
                  className="h-11 flex-1 rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 px-3.5 font-mono-tabular text-sm uppercase outline-none focus:border-[#DB2777]"
                />
                <button
                  type="button"
                  onClick={handleJoinByCode}
                  className="min-h-[44px] rounded-xl bg-[#BE185D] px-5 text-sm font-semibold text-white hover:bg-[#9D174D] cursor-pointer"
                >
                  Masuk
                </button>
              </div>

              <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {rooms.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#6B7280]">
                    Belum ada room khataman aktif. Buat room pertama di sebelah kiri!
                  </p>
                ) : (
                  rooms.map((room) => {
                    const statusMeta = getRoomStatusMeta(room);
                    return (
                      <button
                        key={room.id}
                        type="button"
                        onClick={() => setActiveRoomId(room.id)}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer ${
                          activeRoomId === room.id
                            ? 'border-[#DB2777] bg-[#FCE7F3]/70'
                            : 'border-[#FBCFE8] bg-[#FDF2F5]/40 hover:bg-[#FCE7F3]/40'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#1F2937]">{room.name}</p>
                          <p className="text-xs text-[#6B7280] tabular-nums">
                            Kode: <strong className="font-mono-tabular">{room.roomCode}</strong> ·{' '}
                            {room.targetDays} hari · {room.claimedCount}/30 terambil ·{' '}
                            {room.completedCount}/30 selesai
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {lobbyMsg && (
            <div className="rounded-xl border border-[#FBCFE8] bg-[#FCE7F3] px-4 py-3 text-sm font-medium text-[#BE185D]">
              {lobbyMsg}
            </div>
          )}

          {/* Active Room 30 Juz Grid */}
          {activeRoom && (() => {
            const activeStatusMeta = getRoomStatusMeta(activeRoom, effectiveClaimedCount);
            const canManageRoom =
              activeRoom.creatorUid === profile.uid || profile.role === 'admin';
            const hasSafeMeetingLink =
              Boolean(activeRoom.meetingLink) &&
              isSafeExternalUrl(activeRoom.meetingLink || '');

            return (
              <div className="rounded-3xl border border-[#FBCFE8] bg-white p-6 sm:p-8 space-y-6">
                <div className="flex flex-col gap-4 border-b border-[#FCE7F3] pb-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-semibold text-[#DB2777]">
                        Lobi Room · Kode:{' '}
                        <span className="font-mono-tabular">{activeRoom.roomCode}</span>
                      </p>
                      <span
                        className={`rounded-lg border px-2.5 py-0.5 text-[11px] font-semibold ${activeStatusMeta.badgeClass}`}
                      >
                        {activeStatusMeta.label}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-xl font-bold text-[#1F2937]">{activeRoom.name}</h3>
                    <p className="mt-1 text-xs text-[#6B7280] tabular-nums">
                      Pembuat: {activeRoom.creatorName} · Target {activeRoom.targetDays} hari ·
                      Kapasitas {activeRoom.memberCapacity} orang (@ {activeRoom.juzPerMember} Juz) ·
                      Terisi{' '}
                      <strong className="text-[#1F2937]">{effectiveClaimedCount}/30 Juz</strong> ·
                      Selesai{' '}
                      <strong className="text-[#BE185D]">{effectiveCompletedCount}/30 Juz</strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void copyInviteLink(activeRoom.roomCode)}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#FBCFE8] bg-[#FDF2F5] px-4 py-2 text-xs font-semibold text-[#BE185D] hover:bg-[#FCE7F3] cursor-pointer"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Salin Link Undangan
                    </button>

                    {!activeRoom.isLocked && effectiveClaimedCount < 30 && (
                      <button
                        type="button"
                        disabled={claimingJuz !== null}
                        onClick={() => void handleRandomClaim()}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#DB2777] px-4 py-2 text-xs font-semibold text-white hover:bg-[#BE185D] disabled:opacity-60 cursor-pointer"
                      >
                        <Shuffle className="h-3.5 w-3.5" />
                        Acak / Dipilihkan Sistem
                      </button>
                    )}

                    {canManageRoom && (
                      <button
                        type="button"
                        onClick={() => void handleToggleLockRoom()}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-[#1F2937] hover:bg-gray-50 cursor-pointer"
                      >
                        {activeRoom.isLocked ? (
                          <>
                            <Unlock className="h-3.5 w-3.5" />
                            Buka Room
                          </>
                        ) : (
                          <>
                            <Lock className="h-3.5 w-3.5" />
                            Kunci / Tutup Room
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {copiedMsg && (
                  <p className="text-xs font-semibold text-emerald-700">{copiedMsg}</p>
                )}

                {/* Link Ngaji Bareng (GMeet/Zoom) & Kirim Pengingat */}
                <div className="grid gap-4 lg:grid-cols-2">
                  {/* Card A: Link Ngaji Bareng (GMeet/Zoom) */}
                  <div className="rounded-2xl border border-[#FBCFE8] bg-[#FDF2F5]/65 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Video className="h-4 w-4 text-[#DB2777]" />
                        <p className="text-xs font-bold text-[#1F2937]">
                          Link Ngaji Bareng (GMeet/Zoom) · Opsional
                        </p>
                      </div>
                      {hasSafeMeetingLink && (
                        <a
                          href={activeRoom.meetingLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-[#DB2777] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#BE185D]"
                        >
                          <ExternalLink className="h-3 w-3" />
                          Gabung Ngaji
                        </a>
                      )}
                    </div>

                    {hasSafeMeetingLink ? (
                      <p className="truncate rounded-xl border border-[#FBCFE8] bg-white px-3 py-2 text-xs text-[#BE185D]">
                        {activeRoom.meetingLink}
                      </p>
                    ) : (
                      <p className="text-xs text-[#6B7280]">
                        Belum ada link GMeet/Zoom untuk sesi ngaji bareng di room ini.
                      </p>
                    )}

                    {canManageRoom && (
                      <form
                        onSubmit={(e) => void handleSaveMeetingLink(e)}
                        className="flex flex-wrap gap-2"
                      >
                        <input
                          type="url"
                          value={roomLinkDraft}
                          onChange={(e) => setRoomLinkDraft(e.target.value)}
                          placeholder="Tempel link GMeet / Zoom di sini..."
                          className="h-10 min-w-[180px] flex-1 rounded-xl border border-[#FBCFE8] bg-white px-3 text-xs text-[#1F2937] outline-none focus:border-[#DB2777]"
                        />
                        <button
                          type="submit"
                          disabled={savingMeetingLink}
                          className="min-h-[40px] rounded-xl bg-[#BE185D] px-3.5 text-xs font-semibold text-white hover:bg-[#9D174D] disabled:opacity-60 cursor-pointer"
                        >
                          {savingMeetingLink ? 'Menyimpan...' : 'Simpan Link'}
                        </button>
                      </form>
                    )}
                  </div>

                  {/* Card B: Kirim Pengingat Anggota */}
                  <div className="rounded-2xl border border-[#FBCFE8] bg-[#FDF2F5]/65 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <BellRing className="h-4 w-4 text-[#DB2777]" />
                        <p className="text-xs font-bold text-[#1F2937]">
                          Kirim Pengingat Tilawah
                        </p>
                      </div>
                      <span className="text-[11px] font-semibold text-[#BE185D] tabular-nums">
                        {unfinishedMembers.length > 0
                          ? `${unfinishedMembers.length} anggota belum selesai`
                          : 'Semua juz terambil selesai'}
                      </span>
                    </div>

                    <p className="text-xs text-[#6B7280] leading-relaxed">
                      {unfinishedMembers.length > 0
                        ? `Belum selesai: ${unfinishedMembers
                            .map((m) => `${m.name} (Juz ${m.juzList.join(', ')})`)
                            .join(' · ')}`
                        : 'Belum ada anggota yang menunggak penyelesaian juz pada room ini.'}
                    </p>

                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={reminderCustomNote}
                        onChange={(e) => setReminderCustomNote(e.target.value)}
                        placeholder="Pesan pengingat opsional..."
                        className="h-10 min-w-[160px] flex-1 rounded-xl border border-[#FBCFE8] bg-white px-3 text-xs text-[#1F2937] outline-none focus:border-[#DB2777]"
                      />
                      <button
                        type="button"
                        disabled={sendingReminder || unfinishedMembers.length === 0}
                        onClick={() => void handleSendReminders()}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#DB2777] px-3.5 text-xs font-semibold text-white hover:bg-[#BE185D] disabled:opacity-50 cursor-pointer"
                      >
                        <Send className="h-3.5 w-3.5" />
                        {sendingReminder ? 'Mengirim...' : 'Kirim Pengingat'}
                      </button>
                      <button
                        type="button"
                        disabled={unfinishedMembers.length === 0}
                        onClick={() => void copyWhatsAppReminder()}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[#FBCFE8] bg-white px-3 text-xs font-semibold text-[#BE185D] hover:bg-[#FCE7F3] disabled:opacity-50 cursor-pointer"
                        title="Salin pesan pengingat untuk WhatsApp"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        WA
                      </button>
                    </div>

                    {activeRoom.lastReminderMessage && (
                      <div className="rounded-xl border border-[#FBCFE8] bg-white px-3 py-2 text-[11px] text-[#4B5563]">
                        <strong className="text-[#BE185D]">
                          Pengingat terakhir ({activeRoom.lastReminderBy || 'Anggota'}):
                        </strong>{' '}
                        {activeRoom.lastReminderMessage}
                      </div>
                    )}
                  </div>
                </div>

                {/* Progress Bar */}
                <div>
                  <div className="flex items-center justify-between text-xs font-medium text-[#6B7280] tabular-nums">
                    <span>Progres Khataman Bersama</span>
                    <span>
                      {Math.round((effectiveCompletedCount / 30) * 100)}% selesai ·{' '}
                      {effectiveClaimedCount}/30 juz terisi
                    </span>
                  </div>
                  <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full bg-[#FDF2F5]">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                      style={{
                        width: `${Math.round((effectiveCompletedCount / 30) * 100)}%`,
                      }}
                    />
                  </div>
                </div>

                {/* 30 Juz Grid */}
                <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
                  {slots.map((slot) => {
                    const isMine = slot.assignedUid === profile.uid;
                    const isEmpty = slot.assignedUid === '';

                    return (
                      <div
                        key={slot.juzNumber}
                        className={`flex flex-col justify-between rounded-2xl border p-4 transition-colors ${
                          slot.isCompleted
                            ? 'border-emerald-200 bg-emerald-50/70'
                            : isMine
                              ? 'border-[#DB2777] bg-[#FCE7F3]/50'
                              : 'border-[#FBCFE8] bg-[#FDF2F5]/40'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="font-mono-tabular text-sm font-bold text-[#1F2937]">
                              Juz {slot.juzNumber}
                            </span>
                            {slot.isCompleted && (
                              <Check className="h-4 w-4 text-emerald-700" />
                            )}
                          </div>
                          <p
                            className={`mt-1 truncate text-xs ${
                              isEmpty ? 'text-[#6B7280]' : 'font-semibold text-[#1F2937]'
                            }`}
                          >
                            {isEmpty ? 'Slot tersedia' : slot.assignedName}
                          </p>
                        </div>

                        <div className="mt-3">
                          {isEmpty ? (
                            <button
                              type="button"
                              disabled={activeRoom.isLocked || claimingJuz === slot.juzNumber}
                              onClick={() => void handleClaimSlot(slot.juzNumber)}
                              className="w-full min-h-[36px] rounded-lg border border-[#FBCFE8] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#BE185D] hover:bg-[#FCE7F3] disabled:opacity-50 cursor-pointer"
                            >
                              {activeRoom.isLocked
                                ? 'Terkunci'
                                : claimingJuz === slot.juzNumber
                                  ? 'Memilih...'
                                  : 'Pilih Juz Ini'}
                            </button>
                          ) : isMine ? (
                            <button
                              type="button"
                              disabled={togglingJuz === slot.juzNumber}
                              onClick={() => void handleToggleComplete(slot)}
                              className={`w-full min-h-[36px] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60 cursor-pointer ${
                                slot.isCompleted
                                  ? 'bg-emerald-600 hover:bg-emerald-700'
                                  : 'bg-[#DB2777] hover:bg-[#BE185D]'
                              }`}
                            >
                              {slot.isCompleted ? 'Selesai ✓' : 'Tandai Selesai'}
                            </button>
                          ) : (
                            <span className="block py-1.5 text-center text-[11px] font-medium text-[#6B7280]">
                              {slot.isCompleted ? 'Selesai dibaca' : 'Sedang dibaca'}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
};
