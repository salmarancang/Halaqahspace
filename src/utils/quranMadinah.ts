export interface MadinahSurahMeta {
  nomor: number;
  namaLatin: string;
  jumlahAyat: number;
  startPage: number;
  endPage: number;
}

export interface MadinahJuzBound {
  juz: number;
  startSurah: number;
  startAyah: number;
  startPage: number;
  endSurah: number;
  endAyah: number;
  endPage: number;
}

export interface MushafCalculationStats {
  startSurah: number;
  startAyah: number;
  startPage: number;
  startJuz: number;
  endSurah: number;
  endAyah: number;
  endPage: number;
  endJuz: number;
  surahCount: number;
  ayahCount: number;
  pageSpan: number;
  isLessThanOnePage: boolean;
  mutabaahPages: number;
  juzCount: number;
  rangeLabel: string;
  detailBadge: string;
  summaryText: string;
}

// Standar Mushaf Madinah (Kompleks Raja Fahd: 114 Surat, 6236 Ayat, 604 Halaman, 30 Juz)
const RAW_MADINAH_SURAHS: [number, string, number, number][] = [
  [1, 'Al-Fatihah', 7, 1],
  [2, 'Al-Baqarah', 286, 2],
  [3, 'Ali ‘Imran', 200, 50],
  [4, 'An-Nisa’', 176, 77],
  [5, 'Al-Ma’idah', 120, 106],
  [6, 'Al-An’am', 165, 128],
  [7, 'Al-A’raf', 206, 151],
  [8, 'Al-Anfal', 75, 177],
  [9, 'At-Taubah', 129, 187],
  [10, 'Yunus', 109, 208],
  [11, 'Hud', 123, 221],
  [12, 'Yusuf', 111, 235],
  [13, 'Ar-Ra’d', 43, 249],
  [14, 'Ibrahim', 52, 255],
  [15, 'Al-Hijr', 99, 262],
  [16, 'An-Nahl', 128, 267],
  [17, 'Al-Isra’', 111, 282],
  [18, 'Al-Kahf', 110, 293],
  [19, 'Maryam', 98, 305],
  [20, 'Taha', 135, 312],
  [21, 'Al-Anbiya’', 112, 322],
  [22, 'Al-Hajj', 78, 332],
  [23, 'Al-Mu’minun', 118, 342],
  [24, 'An-Nur', 64, 350],
  [25, 'Al-Furqan', 77, 359],
  [26, 'Asy-Syu’ara’', 227, 367],
  [27, 'An-Naml', 93, 377],
  [28, 'Al-Qasas', 88, 385],
  [29, 'Al-‘Ankabut', 69, 396],
  [30, 'Ar-Rum', 60, 404],
  [31, 'Luqman', 34, 411],
  [32, 'As-Sajdah', 30, 415],
  [33, 'Al-Ahzab', 73, 418],
  [34, 'Saba’', 54, 428],
  [35, 'Fatir', 45, 434],
  [36, 'Yasin', 83, 440],
  [37, 'As-Saffat', 182, 446],
  [38, 'Sad', 88, 453],
  [39, 'Az-Zumar', 75, 458],
  [40, 'Gafir', 85, 467],
  [41, 'Fussilat', 54, 477],
  [42, 'Asy-Syura', 53, 483],
  [43, 'Az-Zukhruf', 89, 489],
  [44, 'Ad-Dukhan', 59, 496],
  [45, 'Al-Jasiyah', 37, 499],
  [46, 'Al-Ahqaf', 35, 502],
  [47, 'Muhammad', 38, 507],
  [48, 'Al-Fath', 29, 511],
  [49, 'Al-Hujurat', 18, 515],
  [50, 'Qaf', 45, 518],
  [51, 'Az-Zariyat', 60, 520],
  [52, 'At-Tur', 49, 523],
  [53, 'An-Najm', 62, 526],
  [54, 'Al-Qamar', 55, 528],
  [55, 'Ar-Rahman', 78, 531],
  [56, 'Al-Waqi’ah', 96, 534],
  [57, 'Al-Hadid', 29, 537],
  [58, 'Al-Mujadalah', 22, 542],
  [59, 'Al-Hasyr', 24, 545],
  [60, 'Al-Mumtahanah', 13, 549],
  [61, 'As-Saff', 14, 551],
  [62, 'Al-Jumu’ah', 11, 553],
  [63, 'Al-Munafiqun', 11, 554],
  [64, 'At-Tagabun', 18, 556],
  [65, 'At-Talaq', 12, 558],
  [66, 'At-Tahrim', 12, 560],
  [67, 'Al-Mulk', 30, 562],
  [68, 'Al-Qalam', 52, 564],
  [69, 'Al-Haqqah', 52, 566],
  [70, 'Al-Ma’arij', 44, 568],
  [71, 'Nuh', 28, 570],
  [72, 'Al-Jinn', 28, 572],
  [73, 'Al-Muzzammil', 20, 574],
  [74, 'Al-Muddassir', 56, 575],
  [75, 'Al-Qiyamah', 40, 577],
  [76, 'Al-Insan', 31, 578],
  [77, 'Al-Mursalat', 50, 580],
  [78, 'An-Naba’', 40, 582],
  [79, 'An-Nazi’at', 46, 583],
  [80, '‘Abasa', 42, 585],
  [81, 'At-Takwir', 29, 586],
  [82, 'Al-Infitar', 19, 587],
  [83, 'Al-Mutaffifin', 36, 587],
  [84, 'Al-Insyiqaq', 25, 589],
  [85, 'Al-Buruj', 22, 590],
  [86, 'At-Tariq', 17, 591],
  [87, 'Al-A’la', 19, 591],
  [88, 'Al-Gasyiyah', 26, 592],
  [89, 'Al-Fajr', 30, 593],
  [90, 'Al-Balad', 20, 594],
  [91, 'Asy-Syams', 15, 595],
  [92, 'Al-Lail', 21, 595],
  [93, 'Ad-Duha', 11, 596],
  [94, 'Asy-Syarh', 8, 596],
  [95, 'At-Tin', 8, 597],
  [96, 'Al-‘Alaq', 19, 597],
  [97, 'Al-Qadr', 5, 598],
  [98, 'Al-Bayyinah', 8, 598],
  [99, 'Az-Zalzalah', 8, 599],
  [100, 'Al-‘Adiyat', 11, 599],
  [101, 'Al-Qari’ah', 11, 600],
  [102, 'At-Takasur', 8, 600],
  [103, 'Al-‘Asr', 3, 601],
  [104, 'Al-Humazah', 9, 601],
  [105, 'Al-Fil', 5, 601],
  [106, 'Quraisy', 4, 602],
  [107, 'Al-Ma’un', 7, 602],
  [108, 'Al-Kausar', 3, 602],
  [109, 'Al-Kafirun', 6, 603],
  [110, 'An-Nasr', 3, 603],
  [111, 'Al-Lahab', 5, 603],
  [112, 'Al-Ikhlas', 4, 604],
  [113, 'Al-Falaq', 5, 604],
  [114, 'An-Nas', 6, 604],
];

// End page per surah in Madinah Mushaf (exact boundaries where two surahs share a page)
const SURAH_EXACT_END_PAGES: Record<number, number> = {
  1: 1,
  2: 49,
  3: 76,
  4: 106,
  5: 127,
  6: 150,
  7: 176,
  8: 186,
  9: 207,
  10: 221,
  11: 235,
  12: 248,
  13: 255,
  14: 261,
  15: 267,
  16: 281,
  17: 293,
  18: 304,
  19: 312,
  20: 321,
  21: 331,
  22: 341,
  23: 349,
  24: 359,
  25: 366,
  26: 376,
  27: 385,
  28: 396,
  29: 404,
  30: 410,
  31: 414,
  32: 417,
  33: 427,
  34: 434,
  35: 440,
  36: 445,
  37: 452,
  38: 458,
  39: 467,
  40: 476,
  41: 482,
  42: 489,
  43: 495,
  44: 498,
  45: 502,
  46: 506,
  47: 510,
  48: 515,
  49: 517,
  50: 520,
  51: 523,
  52: 525,
  53: 528,
  54: 531,
  55: 534,
  56: 537,
  57: 541,
  58: 545,
  59: 548,
  60: 551,
  61: 552,
  62: 554,
  63: 555,
  64: 557,
  65: 559,
  66: 561,
  67: 564,
  68: 566,
  69: 568,
  70: 570,
  71: 571,
  72: 573,
  73: 575,
  74: 577,
  75: 578,
  76: 580,
  77: 581,
  78: 583,
  79: 584,
  80: 585,
  81: 586,
  82: 587,
  83: 589,
  84: 590,
  85: 590,
  86: 591,
  87: 592,
  88: 593,
  89: 594,
  90: 594,
  91: 595,
  92: 596,
  93: 596,
  94: 596,
  95: 597,
  96: 597,
  97: 598,
  98: 599,
  99: 599,
  100: 600,
  101: 600,
  102: 600,
  103: 601,
  104: 601,
  105: 601,
  106: 602,
  107: 602,
  108: 602,
  109: 603,
  110: 603,
  111: 603,
  112: 604,
  113: 604,
  114: 604,
};

export const MADINAH_SURAHS: MadinahSurahMeta[] = RAW_MADINAH_SURAHS.map(
  ([nomor, namaLatin, jumlahAyat, startPage]) => ({
    nomor,
    namaLatin,
    jumlahAyat,
    startPage,
    endPage: SURAH_EXACT_END_PAGES[nomor] || startPage,
  })
);

export const MADINAH_JUZ_BOUNDS: MadinahJuzBound[] = [
  { juz: 1, startSurah: 1, startAyah: 1, startPage: 1, endSurah: 2, endAyah: 141, endPage: 21 },
  { juz: 2, startSurah: 2, startAyah: 142, startPage: 22, endSurah: 2, endAyah: 252, endPage: 41 },
  { juz: 3, startSurah: 2, startAyah: 253, startPage: 42, endSurah: 3, endAyah: 92, endPage: 61 },
  { juz: 4, startSurah: 3, startAyah: 93, startPage: 62, endSurah: 4, endAyah: 23, endPage: 81 },
  { juz: 5, startSurah: 4, startAyah: 24, startPage: 82, endSurah: 4, endAyah: 147, endPage: 101 },
  { juz: 6, startSurah: 4, startAyah: 148, startPage: 102, endSurah: 5, endAyah: 81, endPage: 121 },
  { juz: 7, startSurah: 5, startAyah: 82, startPage: 122, endSurah: 6, endAyah: 110, endPage: 141 },
  { juz: 8, startSurah: 6, startAyah: 111, startPage: 142, endSurah: 7, endAyah: 87, endPage: 161 },
  { juz: 9, startSurah: 7, startAyah: 88, startPage: 162, endSurah: 8, endAyah: 40, endPage: 181 },
  { juz: 10, startSurah: 8, startAyah: 41, startPage: 182, endSurah: 9, endAyah: 92, endPage: 201 },
  { juz: 11, startSurah: 9, startAyah: 93, startPage: 202, endSurah: 11, endAyah: 5, endPage: 221 },
  { juz: 12, startSurah: 11, startAyah: 6, startPage: 222, endSurah: 12, endAyah: 52, endPage: 241 },
  { juz: 13, startSurah: 12, startAyah: 53, startPage: 242, endSurah: 14, endAyah: 52, endPage: 261 },
  { juz: 14, startSurah: 15, startAyah: 1, startPage: 262, endSurah: 16, endAyah: 128, endPage: 281 },
  { juz: 15, startSurah: 17, startAyah: 1, startPage: 282, endSurah: 18, endAyah: 74, endPage: 301 },
  { juz: 16, startSurah: 18, startAyah: 75, startPage: 302, endSurah: 20, endAyah: 135, endPage: 321 },
  { juz: 17, startSurah: 21, startAyah: 1, startPage: 322, endSurah: 22, endAyah: 78, endPage: 341 },
  { juz: 18, startSurah: 23, startAyah: 1, startPage: 342, endSurah: 25, endAyah: 20, endPage: 361 },
  { juz: 19, startSurah: 25, startAyah: 21, startPage: 362, endSurah: 27, endAyah: 55, endPage: 381 },
  { juz: 20, startSurah: 27, startAyah: 56, startPage: 382, endSurah: 29, endAyah: 45, endPage: 401 },
  { juz: 21, startSurah: 29, startAyah: 46, startPage: 402, endSurah: 33, endAyah: 30, endPage: 421 },
  { juz: 22, startSurah: 33, startAyah: 31, startPage: 422, endSurah: 36, endAyah: 27, endPage: 441 },
  { juz: 23, startSurah: 36, startAyah: 28, startPage: 442, endSurah: 39, endAyah: 31, endPage: 461 },
  { juz: 24, startSurah: 39, startAyah: 32, startPage: 462, endSurah: 41, endAyah: 46, endPage: 481 },
  { juz: 25, startSurah: 41, startAyah: 47, startPage: 482, endSurah: 45, endAyah: 37, endPage: 501 },
  { juz: 26, startSurah: 46, startAyah: 1, startPage: 502, endSurah: 51, endAyah: 30, endPage: 521 },
  { juz: 27, startSurah: 51, startAyah: 31, startPage: 522, endSurah: 57, endAyah: 29, endPage: 541 },
  { juz: 28, startSurah: 58, startAyah: 1, startPage: 542, endSurah: 66, endAyah: 12, endPage: 561 },
  { juz: 29, startSurah: 67, startAyah: 1, startPage: 562, endSurah: 77, endAyah: 50, endPage: 581 },
  { juz: 30, startSurah: 78, startAyah: 1, startPage: 582, endSurah: 114, endAyah: 6, endPage: 604 },
];

export function getMadinahSurah(surahNum: number): MadinahSurahMeta {
  const idx = Math.max(0, Math.min(113, surahNum - 1));
  return MADINAH_SURAHS[idx];
}

export function getSurahPageBounds(surahNum: number): { startPage: number; endPage: number } {
  const meta = getMadinahSurah(surahNum);
  return { startPage: meta.startPage, endPage: meta.endPage };
}

export function estimateAyahMadinahPage(surahNum: number, ayahNum: number): number {
  const meta = getMadinahSurah(surahNum);
  if (meta.startPage === meta.endPage || meta.jumlahAyat <= 1) return meta.startPage;
  const clampedAyah = Math.max(1, Math.min(meta.jumlahAyat, ayahNum));

  // Build exact piecewise page anchors from Surah boundaries & Juz boundaries within this surah
  const anchorMap = new Map<number, number>();
  anchorMap.set(1, meta.startPage);
  anchorMap.set(meta.jumlahAyat, meta.endPage);
  for (const b of MADINAH_JUZ_BOUNDS) {
    if (b.startSurah === surahNum) anchorMap.set(b.startAyah, b.startPage);
    if (b.endSurah === surahNum) anchorMap.set(b.endAyah, b.endPage);
  }

  const anchors = Array.from(anchorMap.entries())
    .map(([ayah, page]) => ({ ayah, page }))
    .sort((a, b) => a.ayah - b.ayah);

  for (let i = 0; i < anchors.length; i += 1) {
    if (anchors[i].ayah === clampedAyah) return anchors[i].page;
    if (i < anchors.length - 1 && clampedAyah > anchors[i].ayah && clampedAyah < anchors[i + 1].ayah) {
      const a0 = anchors[i];
      const a1 = anchors[i + 1];
      const ratio = (clampedAyah - a0.ayah) / Math.max(1, a1.ayah - a0.ayah);
      return Math.floor(a0.page + ratio * (a1.page - a0.page));
    }
  }

  return meta.startPage;
}

function compareSurahAyah(sA: number, aA: number, sB: number, aB: number): number {
  if (sA !== sB) return sA - sB;
  return aA - aB;
}

export function getJuzForSurahAyah(surahNum: number, ayahNum: number): number {
  for (const bound of MADINAH_JUZ_BOUNDS) {
    if (
      compareSurahAyah(surahNum, ayahNum, bound.startSurah, bound.startAyah) >= 0 &&
      compareSurahAyah(surahNum, ayahNum, bound.endSurah, bound.endAyah) <= 0
    ) {
      return bound.juz;
    }
  }
  return surahNum >= 78 ? 30 : 1;
}

export function countAyatBetween(
  startSurah: number,
  startAyah: number,
  endSurah: number,
  endAyah: number
): number {
  const s1 = Math.max(1, Math.min(114, startSurah));
  const s2 = Math.max(1, Math.min(114, endSurah));
  const meta1 = getMadinahSurah(s1);
  const meta2 = getMadinahSurah(s2);
  const a1 = Math.max(1, Math.min(meta1.jumlahAyat, startAyah));
  const a2 = Math.max(1, Math.min(meta2.jumlahAyat, endAyah));

  if (compareSurahAyah(s1, a1, s2, a2) > 0) {
    return countAyatBetween(s2, a2, s1, a1);
  }

  if (s1 === s2) {
    return a2 - a1 + 1;
  }

  let total = meta1.jumlahAyat - a1 + 1;
  for (let s = s1 + 1; s < s2; s += 1) {
    total += getMadinahSurah(s).jumlahAyat;
  }
  total += a2;
  return Math.max(1, total);
}

function isPageExclusiveToSurah(surahNum: number, page: number): boolean {
  const otherSurahOnSamePage = MADINAH_SURAHS.some(
    (s) => s.nomor !== surahNum && page >= s.startPage && page <= s.endPage
  );
  return !otherSurahOnSamePage;
}

export function calculateMadinahReadingStats(params: {
  startSurah: number;
  startAyah: number;
  endSurah: number;
  endAyah: number;
  startPage?: number;
  endPage?: number;
  startJuz?: number;
  endJuz?: number;
  startSurahName?: string;
  endSurahName?: string;
  isFullPageSelection?: boolean;
}): MushafCalculationStats {
  let s1 = Math.max(1, Math.min(114, params.startSurah));
  let s2 = Math.max(1, Math.min(114, params.endSurah));
  let a1 = Math.max(1, Math.min(getMadinahSurah(s1).jumlahAyat, params.startAyah));
  let a2 = Math.max(1, Math.min(getMadinahSurah(s2).jumlahAyat, params.endAyah));
  let p1 = params.startPage;
  let p2 = params.endPage;
  let j1 = params.startJuz;
  let j2 = params.endJuz;
  let name1 = params.startSurahName;
  let name2 = params.endSurahName;

  if (compareSurahAyah(s1, a1, s2, a2) > 0) {
    [s1, s2] = [s2, s1];
    [a1, a2] = [a2, a1];
    [p1, p2] = [p2, p1];
    [j1, j2] = [j2, j1];
    [name1, name2] = [name2, name1];
  }

  const meta1 = getMadinahSurah(s1);
  const meta2 = getMadinahSurah(s2);
  const resolvedName1 = name1 || meta1.namaLatin;
  const resolvedName2 = name2 || meta2.namaLatin;

  const resolvedStartPage =
    typeof p1 === 'number' && p1 >= 1 && p1 <= 604 ? p1 : estimateAyahMadinahPage(s1, a1);
  const resolvedEndPage =
    typeof p2 === 'number' && p2 >= 1 && p2 <= 604 ? p2 : estimateAyahMadinahPage(s2, a2);

  const startJuz =
    typeof j1 === 'number' && j1 >= 1 && j1 <= 30 ? j1 : getJuzForSurahAyah(s1, a1);
  const endJuz =
    typeof j2 === 'number' && j2 >= 1 && j2 <= 30 ? j2 : getJuzForSurahAyah(s2, a2);

  const ayahCount = countAyatBetween(s1, a1, s2, a2);
  const rawPageSpan = Math.max(1, Math.abs(resolvedEndPage - resolvedStartPage) + 1);

  // Determine whether a 1-page reading completed >= 1 full page vs <1 page
  const isCompleteSingleSurahPage =
    s1 === s2 &&
    a1 === 1 &&
    a2 === meta1.jumlahAyat &&
    meta1.startPage === meta1.endPage &&
    isPageExclusiveToSurah(s1, resolvedStartPage);

  const isLessThanOnePage =
    rawPageSpan === 1 &&
    !params.isFullPageSelection &&
    !isCompleteSingleSurahPage &&
    ayahCount < 10;

  const fullPages = isLessThanOnePage ? 0 : rawPageSpan;
  const mutabaahPages = fullPages;

  // Count only surahs completed in full (from ayah 1 to final ayah)
  let completedSurahCount = 0;
  for (let s = s1; s <= s2; s += 1) {
    const sMeta = getMadinahSurah(s);
    const startsAtFirst = s > s1 || a1 === 1;
    const endsAtLast = s < s2 || a2 === sMeta.jumlahAyat;
    if (startsAtFirst && endsAtLast) {
      completedSurahCount += 1;
    }
  }

  // Count only full juz completed (either full juz boundaries or full 20-page Madinah juz multiples)
  let fullJuzByBounds = 0;
  for (const b of MADINAH_JUZ_BOUNDS) {
    if (
      compareSurahAyah(s1, a1, b.startSurah, b.startAyah) <= 0 &&
      compareSurahAyah(s2, a2, b.endSurah, b.endAyah) >= 0
    ) {
      fullJuzByBounds += 1;
    }
  }
  const completedJuzCount = Math.max(fullJuzByBounds, Math.floor(fullPages / 20));

  const rangeLabel =
    s1 === s2
      ? a1 === a2
        ? `${resolvedName1} ${a1}`
        : `${resolvedName1} ${a1}–${a2}`
      : `${resolvedName1} ${a1} – ${resolvedName2} ${a2}`;

  const parts: string[] = [];
  if (ayahCount >= 1) {
    parts.push(`${ayahCount} ayat`);
  }
  if (fullPages >= 1) {
    parts.push(`${fullPages} halaman`);
  }
  if (completedSurahCount >= 1) {
    parts.push(`${completedSurahCount} surat`);
  }
  if (completedJuzCount >= 1) {
    parts.push(`${completedJuzCount} juz`);
  }

  const detailBadge = parts.join(' • ');
  const summaryText = detailBadge ? `${rangeLabel} (${detailBadge})` : rangeLabel;

  return {
    startSurah: s1,
    startAyah: a1,
    startPage: resolvedStartPage,
    startJuz,
    endSurah: s2,
    endAyah: a2,
    endPage: resolvedEndPage,
    endJuz,
    surahCount: completedSurahCount,
    ayahCount,
    pageSpan: fullPages,
    isLessThanOnePage,
    mutabaahPages,
    juzCount: completedJuzCount,
    rangeLabel,
    detailBadge,
    summaryText,
  };
}
