import type { Timestamp } from 'firebase/firestore';
import { calculateMadinahReadingStats } from './utils/quranMadinah';

export type UserRole = 'admin' | 'mentee';

export interface AvatarConfig {
  gender: 'akhwat' | 'ikhwan';
  headColor: string;
  outfitColor: string;
  glasses: boolean;
  frameId: string;
}

export interface UserProfile {
  uid: string;
  username: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  recoveryEmail: string;
  xp: number;
  level: number;
  currentStreak: number;
  bestStreak: number;
  lastMutabaahDate: string;
  badges: string[];
  avatar: AvatarConfig;
  unlockedFrames: string[];
  lastActiveAt: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type MeetingMode = 'offline' | 'online' | 'holiday';

export interface MeetingSettings {
  mode: MeetingMode;
  title: string;
  targetLat: number;
  targetLng: number;
  radiusMeters: number;
  minAttendancePct: number;
  totalScheduledSessions: number;
  updatedBy: string;
  updatedAt: Timestamp | null;
}

export type AttendanceStatus = 'hadir' | 'online' | 'izin' | 'sakit' | 'alpha';
export type AttendanceApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface AttendanceRecord {
  id: string;
  uid: string;
  userName: string;
  sessionDate: string;
  mode: 'offline' | 'online' | 'admin_manual';
  status: AttendanceStatus;
  approvalStatus?: AttendanceApprovalStatus;
  distanceMeters: number;
  latitude: number;
  longitude: number;
  photoDataUrl: string;
  notes: string;
  createdAt: Timestamp | null;
}

export interface AttendanceSession {
  id: string;
  sessionDate: string;
  title: string;
  mode: MeetingMode;
  waktuMulaiPresensi: Timestamp | null;
  startedByUid: string;
  startedByName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface PrayersChecklist {
  subuh: boolean;
  dzuhur: boolean;
  ashar: boolean;
  maghrib: boolean;
  isya: boolean;
}

export type HaidDayStatus = 'none' | 'active' | 'suci';
export type FastingType = 'none' | 'sunnah' | 'qadha';
export type RamadanFastingStatus = 'none' | 'puasa' | 'uzur_haid';

export interface MutabaahEntry {
  id: string;
  uid: string;
  date: string;
  prayers: PrayersChecklist;
  sunnahFasting: boolean;
  fastingType?: FastingType;
  ramadanFastingStatus?: RamadanFastingStatus;
  istighfarCount: number;
  tilawahPages: number;
  tilawahAyat?: number;
  isHaid?: boolean;
  haidStartAt?: string;
  haidStatus?: HaidDayStatus;
  haidSuciAt?: string;
  tilawahDetail?: string;
  tilawahSource?: 'manual' | 'mushaf';
  xpEarned: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type SubmissionStatus = 'submitted' | 'reviewed' | 'revision';

export interface TaskSubmission {
  id: string;
  uid: string;
  userName: string;
  title: string;
  description: string;
  taskLink?: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  fileDataUrl: string;
  chunkCount?: number;
  status: SubmissionStatus;
  score: number;
  adminFeedback: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface SubmissionChunk {
  id: string;
  uid: string;
  index: number;
  data: string;
}

export interface GameStage {
  posTitle: string;
  type: 'case_study' | 'sequence';
  prompt: string;
  options: string[];
  correctAnswer: number | number[];
  explanation: string;
}

export interface CustomGame {
  id: string;
  title: string;
  topic: string;
  description: string;
  xpReward: number;
  isPublished: boolean;
  stages: GameStage[];
  createdBy: string;
  createdAt: Timestamp | null;
}

export type ProposalStatus = 'pending' | 'approved' | 'rejected';

export interface GameProposal {
  id: string;
  uid: string;
  userName: string;
  title: string;
  topic: string;
  description: string;
  xpReward: number;
  stages: GameStage[];
  status: ProposalStatus;
  adminNote: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface GameScore {
  id: string;
  uid: string;
  userName: string;
  gameId: string;
  gameTitle: string;
  score: number;
  xpEarned: number;
  feedbackTier: 'low' | 'medium' | 'high';
  createdAt: Timestamp | null;
}

export type KhatamanRoomStatus = 'open' | 'full_in_progress' | 'completed';

export interface KhatamanRoom {
  id: string;
  roomCode: string;
  name: string;
  targetDays: number;
  memberCapacity: number;
  juzPerMember: number;
  isLocked: boolean;
  isPublished: boolean;
  status?: KhatamanRoomStatus;
  meetingLink?: string;
  creatorUid: string;
  creatorName: string;
  completedCount: number;
  claimedCount: number;
  lastReminderAt?: Timestamp | null;
  lastReminderBy?: string;
  lastReminderMessage?: string;
  remindedJuzList?: number[];
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface KhatamanSlot {
  juzNumber: number;
  assignedUid: string;
  assignedName: string;
  isCompleted: boolean;
  updatedAt: Timestamp | null;
}

export interface KhatamanNotification {
  id: string;
  recipientUid: string;
  senderUid: string;
  senderName: string;
  roomId: string;
  roomCode: string;
  roomName: string;
  juzNumbers: number[];
  message: string;
  isRead: boolean;
  createdAt: Timestamp | null;
}

export interface ActivityLog {
  id: string;
  uid: string;
  userName: string;
  event: 'login' | 'app_open' | 'check_in' | 'mutabaah' | 'game' | 'task';
  detail: string;
  createdAt: Timestamp | null;
}

export const SUPER_ADMIN_EMAIL = '0110324031@student.nurulfikri.ac.id';
export const SUPER_ADMIN_EMAILS = [
  '0110324031@student.nurulfikri.ac.id',
  'salmakarimah14@gmail.com',
];
export const SYNTHETIC_DOMAIN = 'halaqahspace.app';

export const ATTENDANCE_PRESENT_WINDOW_MS = 3 * 60 * 60 * 1000;
export const ATTENDANCE_CLAIM_WINDOW_MS = 24 * 60 * 60 * 1000;

export function formatWibTime(ms: number): string {
  const str = new Date(ms).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  });
  return `${str.replace(':', '.')} WIB`;
}

export function formatCountdownHMS(remainingMs: number): string {
  const safe = Math.max(0, Math.floor(remainingMs / 1000));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const MAX_TASK_FILE_BYTES = 25 * 1024 * 1024;

export function isSafeExternalUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSuperAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return SUPER_ADMIN_EMAILS.some((e) => e.toLowerCase() === normalized);
}

export function usernameToAuthEmail(input: string): string {
  const trimmed = input.trim().toLowerCase();
  if (trimmed.includes('@')) return trimmed;
  return `${trimmed}@${SYNTHETIC_DOMAIN}`;
}

export function calculateLevel(xp: number): number {
  return Math.max(1, Math.floor(xp / 150) + 1);
}

export function xpForNextLevel(level: number): number {
  return level * 150;
}

export function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayDateString(): string {
  return formatDateKey(new Date());
}

export function getYesterdayDateString(): string {
  const now = new Date();
  now.setDate(now.getDate() - 1);
  return formatDateKey(now);
}

export const HIJRI_MONTH_NAMES = [
  'Muharram',
  'Safar',
  'Rabiul Awal',
  'Rabiul Akhir',
  'Jumadil Awal',
  'Jumadil Akhir',
  'Rajab',
  'Sya’ban',
  'Ramadhan',
  'Syawal',
  'Dzulqa’dah',
  'Dzulhijjah',
];

export interface HijriDateInfo {
  day: number;
  monthNumber: number;
  monthName: string;
  year: number;
  formatted: string;
}

export function getHijriInfo(date: Date): HijriDateInfo {
  const safeDate = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0);
  const locales = ['en-u-ca-islamic-umalqura', 'en-u-ca-islamic-civil', 'en-u-ca-islamic'];

  for (const loc of locales) {
    try {
      const formatter = new Intl.DateTimeFormat(loc, {
        day: 'numeric',
        month: 'numeric',
        year: 'numeric',
      });
      const parts = formatter.formatToParts(safeDate);
      const dayVal = parseInt((parts.find((p) => p.type === 'day')?.value || '').replace(/\D/g, ''), 10);
      const monthVal = parseInt((parts.find((p) => p.type === 'month')?.value || '').replace(/\D/g, ''), 10);
      const yearVal = parseInt((parts.find((p) => p.type === 'year')?.value || '').replace(/\D/g, ''), 10);

      if (dayVal >= 1 && dayVal <= 30 && monthVal >= 1 && monthVal <= 12 && yearVal >= 1300) {
        const monthName = HIJRI_MONTH_NAMES[monthVal - 1] || `Bulan ${monthVal}`;
        return {
          day: dayVal,
          monthNumber: monthVal,
          monthName,
          year: yearVal,
          formatted: `${dayVal} ${monthName} ${yearVal} H`,
        };
      }
    } catch {
      // try next calendar locale
    }
  }

  return {
    day: 1,
    monthNumber: 1,
    monthName: 'Muharram',
    year: 1448,
    formatted: '1 Muharram 1448 H',
  };
}

export function isYaumulBidhDay(hijriDay: number): boolean {
  return hijriDay === 13 || hijriDay === 14 || hijriDay === 15;
}

export function isRamadanDate(date: Date = new Date()): boolean {
  return getHijriInfo(date).monthNumber === 9;
}

export interface RamadanPeriodInfo {
  isRamadan: boolean;
  hijri: HijriDateInfo;
  targetHijriYear: number;
  startDateStr: string;
  endDateStr: string;
  startLabelId: string;
  endLabelId: string;
}

export function getRamadanPeriodInfo(baseDate: Date = new Date()): RamadanPeriodInfo {
  const safeBase = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), 12, 0, 0);
  const hijri = getHijriInfo(safeBase);
  const isRamadan = hijri.monthNumber === 9;
  const targetHijriYear = hijri.monthNumber <= 9 ? hijri.year : hijri.year + 1;

  // Dynamically locate the Gregorian start & end dates of targetHijriYear's Ramadhan (month 9)
  let startD: Date | null = null;
  let endD: Date | null = null;

  for (let offset = -45; offset <= 390; offset += 1) {
    const d = new Date(safeBase.getFullYear(), safeBase.getMonth(), safeBase.getDate() + offset, 12, 0, 0);
    const info = getHijriInfo(d);
    if (info.year === targetHijriYear && info.monthNumber === 9) {
      if (!startD) startD = d;
      endD = d;
    } else if (startD && endD) {
      break;
    }
  }

  const fmtId = (d: Date) =>
    d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

  const resolvedStart = startD || safeBase;
  const resolvedEnd = endD || resolvedStart;

  return {
    isRamadan,
    hijri,
    targetHijriYear,
    startDateStr: formatDateKey(resolvedStart),
    endDateStr: formatDateKey(resolvedEnd),
    startLabelId: fmtId(resolvedStart),
    endLabelId: fmtId(resolvedEnd),
  };
}

export function isMutabaahStreakValid(entry: MutabaahEntry): boolean {
  const anyPrayer = Object.values(entry.prayers || {}).some(Boolean);
  const hasHaidUzur =
    Boolean(entry.isHaid) || entry.haidStatus === 'active' || entry.haidStatus === 'suci';
  const hasRamadanFasting =
    entry.ramadanFastingStatus === 'puasa' || entry.ramadanFastingStatus === 'uzur_haid';
  const hasSunnahOrQadha =
    entry.fastingType === 'sunnah' ||
    entry.fastingType === 'qadha' ||
    Boolean(entry.sunnahFasting);
  return (
    anyPrayer ||
    hasHaidUzur ||
    hasRamadanFasting ||
    hasSunnahOrQadha ||
    (entry.istighfarCount || 0) > 0 ||
    (entry.tilawahPages || 0) > 0 ||
    (entry.tilawahAyat || 0) > 0
  );
}

export interface MushafReadingSession {
  date: string;
  mode: 'surat' | 'juz' | 'halaman';
  startLabel: string;
  endLabel: string;
  startSurah?: number;
  startAyah?: number;
  startPage?: number;
  startJuz?: number;
  endSurah?: number;
  endAyah?: number;
  endPage?: number;
  endJuz?: number;
  surahCount?: number;
  ayahCount?: number;
  pageSpan?: number;
  juzCount?: number;
  isLessThanOnePage?: boolean;
  detailBadge?: string;
  summaryText?: string;
  userMarked?: boolean;
  pagesEstimated: number;
  pagesVisited: number[];
  updatedAt: string;
}

export const MUSHAF_UPDATED_EVENT = 'halaqah:mushaf-updated';

export function saveMushafReading(
  uid: string,
  params: {
    mode: 'surat' | 'juz' | 'halaman';
    startLabel: string;
    endLabel?: string;
    startSurah?: number;
    startAyah?: number;
    startPage?: number;
    startJuz?: number;
    startSurahName?: string;
    endSurah?: number;
    endAyah?: number;
    endPage?: number;
    endJuz?: number;
    endSurahName?: string;
    pageNumber?: number;
    pagesEstimated?: number;
    isFullPageSelection?: boolean;
    resetStart?: boolean;
    userMarked?: boolean;
    isAutoLoad?: boolean;
  }
): MushafReadingSession {
  const today = getTodayDateString();
  const key = `halaqah_mushaf_reading_${uid}`;
  let existing: MushafReadingSession | null = null;

  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as MushafReadingSession;
      if (parsed && parsed.date === today) {
        existing = parsed;
      }
    }
  } catch {
    existing = null;
  }

  // If user already manually marked a reading range today, mere navigation (auto-load) preserves it
  if (params.isAutoLoad && existing?.userMarked) {
    return existing;
  }

  const isReset = Boolean(params.resetStart) || Boolean(params.isAutoLoad);
  const visitedSet = new Set<number>(
    isReset
      ? []
      : existing?.mode === params.mode
        ? existing.pagesVisited || []
        : []
  );
  if (typeof params.pageNumber === 'number' && params.pageNumber >= 1 && params.pageNumber <= 604) {
    visitedSet.add(params.pageNumber);
  }
  const pagesVisited = Array.from(visitedSet).sort((a, b) => a - b);

  const startSurah =
    !existing || isReset
      ? params.startSurah
      : existing.startSurah ?? params.startSurah;
  const startAyah =
    !existing || isReset
      ? params.startAyah
      : existing.startAyah ?? params.startAyah;
  const startPage =
    !existing || isReset
      ? params.startPage ?? params.pageNumber
      : existing.startPage ?? params.startPage ?? params.pageNumber;
  const startJuz =
    !existing || isReset
      ? params.startJuz
      : existing.startJuz ?? params.startJuz;

  const endSurah =
    params.endSurah ?? (!existing || isReset ? startSurah : existing.endSurah ?? startSurah);
  const endAyah =
    params.endAyah ?? (!existing || isReset ? startAyah : existing.endAyah ?? startAyah);
  const endPage =
    params.endPage ?? params.pageNumber ?? (!existing || isReset ? startPage : existing.endPage ?? startPage);
  const endJuz =
    params.endJuz ?? (!existing || isReset ? startJuz : existing.endJuz ?? startJuz);

  let startLabel =
    !existing || isReset
      ? params.startLabel
      : existing.startLabel || params.startLabel;
  let endLabel = params.endLabel || params.startLabel;

  let surahCount: number | undefined;
  let ayahCount: number | undefined;
  let pageSpan: number | undefined;
  let juzCount: number | undefined;
  let isLessThanOnePage: boolean | undefined;
  let detailBadge: string | undefined;
  let summaryText: string | undefined;
  let pagesEstimated: number;

  if (
    typeof startSurah === 'number' &&
    typeof startAyah === 'number' &&
    typeof endSurah === 'number' &&
    typeof endAyah === 'number'
  ) {
    const stats = calculateMadinahReadingStats({
      startSurah,
      startAyah,
      endSurah,
      endAyah,
      startPage,
      endPage,
      startJuz,
      endJuz,
      startSurahName: params.startSurahName,
      endSurahName: params.endSurahName,
      isFullPageSelection: params.isFullPageSelection,
    });
    surahCount = stats.surahCount;
    ayahCount = stats.ayahCount;
    pageSpan = stats.pageSpan;
    juzCount = stats.juzCount;
    isLessThanOnePage = stats.isLessThanOnePage;
    pagesEstimated = stats.mutabaahPages;
    detailBadge = stats.detailBadge;
    summaryText = stats.summaryText;
    // Keep clean normalized label when calculated
    if (stats.rangeLabel) {
      if (stats.startSurah === stats.endSurah) {
        startLabel = `${params.startSurahName || stats.rangeLabel.split(' ')[0]} ${stats.startAyah}`;
        endLabel = `${params.endSurahName || stats.rangeLabel.split(' ')[0]} ${stats.endAyah}`;
      }
    }
  } else if (
    typeof startPage === 'number' &&
    startPage >= 1 &&
    startPage <= 604 &&
    typeof endPage === 'number' &&
    endPage >= 1 &&
    endPage <= 604
  ) {
    pagesEstimated = Math.max(1, Math.abs(endPage - startPage) + 1);
  } else if (typeof params.pagesEstimated === 'number' && params.pagesEstimated >= 0.5) {
    pagesEstimated = params.pagesEstimated;
  } else if (pagesVisited.length > 0) {
    pagesEstimated = pagesVisited.length;
  } else {
    pagesEstimated = 1;
  }

  const next: MushafReadingSession = {
    date: today,
    mode: params.mode,
    startLabel,
    endLabel,
    startSurah,
    startAyah,
    startPage,
    startJuz,
    endSurah,
    endAyah,
    endPage,
    endJuz,
    surahCount,
    ayahCount,
    pageSpan,
    juzCount,
    isLessThanOnePage,
    detailBadge,
    summaryText,
    userMarked: params.userMarked ?? (isReset ? false : existing?.userMarked ?? false),
    pagesEstimated,
    pagesVisited,
    updatedAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(key, JSON.stringify(next));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(MUSHAF_UPDATED_EVENT, { detail: { uid, session: next } }));
    }
  } catch {
    // ignore storage quota error
  }

  return next;
}

export function loadTodayMushafReading(uid: string): MushafReadingSession | null {
  const today = getTodayDateString();
  try {
    const raw = localStorage.getItem(`halaqah_mushaf_reading_${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MushafReadingSession;
    if (!parsed || parsed.date !== today) return null;

    if (
      typeof parsed.startSurah === 'number' &&
      typeof parsed.startAyah === 'number' &&
      typeof parsed.endSurah === 'number' &&
      typeof parsed.endAyah === 'number'
    ) {
      const stats = calculateMadinahReadingStats({
        startSurah: parsed.startSurah,
        startAyah: parsed.startAyah,
        endSurah: parsed.endSurah,
        endAyah: parsed.endAyah,
        startPage: parsed.startPage,
        endPage: parsed.endPage,
        startJuz: parsed.startJuz,
        endJuz: parsed.endJuz,
        isFullPageSelection: parsed.isLessThanOnePage === false && parsed.mode === 'halaman',
      });
      return {
        ...parsed,
        surahCount: stats.surahCount,
        ayahCount: stats.ayahCount,
        pageSpan: stats.pageSpan,
        juzCount: stats.juzCount,
        isLessThanOnePage: stats.isLessThanOnePage,
        pagesEstimated: stats.mutabaahPages,
        detailBadge: stats.detailBadge,
        summaryText: stats.summaryText,
      };
    }

    return parsed;
  } catch {
    return null;
  }
}

export function formatMushafRange(session: MushafReadingSession): string {
  if (session.summaryText) return session.summaryText;
  if (!session.startLabel) return session.endLabel || '';
  if (!session.endLabel || session.startLabel === session.endLabel) {
    return session.startLabel;
  }
  return `${session.startLabel} – ${session.endLabel}`;
}

export function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export interface AvatarFrameOption {
  id: string;
  name: string;
  xpCost: number;
  ringClass: string;
  accentHex: string;
}

export const AVATAR_FRAMES: AvatarFrameOption[] = [
  { id: 'classic_rose', name: 'Mawar Klasik', xpCost: 0, ringClass: 'ring-[#FCE7F3]', accentHex: '#F472B6' },
  { id: 'rosegold_arch', name: 'Lengkung Rose Gold', xpCost: 100, ringClass: 'ring-[#DB2777]', accentHex: '#DB2777' },
  { id: 'emerald_garden', name: 'Taman Raudhah', xpCost: 250, ringClass: 'ring-[#059669]', accentHex: '#059669' },
  { id: 'royal_crescent', name: 'Hilal Keemasan', xpCost: 450, ringClass: 'ring-[#D97706]', accentHex: '#D97706' },
  { id: 'madinah_crown', name: 'Mahkota Cahaya', xpCost: 750, ringClass: 'ring-[#BE185D]', accentHex: '#BE185D' },
];

export const HEAD_COLOR_PALETTE = [
  { label: 'Dusty Rose', hex: '#BE185D' },
  { label: 'Blush Cream', hex: '#F9A8D4' },
  { label: 'Sage Olive', hex: '#4D7C5D' },
  { label: 'Warm Cocoa', hex: '#785A46' },
  { label: 'Midnight Navy', hex: '#1E293B' },
  { label: 'Ivory White', hex: '#F3F4F6' },
];

export const OUTFIT_COLOR_PALETTE = [
  { label: 'Soft Plum', hex: '#9D174D' },
  { label: 'Ivory Silk', hex: '#E5E7EB' },
  { label: 'Mauve Mist', hex: '#DB2777' },
  { label: 'Forest Sage', hex: '#3F624D' },
  { label: 'Charcoal', hex: '#374151' },
  { label: 'Sandstone', hex: '#D6B89C' },
];

export const BUILTIN_FIQH_GAME: Omit<CustomGame, 'createdAt' | 'createdBy'> = {
  id: 'fiqh_wudhu_sholat_v1',
  title: 'Petualangan Fiqh Wudhu & Sholat',
  topic: 'Fiqh Thaharah & Sholat Harian',
  description: 'Susuri 4 pos perjalanan menuju Masjid: kuasai hukum air bersuci, urutan rukun & sunnah wudhu, adab shaf masbuk, serta solusi sujud sahwi.',
  xpReward: 120,
  isPublished: true,
  stages: [
    {
      posTitle: 'Pos 1 · Sumber Air & Bersuci',
      type: 'case_study',
      prompt: 'Rania menemukan sisa air wudhu di dalam ember kecil yang sudah pernah dipakai untuk membasuh wajah saat wudhu sebelumnya (air musta’mal) dengan volume kurang dari dua kulah. Bagaimana status air tersebut?',
      options: [
        'Suci tetapi tidak dapat menyucikan (tidak sah untuk berwudhu lagi)',
        'Najis dan wajib dibuang beserta embernya',
        'Suci dan menyucikan selama warnanya tetap bening',
        'Makruh digunakan tetapi tetap sah untuk mandi wajib',
      ],
      correctAnswer: 0,
      explanation: 'Air musta’mal (air bekas bersuci yang kurang dari dua kulah) berstatus suci pada dirinya, namun menurut jumhur ulama tidak lagi menyucikan untuk mengangkat hadats.',
    },
    {
      posTitle: 'Pos 1 · Sumber Air & Bersuci',
      type: 'case_study',
      prompt: 'Saat sedang bersiap ke masjid, seseorang ragu apakah wudhunya batal karena merasa seperti ada angin keluar, namun tidak yakin ada suara maupun bau. Apa kaidah fiqh yang berlaku?',
      options: [
        'Wudhu tetap sah karena keyakinan tidak gugur oleh keraguan',
        'Wudhu otomatis batal dan wajib mengulang dari awal',
        'Wajib berwudhu lagi hanya pada bagian kaki saja',
        'Boleh bertayamum sebagai pengganti keraguan',
      ],
      correctAnswer: 0,
      explanation: 'Berdasarkan hadits Nabi ﷺ dan kaidah "Al-yaqinu la yuzalu bisy-syak", keyakinan masih punya wudhu tidak batal hanya karena ragu-ragu sampai yakin mendengar suara atau mencium bau.',
    },
    {
      posTitle: 'Pos 2 · Tempat Wudhu (Urutan Sunnah & Rukun)',
      type: 'sequence',
      prompt: 'Susunlah urutan praktik wudhu yang runtut dari awal hingga akhir (klik pilihan sesuai urutan 1 sampai 4):',
      options: [
        'Membasuh wajah disertai niat, lalu kedua tangan hingga siku',
        'Bersiwak, membaca Basmalah, dan membasuh kedua telapak tangan 3x',
        'Membaca doa setelah wudhu (Asyhadu alla ilaha illallah...)',
        'Mengusap sebagian kepala, telinga, dan membasuh kaki hingga mata kaki 3x dengan menyela jari',
      ],
      correctAnswer: [1, 0, 3, 2],
      explanation: 'Urutan sempurna: (1) Sunnah pembuka: siwak, basmalah, cuci telapak tangan; (2) Rukun niat & basuh wajah serta tangan hingga siku; (3) Usap kepala-telinga & basuh kaki sembari menyela jari; (4) Doa setelah wudhu.',
    },
    {
      posTitle: 'Pos 2 · Tempat Wudhu',
      type: 'case_study',
      prompt: 'Manakah di antara tindakan berikut yang termasuk SUNNAH wudhu dan bukan rukun wajibnya?',
      options: [
        'Menyela-nyela jari tangan dan kaki serta membasuh 3 kali',
        'Membasuh wajah dari tempat tumbuh rambut hingga dagu',
        'Membasuh kedua lengan hingga siku secara merata',
        'Tertib menjalankan rukun wudhu secara berurutan',
      ],
      correctAnswer: 0,
      explanation: 'Membasuh tiga kali, bersiwak, dan menyela jari adalah sunnah penyempurna wudhu, sedangkan basuhan pertama pada anggota rukun serta tertib adalah rukun wajib.',
    },
    {
      posTitle: 'Pos 3 · Shaf Sholat (Simulasi Masbuk)',
      type: 'case_study',
      prompt: 'Ahmad datang terlambat ke masjid saat sholat Dzuhur berjamaah. Ketika takbiratul ihram, imam sudah dalam posisi rukuk yang tuma’ninah, dan Ahmad sempat ikut rukuk bersama imam sebelum imam bangun i’tidal. Bagaimana hitungan rakaat Ahmad?',
      options: [
        'Rakaat tersebut terhitung sah bersama imam',
        'Rakaat tidak dihitung karena belum membaca Al-Fatihah',
        'Sholatnya batal dan harus menunggu jamaah berikutnya',
        'Harus sujud sahwi sebelum salam imam',
      ],
      correctAnswer: 0,
      explanation: 'Menurut jumhur ulama berdasarkan hadits Abu Bakrah, makmum masbuk yang mendapati rukuk yang sempurna bersama imam berarti mendapatkan rakaat tersebut.',
    },
    {
      posTitle: 'Pos 4 · Ujian Imam & Makmum',
      type: 'case_study',
      prompt: 'Pada rakaat ketiga sholat Maghrib, kamu ragu apakah baru mengerjakan 2 rakaat atau sudah 3 rakaat. Apa langkah fiqh yang paling tepat dilakukan?',
      options: [
        'Tetapkan bilangan yang paling yakin (2 rakaat), tambah 1 rakaat, lalu sujud sahwi 2 kali sebelum salam',
        'Langsung salam saja agar tidak ragu berkepanjangan',
        'Ulangi sholat Maghrib dari takbiratul ihram',
        'Pilih angka terbanyak (3 rakaat) lalu tidak perlu sujud sahwi',
      ],
      correctAnswer: 0,
      explanation: 'Rasulullah ﷺ mengajarkan: buang keraguan dan pegang yang paling diyakini (jumlah lebih sedikit), sempurnakan kekurangannya, lalu lakukan sujud sahwi dua kali sebelum salam.',
    },
  ],
};

export function evaluateGameFeedback(score: number): {
  tier: 'low' | 'medium' | 'high';
  message: string;
} {
  if (score < 60) {
    return {
      tier: 'low',
      message:
        'Jangan berkecil hati! Ilmu fiqh adalah fondasi ibadah kita. Yuk murojaah lagi bagian sunnah wudhu dan sujud sahwi, lalu coba taklukkan quest ini sekali lagi!',
    };
  }
  if (score < 85) {
    return {
      tier: 'medium',
      message:
        'MasyaAllah, pemahamanmu sudah cukup baik! Tinggal sedikit lagi ketelitian pada detail-detail sunnah dan kasus lupa dalam sholat. Semangat tingkatkan terus!',
    };
  }
  return {
    tier: 'high',
    message:
      'Mumtaz! Pemahaman fiqh wudhu dan sholatmu sangat kuat. Semoga ilmu ini menjadi pemberat timbangan amal dan membuat ibadah harianmu makin khusyuk!',
  };
}
