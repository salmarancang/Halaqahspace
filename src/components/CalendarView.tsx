import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Moon,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  formatDateKey,
  getHijriInfo,
  getTodayDateString,
  HijriDateInfo,
  isYaumulBidhDay,
  MutabaahEntry,
  UserProfile,
} from '../types';
import type { AppSection } from './DashboardHome';

interface CalendarDayCell {
  date: Date;
  dateStr: string;
  isCurrentMonth: boolean;
  dayOfWeek: number; // 0 = Sun, 1 = Mon, ... 4 = Thu
  hijri: HijriDateInfo;
  isSeninKamis: boolean;
  isYaumulBidh: boolean;
  entry: MutabaahEntry | null;
}

const WEEKDAY_HEADERS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

const GREGORIAN_MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function formatDateTimeId(value: string | undefined): string {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const CalendarView: React.FC<{
  profile: UserProfile;
  mutabaahHistory: MutabaahEntry[];
  onNavigate: (section: AppSection) => void;
}> = ({ profile, mutabaahHistory, onNavigate }) => {
  const todayStr = getTodayDateString();
  const [cursorDate, setCursorDate] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDateStr, setSelectedDateStr] = useState<string>(todayStr);

  const entryByDate = useMemo(() => {
    const map = new Map<string, MutabaahEntry>();
    for (const item of mutabaahHistory) {
      map.set(item.date, item);
    }
    return map;
  }, [mutabaahHistory]);

  const calendarCells = useMemo<CalendarDayCell[]>(() => {
    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const jsDay = firstOfMonth.getDay(); // 0=Sun..6=Sat
    const mondayOffset = (jsDay + 6) % 7; // Mon=0..Sun=6
    const gridStart = new Date(year, month, 1 - mondayOffset);

    const cells: CalendarDayCell[] = [];
    for (let i = 0; i < 42; i += 1) {
      const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      const dateStr = formatDateKey(d);
      const dayOfWeek = d.getDay();
      const hijri = getHijriInfo(d);
      cells.push({
        date: d,
        dateStr,
        isCurrentMonth: d.getMonth() === month,
        dayOfWeek,
        hijri,
        isSeninKamis: dayOfWeek === 1 || dayOfWeek === 4,
        isYaumulBidh: isYaumulBidhDay(hijri.day),
        entry: entryByDate.get(dateStr) || null,
      });
    }
    return cells;
  }, [cursorDate, entryByDate]);

  const monthHijriSpan = useMemo(() => {
    const inMonth = calendarCells.filter((c) => c.isCurrentMonth);
    if (inMonth.length === 0) return '';
    const first = inMonth[0].hijri;
    const last = inMonth[inMonth.length - 1].hijri;
    if (first.monthNumber === last.monthNumber && first.year === last.year) {
      return `${first.monthName} ${first.year} H`;
    }
    if (first.year === last.year) {
      return `${first.monthName} – ${last.monthName} ${first.year} H`;
    }
    return `${first.monthName} ${first.year} H – ${last.monthName} ${last.year} H`;
  }, [calendarCells]);

  const selectedCell = useMemo(() => {
    const existing = calendarCells.find((c) => c.dateStr === selectedDateStr);
    if (existing) return existing;
    const [y, m, d] = selectedDateStr.split('-').map(Number);
    const fallbackDate =
      y && m && d ? new Date(y, m - 1, d) : new Date();
    const dayOfWeek = fallbackDate.getDay();
    const hijri = getHijriInfo(fallbackDate);
    return {
      date: fallbackDate,
      dateStr: formatDateKey(fallbackDate),
      isCurrentMonth: true,
      dayOfWeek,
      hijri,
      isSeninKamis: dayOfWeek === 1 || dayOfWeek === 4,
      isYaumulBidh: isYaumulBidhDay(hijri.day),
      entry: entryByDate.get(selectedDateStr) || null,
    };
  }, [calendarCells, selectedDateStr, entryByDate]);

  const haidHistory = useMemo(
    () =>
      mutabaahHistory
        .filter((m) => Boolean(m.isHaid))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [mutabaahHistory]
  );

  const monthHaidCount = useMemo(
    () => calendarCells.filter((c) => c.isCurrentMonth && c.entry?.isHaid).length,
    [calendarCells]
  );

  const goPrevMonth = () => {
    setCursorDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const goNextMonth = () => {
    setCursorDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const goToday = () => {
    const now = new Date();
    setCursorDate(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedDateStr(todayStr);
  };

  const selectedEntry = selectedCell.entry;
  const selectedPrayersCount = selectedEntry
    ? Object.values(selectedEntry.prayers).filter(Boolean).length
    : 0;

  return (
    <div className="space-y-6">
      {/* Header & Month Controls */}
      <section className="rounded-3xl border border-[#FBCFE8] bg-white p-6 sm:p-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#DB2777]">
              <CalendarDays className="h-4 w-4" />
              Kalender Ibadah &amp; Tracker Haid · @{profile.username}
            </p>
            <h1 className="mt-1 text-2xl font-bold text-[#1F2937]">
              {GREGORIAN_MONTHS_ID[cursorDate.getMonth()]} {cursorDate.getFullYear()}
            </h1>
            <p className="mt-0.5 text-sm font-medium text-[#BE185D]">{monthHijriSpan}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={goPrevMonth}
              className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-[#FBCFE8] bg-[#FDF2F5] px-3.5 text-xs font-semibold text-[#BE185D] hover:bg-[#FCE7F3] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
              Bulan Lalu
            </button>
            <button
              type="button"
              onClick={goToday}
              className="min-h-[42px] rounded-xl bg-[#DB2777] px-4 text-xs font-semibold text-white hover:bg-[#BE185D] cursor-pointer"
            >
              Hari Ini
            </button>
            <button
              type="button"
              onClick={goNextMonth}
              className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-[#FBCFE8] bg-[#FDF2F5] px-3.5 text-xs font-semibold text-[#BE185D] hover:bg-[#FCE7F3] cursor-pointer"
            >
              Bulan Berikutnya
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Legend Row */}
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#FCE7F3] pt-4 text-xs text-[#4B5563]">
          <span className="inline-flex items-center gap-2 font-medium">
            <span className="h-3 w-3 rounded-sm bg-[#DB2777]" />
            Kalender Haid Pribadi ({monthHaidCount} hari bulan ini)
          </span>
          <span className="inline-flex items-center gap-2 font-medium">
            <span className="h-3 w-3 rounded-sm bg-emerald-600" />
            Puasa Senin-Kamis
          </span>
          <span className="inline-flex items-center gap-2 font-medium">
            <span className="h-3 w-3 rounded-sm bg-amber-500" />
            Yaumul Bidh (13–15 Hijriah)
          </span>
          <span className="inline-flex items-center gap-2 font-medium">
            <span className="h-3 w-3 rounded-sm border border-[#BE185D] bg-[#FCE7F3]" />
            Mutabaah Tersimpan
          </span>
        </div>
      </section>

      {/* Main Calendar Grid + Selected Day Details */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-3xl border border-[#FBCFE8] bg-white p-4 sm:p-6 lg:col-span-8">
          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-bold text-[#6B7280] pb-2">
            {WEEKDAY_HEADERS.map((day) => (
              <div key={day} className="py-1.5">
                {day}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {calendarCells.map((cell) => {
              const isToday = cell.dateStr === todayStr;
              const isSelected = cell.dateStr === selectedDateStr;
              const isHaid = Boolean(cell.entry?.isHaid);
              const isRamadanCell = cell.hijri.monthNumber === 9;
              const hasMutabaah = Boolean(cell.entry);

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => setSelectedDateStr(cell.dateStr)}
                  className={`flex min-h-[78px] sm:min-h-[92px] flex-col justify-between rounded-2xl border p-1.5 sm:p-2 text-left transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[#DB2777] ring-2 ring-[#DB2777]/25'
                      : isHaid
                        ? 'border-[#F472B6] bg-[#FCE7F3]'
                        : isToday
                          ? 'border-[#BE185D] bg-[#FDF2F5]'
                          : cell.isCurrentMonth
                            ? 'border-[#FCE7F3] bg-white hover:bg-[#FDF2F5]/70'
                            : 'border-transparent bg-gray-50/70 opacity-55 hover:opacity-85'
                  } ${isHaid && isSelected ? 'bg-[#FCE7F3]' : ''}`}
                >
                  <div className="flex items-start justify-between gap-1 w-full">
                    <span
                      className={`font-mono-tabular text-xs sm:text-sm font-bold ${
                        isToday
                          ? 'text-[#DB2777]'
                          : isHaid
                            ? 'text-[#9D174D]'
                            : 'text-[#1F2937]'
                      }`}
                    >
                      {cell.date.getDate()}
                    </span>
                    <span className="font-mono-tabular text-[10px] sm:text-[11px] font-medium text-[#6B7280]">
                      {cell.hijri.day}
                      {cell.hijri.day === 1 ? ` ${cell.hijri.monthName.slice(0, 3)}` : ''}
                    </span>
                  </div>

                  <div className="mt-1 space-y-0.5 w-full">
                    {isHaid && (
                      <div className="truncate rounded bg-[#DB2777] px-1 py-0.5 text-[9px] sm:text-[10px] font-semibold text-white">
                        Haid
                      </div>
                    )}
                    {isRamadanCell && (
                      <div className="truncate rounded bg-[#FCE7F3] px-1 py-0.5 text-[9px] sm:text-[10px] font-semibold text-[#9D174D]">
                        Ramadhan
                      </div>
                    )}
                    {cell.isYaumulBidh && (
                      <div className="truncate rounded bg-amber-100 px-1 py-0.5 text-[9px] sm:text-[10px] font-semibold text-amber-900">
                        Bidh
                      </div>
                    )}
                    {!isRamadanCell && cell.isSeninKamis && (
                      <div className="truncate rounded bg-emerald-100 px-1 py-0.5 text-[9px] sm:text-[10px] font-semibold text-emerald-800">
                        {cell.dayOfWeek === 1 ? 'Senin' : 'Kamis'}
                      </div>
                    )}
                    {!isHaid && !isRamadanCell && !cell.isYaumulBidh && !cell.isSeninKamis && hasMutabaah && (
                      <div className="truncate text-[9px] sm:text-[10px] font-medium text-[#BE185D]">
                        Tercatat
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Date Detail Panel */}
        <aside className="rounded-3xl border border-[#FBCFE8] bg-white p-6 lg:col-span-4 space-y-5 h-fit">
          <div className="border-b border-[#FCE7F3] pb-4">
            <p className="text-xs font-semibold text-[#DB2777]">Detail Tanggal Terpilih</p>
            <h2 className="mt-1 text-lg font-bold text-[#1F2937]">
              {selectedCell.date.toLocaleDateString('id-ID', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </h2>
            <p className="mt-1 text-sm font-semibold text-[#BE185D]">
              {selectedCell.hijri.formatted}
            </p>
          </div>

          {/* Sunnah Fasting Info */}
          <div className="space-y-2.5">
            <p className="text-xs font-bold text-[#1F2937]">Penanda Puasa Sunnah</p>
            {selectedCell.isSeninKamis || selectedCell.isYaumulBidh ? (
              <div className="space-y-2">
                {selectedCell.isSeninKamis && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                    <Sun className="h-4 w-4 shrink-0 text-emerald-700 mt-0.5" />
                    <div>
                      <p className="font-bold">
                        Puasa Sunnah {selectedCell.dayOfWeek === 1 ? 'Senin' : 'Kamis'}
                      </p>
                      <p className="mt-0.5 text-emerald-800">
                        Hari diangkatnya amal-amal; disunnahkan berpuasa bagi yang mampu.
                      </p>
                    </div>
                  </div>
                )}
                {selectedCell.isYaumulBidh && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    <Moon className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
                    <div>
                      <p className="font-bold">
                        Puasa Yaumul Bidh ({selectedCell.hijri.day} {selectedCell.hijri.monthName})
                      </p>
                      <p className="mt-0.5 text-amber-800">
                        Pertengahan bulan Hijriah (13, 14, atau 15) dengan keutamaan seperti puasa sepanjang tahun.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="rounded-xl border border-[#FCE7F3] bg-[#FDF2F5]/60 p-3 text-xs text-[#6B7280]">
                Tidak ada jadwal puasa sunnah Senin-Kamis atau Yaumul Bidh pada tanggal ini.
              </p>
            )}
          </div>

          {/* Haid Tracker Status */}
          <div className="space-y-2">
            <p className="text-xs font-bold text-[#1F2937]">Status Kalender Haid Pribadi</p>
            {selectedEntry?.isHaid || selectedEntry?.haidStatus === 'suci' ? (
              <div className="rounded-2xl border border-[#DB2777]/35 bg-[#FCE7F3] p-4 text-xs text-[#9D174D] space-y-1.5">
                <div className="flex items-center gap-2 font-bold">
                  <Droplets className="h-4 w-4 text-[#DB2777]" />
                  {selectedEntry.haidStatus === 'suci'
                    ? 'Sudah Suci (Masa Haid Selesai)'
                    : 'Sedang Haid (Uzur Syar’i)'}
                </div>
                {selectedEntry.haidStartAt && (
                  <p className="font-mono-tabular">
                    Mulai haid: <strong>{formatDateTimeId(selectedEntry.haidStartAt)}</strong>
                  </p>
                )}
                {selectedEntry.haidSuciAt && (
                  <p className="font-mono-tabular text-emerald-800">
                    Suci pada: <strong>{formatDateTimeId(selectedEntry.haidSuciAt)}</strong>
                  </p>
                )}
                <p className="text-[#BE185D]">
                  Streak harian mutabaah tetap aman dan tidak terputus selama masa haid.
                </p>
              </div>
            ) : (
              <p className="rounded-xl border border-[#FCE7F3] bg-[#FDF2F5]/60 p-3 text-xs text-[#6B7280]">
                Tidak tercatat status haid pada tanggal ini.
              </p>
            )}
          </div>

          {/* Mutabaah Summary */}
          <div className="space-y-2">
            <p className="text-xs font-bold text-[#1F2937]">Ringkasan Mutabaah</p>
            {selectedEntry ? (
              <div className="rounded-2xl border border-[#FBCFE8] bg-[#FDF2F5]/60 p-4 text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-[#6B7280]">Sholat 5 Waktu</span>
                  <span className="font-bold text-[#1F2937] tabular-nums">
                    {selectedEntry.haidStatus === 'suci'
                      ? `Suci · ${selectedPrayersCount}/5`
                      : selectedEntry.isHaid
                        ? selectedPrayersCount > 0
                          ? `Haid (${selectedPrayersCount}/5 sebelum haid)`
                          : 'Sedang Haid'
                        : `${selectedPrayersCount}/5`}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6B7280]">Status Puasa</span>
                  <span className="font-bold text-[#1F2937]">
                    {selectedEntry.ramadanFastingStatus === 'puasa'
                      ? 'Puasa Wajib (Ramadhan)'
                      : selectedEntry.ramadanFastingStatus === 'uzur_haid'
                        ? 'Uzur Syar’i (Haid)'
                        : selectedEntry.fastingType === 'qadha'
                          ? 'Puasa Ganti (Qadha)'
                          : selectedEntry.fastingType === 'sunnah' || selectedEntry.sunnahFasting
                            ? 'Puasa Sunnah'
                            : 'Tidak'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6B7280]">Istighfar</span>
                  <span className="font-bold text-[#1F2937] tabular-nums">
                    {selectedEntry.istighfarCount}x
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6B7280]">Tilawah</span>
                  <span className="font-bold text-[#1F2937] tabular-nums">
                    {[
                      typeof selectedEntry.tilawahAyat === 'number' && selectedEntry.tilawahAyat > 0
                        ? `${selectedEntry.tilawahAyat} ayat`
                        : null,
                      selectedEntry.tilawahPages >= 1
                        ? `${selectedEntry.tilawahPages} halaman`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' • ') || 'Belum ada'}
                  </span>
                </div>
                {selectedEntry.tilawahDetail && (
                  <div className="border-t border-[#FBCFE8] pt-2 text-[#BE185D]">
                    Bacaan: <strong>{selectedEntry.tilawahDetail}</strong>
                  </div>
                )}
              </div>
            ) : (
              <p className="rounded-xl border border-[#FCE7F3] bg-[#FDF2F5]/60 p-3 text-xs text-[#6B7280]">
                Belum ada catatan mutabaah pada tanggal ini.
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('mutabaah')}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#DB2777] px-4 text-xs font-semibold text-white hover:bg-[#BE185D] cursor-pointer"
          >
            <Sparkles className="h-4 w-4" />
            {selectedDateStr === todayStr ? 'Isi / Ubah Mutabaah Hari Ini' : 'Buka Halaman Mutabaah'}
          </button>
        </aside>
      </section>

      {/* Personal Haid History Card */}
      <section className="rounded-3xl border border-[#FBCFE8] bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#1F2937]">Riwayat Kalender Haid Pribadi</h2>
            <p className="text-xs text-[#6B7280]">
              Catatan tanggal dan waktu mulai haid yang tersinkron otomatis dari halaman Mutabaah Anda.
            </p>
          </div>
          <span className="font-mono-tabular text-xs font-bold text-[#BE185D]">
            Total tercatat: {haidHistory.length} hari
          </span>
        </div>

        {haidHistory.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-[#FCE7F3] bg-[#FDF2F5]/60 p-4 text-sm text-[#6B7280]">
            Belum ada catatan haid. Centang opsi &ldquo;Sedang Haid&rdquo; di halaman Mutabaah untuk mencatatnya otomatis ke kalender ini.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#FCE7F3] text-xs text-[#6B7280]">
                  <th className="py-2.5 pr-4 font-semibold">Tanggal Masehi</th>
                  <th className="py-2.5 pr-4 font-semibold">Tanggal Hijriah</th>
                  <th className="py-2.5 pr-4 font-semibold">Tanggal &amp; Jam Mulai Haid</th>
                  <th className="py-2.5 font-semibold text-right">Status Streak</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FDF2F5]">
                {haidHistory.map((item) => {
                  const [y, m, d] = item.date.split('-').map(Number);
                  const hijri = y && m && d ? getHijriInfo(new Date(y, m - 1, d)) : null;
                  return (
                    <tr key={item.id} className="hover:bg-[#FDF2F5]/60">
                      <td className="py-3 pr-4 font-mono-tabular font-semibold text-[#1F2937]">
                        {item.date}
                      </td>
                      <td className="py-3 pr-4 text-xs font-medium text-[#BE185D]">
                        {hijri ? hijri.formatted : '-'}
                      </td>
                      <td className="py-3 pr-4 font-mono-tabular text-xs text-[#4B5563]">
                        <span>
                          {item.haidStartAt ? formatDateTimeId(item.haidStartAt) : 'Dicatat pada hari tersebut'}
                        </span>
                        {item.haidSuciAt && (
                          <span className="block text-emerald-700">
                            Suci: {formatDateTimeId(item.haidSuciAt)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 text-right text-xs font-semibold text-emerald-700">
                        Terjaga ✓
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
