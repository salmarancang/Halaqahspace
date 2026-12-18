import React from 'react';
import {
  Award,
  BookOpenCheck,
  CalendarCheck,
  CalendarDays,
  Flame,
  Gamepad2,
  ListChecks,
  UploadCloud,
} from 'lucide-react';
import {
  AttendanceRecord,
  MeetingSettings,
  MutabaahEntry,
  UserProfile,
  xpForNextLevel,
} from '../types';
import { IslamicAvatar } from './IslamicAvatar';

export type AppSection =
  | 'dashboard'
  | 'attendance'
  | 'quran'
  | 'mutabaah'
  | 'calendar'
  | 'tasks'
  | 'games'
  | 'admin';

export const DashboardHome: React.FC<{
  profile: UserProfile;
  meeting: MeetingSettings;
  attendanceList: AttendanceRecord[];
  todayMutabaah: MutabaahEntry | null;
  onNavigate: (section: AppSection) => void;
}> = ({ profile, meeting, attendanceList, todayMutabaah, onNavigate }) => {
  const counts = attendanceList.reduce(
    (acc, item) => {
      if (item.status === 'hadir') acc.hadir += 1;
      else if (item.status === 'online') acc.online += 1;
      else if ((item.status === 'izin' || item.status === 'sakit') && item.approvalStatus === 'rejected') {
        acc.alpha += 1;
      } else if (item.status === 'izin') acc.izin += 1;
      else if (item.status === 'sakit') acc.sakit += 1;
      else acc.alpha += 1;
      return acc;
    },
    { hadir: 0, online: 0, izin: 0, sakit: 0, alpha: 0 }
  );

  const presentTotal = counts.hadir + counts.online;
  const denominator = Math.max(meeting.totalScheduledSessions, attendanceList.length, 1);
  const attendancePct =
    attendanceList.length === 0
      ? 100
      : Math.min(100, Number(((presentTotal / denominator) * 100).toFixed(1)));
  const meetsMinimum = attendancePct >= meeting.minAttendancePct;

  const nextLevelXp = xpForNextLevel(profile.level);
  const currentLevelBase = (profile.level - 1) * 150;
  const levelProgressPct = Math.min(
    100,
    Math.max(0, Math.round(((profile.xp - currentLevelBase) / Math.max(1, nextLevelXp - currentLevelBase)) * 100))
  );

  const todayPrayersDone = todayMutabaah
    ? Object.values(todayMutabaah.prayers).filter(Boolean).length
    : 0;

  const quickActions: {
    id: AppSection;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
    accent: string;
  }[] = [
    {
      id: 'attendance',
      title: 'Presensi Halaqah',
      subtitle:
        meeting.mode === 'holiday'
          ? 'Mode Libur aktif'
          : meeting.mode === 'online'
            ? 'Pertemuan Online (GMeet)'
            : `Check-in GPS · Radius ${meeting.radiusMeters} m`,
      icon: <CalendarCheck className="h-5 w-5" />,
      accent: 'bg-[#FCE7F3] text-[#BE185D]',
    },
    {
      id: 'mutabaah',
      title: 'Mutabaah Harian',
      subtitle: `${todayPrayersDone}/5 sholat · ${todayMutabaah?.istighfarCount ?? 0} istighfar${
        todayMutabaah?.ramadanFastingStatus === 'puasa'
          ? ' · Puasa Wajib'
          : todayMutabaah?.ramadanFastingStatus === 'uzur_haid' || todayMutabaah?.isHaid
            ? ' · Uzur Haid'
            : todayMutabaah?.fastingType === 'qadha'
              ? ' · Qadha'
              : todayMutabaah?.fastingType === 'sunnah' || todayMutabaah?.sunnahFasting
                ? ' · Puasa Sunnah'
                : ''
      }`,
      icon: <ListChecks className="h-5 w-5" />,
      accent: 'bg-emerald-50 text-emerald-700',
    },
    {
      id: 'calendar',
      title: 'Kalender & Haid',
      subtitle: 'Kalender Masehi, Hijriah, puasa sunnah & haid',
      icon: <CalendarDays className="h-5 w-5" />,
      accent: 'bg-[#FCE7F3] text-[#BE185D]',
    },
    {
      id: 'quran',
      title: 'Al-Qur’an & Khataman',
      subtitle: 'Jadwal sholat, mushaf, dan lobi 30 Juz',
      icon: <BookOpenCheck className="h-5 w-5" />,
      accent: 'bg-amber-50 text-amber-700',
    },
    {
      id: 'tasks',
      title: 'Upload Tugas & Profil',
      subtitle: 'Kirim tugas kajian, ubah sandi, & avatar',
      icon: <UploadCloud className="h-5 w-5" />,
      accent: 'bg-sky-50 text-sky-700',
    },
    {
      id: 'games',
      title: 'Arena Game Fiqh',
      subtitle: 'Petualangan Wudhu & Sholat · raih XP',
      icon: <Gamepad2 className="h-5 w-5" />,
      accent: 'bg-[#FCE7F3] text-[#DB2777]',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Greeting Header */}
      <section className="rounded-3xl border border-[#FBCFE8] bg-white p-6 sm:p-8 islamic-lattice-bg">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold text-[#DB2777]">
              Assalamu’alaikum Warahmatullah
            </p>
            <h1 className="mt-1 text-2xl font-bold text-[#1F2937] sm:text-3xl">
              {profile.fullName}
            </h1>
            <p className="mt-1.5 text-sm text-[#6B7280]">
              @{profile.username} · {meeting.title} ·{' '}
              <span className="font-medium text-[#BE185D]">
                {meeting.mode === 'offline'
                  ? 'Pertemuan Offline'
                  : meeting.mode === 'online'
                    ? 'Pertemuan Online (GMeet)'
                    : 'Sedang Libur (UTS/UAS/Tanggal Merah)'}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('attendance')}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#DB2777] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#BE185D] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CalendarCheck className="h-4 w-4" />
            {meeting.mode === 'holiday' ? 'Lihat Status Presensi' : 'Isi Presensi Sekarang'}
          </button>
        </div>
      </section>

      {/* Top 3 Academic Metric Cards */}
      <section className="grid gap-5 lg:grid-cols-3">
        {/* Card 1: Kehadiran Pribadi */}
        <div className="rounded-2xl border border-[#FBCFE8] bg-white p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#6B7280]">Kehadiran Pribadi</p>
              <p className="mt-2 text-4xl font-bold text-[#1F2937] tabular-nums">
                {attendancePct}%
              </p>
            </div>
            <span
              className={`text-xs font-semibold ${
                meetsMinimum ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {meetsMinimum ? 'Memenuhi syarat' : 'Di bawah batas'}
            </span>
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between text-xs text-[#6B7280] tabular-nums">
              <span>Target minimal {meeting.minAttendancePct}%</span>
              <span>
                {presentTotal}/{denominator} sesi
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#FDF2F5]">
              <div
                className="h-full rounded-full bg-[#DB2777] transition-all duration-300"
                style={{ width: `${attendancePct}%` }}
              />
            </div>
          </div>

          <div className="mt-5 grid grid-cols-4 gap-2 border-t border-[#FCE7F3] pt-4 text-center">
            <div>
              <p className="text-base font-bold text-[#1F2937] tabular-nums">{counts.hadir}</p>
              <p className="text-[11px] text-[#6B7280]">Hadir</p>
            </div>
            <div>
              <p className="text-base font-bold text-[#1F2937] tabular-nums">{counts.online}</p>
              <p className="text-[11px] text-[#6B7280]">Online</p>
            </div>
            <div>
              <p className="text-base font-bold text-[#1F2937] tabular-nums">
                {counts.izin + counts.sakit}
              </p>
              <p className="text-[11px] text-[#6B7280]">Izin/Sakit</p>
            </div>
            <div>
              <p className="text-base font-bold text-[#1F2937] tabular-nums">{counts.alpha}</p>
              <p className="text-[11px] text-[#6B7280]">Alpha</p>
            </div>
          </div>
        </div>

        {/* Card 2: Streak Mutabaah */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#FBCFE8] bg-white p-6">
          <div>
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[#6B7280]">Streak Mutabaah</p>
              <Flame className="h-5 w-5 text-[#DB2777]" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-4xl font-bold text-[#1F2937] tabular-nums">
                {profile.currentStreak}
              </span>
              <span className="text-sm font-medium text-[#6B7280]">hari beruntun</span>
            </div>
            <p className="mt-2 text-xs text-[#6B7280] tabular-nums">
              Rekor streak terbaik: <strong className="text-[#1F2937]">{profile.bestStreak} hari</strong>
            </p>
          </div>

          <div className="mt-5 rounded-xl bg-[#FCE7F3]/75 p-3.5 text-xs leading-relaxed text-[#BE185D]">
            {profile.currentStreak === 0
              ? 'Jangan sedih bila streak terhenti! Pintu istiqamah selalu terbuka—isi mutabaah hari ini untuk memulai langkah baru.'
              : 'MasyaAllah, terus jaga konsistensi ibadah harianmu. Sedikit tetapi rutin lebih dicintai Allah.'}
          </div>
        </div>

        {/* Card 3: Progress & Avatar */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#FBCFE8] bg-white p-6">
          <div className="flex items-center gap-4">
            <IslamicAvatar avatar={profile.avatar} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#6B7280]">Level &amp; Pengalaman</p>
              <p className="mt-1 text-2xl font-bold text-[#1F2937] tabular-nums">
                Level {profile.level}
              </p>
              <p className="text-xs font-medium text-[#DB2777] tabular-nums">
                {profile.xp} XP terkumpul
              </p>
            </div>
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between text-xs text-[#6B7280] tabular-nums">
              <span>Menuju Level {profile.level + 1}</span>
              <span>{levelProgressPct}%</span>
            </div>
            <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#FDF2F5]">
              <div
                className="h-full rounded-full bg-[#BE185D] transition-all duration-300"
                style={{ width: `${levelProgressPct}%` }}
              />
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-[#FCE7F3] pt-3.5 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[#6B7280] tabular-nums">
              <Award className="h-4 w-4 text-[#DB2777]" />
              {profile.badges.length} Lencana diraih
            </span>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="font-semibold text-[#DB2777] hover:underline cursor-pointer"
            >
              Ubah Avatar
            </button>
          </div>
        </div>
      </section>

      {/* Grid Aktivitas Hari Ini */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#1F2937]">Aktivitas Hari Ini</h2>
          <span className="text-xs text-[#6B7280]">Pilih menu untuk memulai ibadah &amp; tugas</span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {quickActions.map((action) => (
            <button
              key={action.id}
              type="button"
              onClick={() => onNavigate(action.id)}
              className="group flex min-h-[104px] items-start gap-4 rounded-2xl border border-[#FBCFE8] bg-white p-5 text-left transition-all hover:-translate-y-0.5 hover:border-[#DB2777] cursor-pointer"
            >
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${action.accent}`}
              >
                {action.icon}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold text-[#1F2937] group-hover:text-[#BE185D]">
                  {action.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#6B7280]">{action.subtitle}</p>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
