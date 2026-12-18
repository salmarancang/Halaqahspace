import React, { useEffect, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  FileText,
  LocateFixed,
  Lock,
  MapPin,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Video,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  ATTENDANCE_CLAIM_WINDOW_MS,
  ATTENDANCE_PRESENT_WINDOW_MS,
  AttendanceRecord,
  AttendanceSession,
  formatCountdownHMS,
  formatWibTime,
  getTodayDateString,
  haversineMeters,
  isSuperAdminEmail,
  MeetingSettings,
  UserProfile,
} from '../types';

export const AttendanceView: React.FC<{
  profile: UserProfile;
  meeting: MeetingSettings;
  attendanceList: AttendanceRecord[];
  attendanceSessions: AttendanceSession[];
}> = ({ profile, meeting, attendanceList, attendanceSessions }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);

  const [gpsStatus, setGpsStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [distanceMeters, setDistanceMeters] = useState<number | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [entryTab, setEntryTab] = useState<'hadir' | 'claim'>('hadir');
  const [claimType, setClaimType] = useState<'izin' | 'sakit'>('izin');
  const [claimNotes, setClaimNotes] = useState('');
  const [submittingClaim, setSubmittingClaim] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const todayStr = getTodayDateString();
  const todayRecord = attendanceList.find((r) => r.sessionDate === todayStr) || null;
  const alreadyCheckedInToday = Boolean(todayRecord);
  const currentAuthEmail = auth.currentUser?.email;
  const isAdminBypass =
    isSuperAdminEmail(currentAuthEmail) ||
    isSuperAdminEmail(profile.recoveryEmail) ||
    profile.role === 'admin';

  const todaySession = attendanceSessions.find((s) => s.sessionDate === todayStr) || null;
  const todayStartMs =
    todaySession?.waktuMulaiPresensi && typeof todaySession.waktuMulaiPresensi.toMillis === 'function'
      ? todaySession.waktuMulaiPresensi.toMillis()
      : 0;
  const isSessionOpenedToday = Boolean(todaySession && todayStartMs > 0);
  const presentCloseMs = todayStartMs ? todayStartMs + ATTENDANCE_PRESENT_WINDOW_MS : 0;
  const claimCloseMs = todayStartMs ? todayStartMs + ATTENDANCE_CLAIM_WINDOW_MS : 0;

  const isPresentWindowOpen = isAdminBypass || (isSessionOpenedToday && nowMs <= presentCloseMs);
  const isPresentWindowExpired = !isAdminBypass && isSessionOpenedToday && nowMs > presentCloseMs;
  const isClaimWindowOpen = !isAdminBypass && isSessionOpenedToday && nowMs <= claimCloseMs;
  const isClaimWindowExpired = !isAdminBypass && isSessionOpenedToday && nowMs > claimCloseMs;

  const claimablePastSession = !isAdminBypass
    ? attendanceSessions.find((s) => {
        if (s.sessionDate >= todayStr || s.mode === 'holiday' || !s.waktuMulaiPresensi) return false;
        const start =
          typeof s.waktuMulaiPresensi.toMillis === 'function'
            ? s.waktuMulaiPresensi.toMillis()
            : 0;
        if (!start) return false;
        if (nowMs > start + ATTENDANCE_CLAIM_WINDOW_MS) return false;
        return !attendanceList.some((r) => r.sessionDate === s.sessionDate);
      }) || null
    : null;

  useEffect(() => {
    if (isPresentWindowExpired && isClaimWindowOpen) {
      setEntryTab('claim');
    }
  }, [isPresentWindowExpired, isClaimWindowOpen]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play().catch(() => {});
    }
  }, [cameraActive]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const startLiveCamera = async () => {
    setCameraError(null);
    setCapturedPhoto(null);
    stopCamera();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Browser ini tidak mendukung kamera WebRTC langsung. Gunakan Chrome/Safari modern.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 960 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
    } catch {
      setCameraError(
        'Izin kamera ditolak atau kamera sedang digunakan aplikasi lain. Aktifkan izin kamera untuk presensi.'
      );
    }
  };

  const captureSelfieFromStream = () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      setCameraError('Kamera masih memuat gambar. Tunggu sebentar lalu klik Ambil Foto Selfie.');
      return;
    }

    const targetWidth = 480;
    const targetHeight = 360;
    const targetRatio = targetWidth / targetHeight;

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const sourceRatio = vw / vh;

    // Center-crop source frame to match 4:3 target without stretching/squishing
    let sx = 0;
    let sy = 0;
    let sWidth = vw;
    let sHeight = vh;

    if (sourceRatio > targetRatio) {
      sWidth = vh * targetRatio;
      sx = (vw - sWidth) / 2;
    } else if (sourceRatio < targetRatio) {
      sHeight = vw / targetRatio;
      sy = (vh - sHeight) / 2;
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Mirror selfie horizontally so captured image matches live mirrored preview
    ctx.save();
    ctx.translate(targetWidth, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, sWidth, sHeight, 0, 0, targetWidth, targetHeight);
    ctx.restore();

    let dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    if (dataUrl.length > 170000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.55);
    }
    setCapturedPhoto(dataUrl);
    stopCamera();
  };

  const checkGPS = () => {
    setGpsStatus('loading');
    setGpsError(null);
    if (!navigator.geolocation) {
      setGpsStatus('error');
      setGpsError('Perangkat tidak mendukung GPS / Geolocation.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setCoords({ lat, lng });
        const dist = haversineMeters(lat, lng, meeting.targetLat, meeting.targetLng);
        setDistanceMeters(dist);
        setGpsStatus('ready');
      },
      (err) => {
        setGpsStatus('error');
        setGpsError(
          err.code === 1
            ? 'Izin lokasi ditolak. Aktifkan GPS browser untuk verifikasi radius.'
            : 'Gagal membaca sinyal GPS. Coba pindah ke area terbuka lalu ulangi.'
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const isWithinRadius =
    isAdminBypass ||
    meeting.mode === 'online' ||
    (distanceMeters !== null && distanceMeters <= meeting.radiusMeters);

  const handleSubmitAttendance = async () => {
    setFeedback(null);
    if (meeting.mode === 'holiday') {
      setFeedback({
        type: 'err',
        text: 'Mode Libur sedang aktif. Presensi dinonaktifkan agar tidak memotong persentase kehadiran.',
      });
      return;
    }
    if (alreadyCheckedInToday) {
      setFeedback({ type: 'err', text: 'Anda sudah mencatat presensi pada tanggal hari ini.' });
      return;
    }
    if (!isAdminBypass) {
      if (!isSessionOpenedToday) {
        setFeedback({
          type: 'err',
          text: 'Sesi presensi hadir belum dimulai. Tunggu Admin melakukan presensi hadir terlebih dahulu.',
        });
        return;
      }
      if (!isPresentWindowOpen) {
        setFeedback({
          type: 'err',
          text: `Waktu presensi hadir (3 jam) sudah ditutup pada pukul ${formatWibTime(presentCloseMs)}. Silakan ajukan Izin/Sakit jika masih dalam batas 24 jam.`,
        });
        return;
      }
    }
    if (!capturedPhoto) {
      setFeedback({
        type: 'err',
        text: 'Wajib mengambil foto selfie langsung dari kamera sebelum mengirim presensi.',
      });
      return;
    }
    if (meeting.mode === 'offline' && !isAdminBypass) {
      if (!coords || distanceMeters === null) {
        setFeedback({ type: 'err', text: 'Silakan verifikasi lokasi GPS Anda terlebih dahulu.' });
        return;
      }
      if (distanceMeters > meeting.radiusMeters) {
        setFeedback({
          type: 'err',
          text: `Jarak Anda ${distanceMeters} m melebihi batas maksimal ${meeting.radiusMeters} m dari titik pertemuan.`,
        });
        return;
      }
    }

    setSubmitting(true);
    try {
      // When Super Admin checks in, store waktuMulaiPresensi (server timestamp) for today's session
      if (isAdminBypass) {
        const sessionRef = doc(db, 'attendanceSessions', todayStr);
        try {
          const existingSess = await getDoc(sessionRef);
          if (!existingSess.exists()) {
            await setDoc(sessionRef, {
              id: todayStr,
              sessionDate: todayStr,
              title: meeting.title,
              mode: meeting.mode,
              waktuMulaiPresensi: serverTimestamp(),
              startedByUid: profile.uid,
              startedByName: profile.fullName,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            await updateDoc(sessionRef, {
              title: meeting.title,
              mode: meeting.mode,
              waktuMulaiPresensi: serverTimestamp(),
              startedByUid: profile.uid,
              startedByName: profile.fullName,
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `attendanceSessions/${todayStr}`);
        }
      }

      const recordId = `att_${profile.uid}_${todayStr}_${Date.now()}`
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 128);
      const status = meeting.mode === 'online' ? 'online' : 'hadir';
      const payload = {
        id: recordId,
        uid: profile.uid,
        userName: profile.fullName,
        sessionDate: todayStr,
        mode: meeting.mode,
        status,
        distanceMeters:
          meeting.mode === 'online'
            ? 0
            : isAdminBypass
              ? distanceMeters ?? 0
              : distanceMeters ?? 0,
        latitude: coords?.lat ?? 0,
        longitude: coords?.lng ?? 0,
        photoDataUrl: capturedPhoto,
        notes:
          meeting.mode === 'online'
            ? notes.trim() || 'Hadir Online (Pertemuan di Luar / GMeet)'
            : notes.trim() ||
              (isAdminBypass
                ? 'Presensi Admin (Mode Admin: Bebas radius GPS)'
                : 'Hadir di tempat tepat waktu'),
        createdAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'attendance', recordId), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `attendance/${recordId}`);
      }

      try {
        await updateDoc(doc(db, 'users', profile.uid), {
          xp: increment(25),
          lastActiveAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${profile.uid}`);
      }

      try {
        const logId = `log_${profile.uid}_${Date.now()}`;
        await addDoc(collection(db, 'activityLogs'), {
          id: logId,
          uid: profile.uid,
          userName: profile.fullName,
          event: 'check_in',
          detail:
            status === 'online'
              ? isAdminBypass
                ? 'Presensi Admin Online (Sesi 3 jam dibuka)'
                : 'Presensi Hadir Online (GMeet)'
              : isAdminBypass
                ? 'Presensi Admin (Sesi 3 jam dibuka)'
                : `Presensi di Tempat (${distanceMeters ?? 0} m)`,
          createdAt: serverTimestamp(),
        });
      } catch {
        // non-blocking log
      }

      setCapturedPhoto(null);
      setNotes('');
      setFeedback({
        type: 'ok',
        text: isAdminBypass
          ? 'Alhamdulillah, presensi Admin tercatat (+25 XP) & batas waktu hadir 3 jam resmi dimulai!'
          : 'Alhamdulillah, presensi berhasil tercatat (+25 XP)!',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitClaim = async (targetSession: AttendanceSession) => {
    setFeedback(null);
    const cleanReason = claimNotes.trim();
    if (cleanReason.length < 3) {
      setFeedback({
        type: 'err',
        text: 'Mohon isi alasan Izin atau Sakit secara singkat (minimal 3 karakter).',
      });
      return;
    }
    const sessStart =
      targetSession.waktuMulaiPresensi &&
      typeof targetSession.waktuMulaiPresensi.toMillis === 'function'
        ? targetSession.waktuMulaiPresensi.toMillis()
        : 0;
    if (!sessStart || Date.now() > sessStart + ATTENDANCE_CLAIM_WINDOW_MS) {
      setFeedback({
        type: 'err',
        text: 'Batas waktu pengajuan Izin/Sakit (24 jam) untuk sesi tersebut sudah berakhir.',
      });
      return;
    }
    if (attendanceList.some((r) => r.sessionDate === targetSession.sessionDate)) {
      setFeedback({
        type: 'err',
        text: `Anda sudah memiliki catatan presensi pada sesi ${targetSession.sessionDate}.`,
      });
      return;
    }

    setSubmittingClaim(true);
    try {
      const recordId = `att_${claimType}_${profile.uid}_${targetSession.sessionDate}_${Date.now()}`
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 128);
      const payload = {
        id: recordId,
        uid: profile.uid,
        userName: profile.fullName,
        sessionDate: targetSession.sessionDate,
        mode: targetSession.mode === 'online' ? 'online' : 'offline',
        status: claimType,
        approvalStatus: 'pending',
        distanceMeters: 0,
        latitude: 0,
        longitude: 0,
        photoDataUrl: '',
        notes: cleanReason.slice(0, 280),
        createdAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'attendance', recordId), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `attendance/${recordId}`);
      }

      try {
        await addDoc(collection(db, 'activityLogs'), {
          id: `log_${profile.uid}_${Date.now()}`,
          uid: profile.uid,
          userName: profile.fullName,
          event: 'check_in',
          detail: `Mengajukan ${claimType === 'izin' ? 'Izin' : 'Sakit'} sesi ${targetSession.sessionDate}`,
          createdAt: serverTimestamp(),
        });
      } catch {
        // non-blocking log
      }

      setClaimNotes('');
      setFeedback({
        type: 'ok',
        text: `Pengajuan ${claimType === 'izin' ? 'Izin' : 'Sakit'} untuk sesi ${targetSession.sessionDate} berhasil dikirim dan menunggu persetujuan Admin.`,
      });
    } finally {
      setSubmittingClaim(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="rounded-3xl border border-[#FBCFE8] bg-white p-6 sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold text-[#DB2777]">Presensi Cerdas Anti-Curang</p>
            <h1 className="mt-1 text-2xl font-bold text-[#1F2937]">{meeting.title}</h1>
            <p className="mt-1 text-sm text-[#6B7280]">
              Tanggal: <span className="font-mono-tabular">{todayStr}</span> · Mode:{' '}
              <strong className="text-[#BE185D]">
                {meeting.mode === 'offline'
                  ? `Offline (Radius maks. ${meeting.radiusMeters} m)`
                  : meeting.mode === 'online'
                    ? 'Online (GMeet / Pertemuan di Luar)'
                    : 'Libur (UTS/UAS/Tanggal Merah)'}
              </strong>
            </p>
          </div>
        </div>

        {/* Session Time Window Banner (3h Hadir / 24h Izin-Sakit / Alpha Info) */}
        {meeting.mode !== 'holiday' && (
          <div className="mt-5">
            {!isSessionOpenedToday ? (
              <div
                className={`flex items-start gap-3 rounded-2xl border p-4 text-xs ${
                  isAdminBypass
                    ? 'border-[#FBCFE8] bg-[#FDF2F5] text-[#9D174D]'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#DB2777]" />
                <div>
                  <p className="font-bold">
                    {isAdminBypass
                      ? 'Sesi Presensi Hari Ini Belum Dibuka'
                      : 'Sesi Presensi Belum Dibuka oleh Admin / PJ'}
                  </p>
                  <p className="mt-0.5 leading-relaxed">
                    {isAdminBypass
                      ? 'Saat Anda mengirim presensi hadir hari ini, waktuMulaiPresensi tercatat otomatis dan peserta mendapat batas waktu 3 jam untuk presensi hadir (serta 24 jam untuk pengajuan Izin/Sakit).'
                      : 'Menunggu Admin melakukan presensi hadir untuk membuka sesi. Tombol Kirim Presensi Sekarang akan aktif otomatis selama 3 jam sejak Admin absen.'}
                  </p>
                </div>
              </div>
            ) : nowMs <= presentCloseMs ? (
              <div className="flex flex-col gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/90 p-4 text-xs text-emerald-950 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  <div>
                    <p className="font-bold text-sm">
                      Batas presensi hadir: pukul {formatWibTime(presentCloseMs)} (tersisa{' '}
                      <span className="font-mono-tabular">
                        {formatCountdownHMS(presentCloseMs - nowMs)}
                      </span>
                      )
                    </p>
                    <p className="mt-0.5 text-emerald-800">
                      Sesi dimulai oleh {todaySession?.startedByName || 'Admin'} pukul{' '}
                      {formatWibTime(todayStartMs)}. Batas pengajuan Izin/Sakit s.d. 24 jam (
                      {formatWibTime(claimCloseMs)}).
                    </p>
                  </div>
                </div>
                <span className="inline-flex w-fit shrink-0 items-center rounded-lg bg-emerald-700 px-3 py-1.5 font-mono-tabular text-xs font-bold text-white">
                  Sisa {formatCountdownHMS(presentCloseMs - nowMs)}
                </span>
              </div>
            ) : nowMs <= claimCloseMs ? (
              <div className="flex flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <div>
                    <p className="font-bold text-sm text-amber-950">
                      Waktu presensi hadir (3 jam) sudah ditutup pada pukul{' '}
                      {formatWibTime(presentCloseMs)}
                    </p>
                    <p className="mt-0.5 leading-relaxed text-amber-900">
                      Peserta tidak dapat lagi mengisi presensi Hadir, tetapi masih bisa mengajukan{' '}
                      <strong>Izin / Sakit</strong> hingga batas maksimal 24 jam pada pukul{' '}
                      <strong>{formatWibTime(claimCloseMs)}</strong> (tersisa{' '}
                      <span className="font-mono-tabular font-bold">
                        {formatCountdownHMS(claimCloseMs - nowMs)}
                      </span>
                      ).
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
                <div>
                  <p className="font-bold text-sm">
                    Batas Waktu Presensi Hadir (3 Jam) &amp; Izin/Sakit (24 Jam) Telah Berakhir
                  </p>
                  <p className="mt-0.5 leading-relaxed">
                    Batas 24 jam berakhir pada pukul {formatWibTime(claimCloseMs)}. Peserta yang
                    belum hadir atau tidak memiliki klaim Izin/Sakit disetujui otomatis tercatat{' '}
                    <strong>Alpha</strong>.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {meeting.mode === 'holiday' ? (
          <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-900">
            <h2 className="text-base font-bold">Presensi Sedang Dinonaktifkan (Mode Libur)</h2>
            <p className="mt-1.5 text-sm leading-relaxed">
              Admin/PJ mengaktifkan mode libur untuk pertemuan ini (UTS/UAS/Tanggal Merah).
              Persentase kehadiran Anda tetap aman dan tidak akan berkurang.
            </p>
          </div>
        ) : todayRecord ? (
          <div
            className={`mt-6 flex items-center gap-3 rounded-2xl border p-5 ${
              todayRecord.status === 'alpha' || todayRecord.approvalStatus === 'rejected'
                ? 'border-rose-200 bg-rose-50 text-rose-900'
                : todayRecord.status === 'izin' || todayRecord.status === 'sakit'
                  ? todayRecord.approvalStatus === 'approved'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            <CheckCircle2 className="h-6 w-6 shrink-0" />
            <div>
              <p className="text-sm font-bold">
                {todayRecord.status === 'alpha'
                  ? 'Status Kehadiran Hari Ini: ALPHA'
                  : todayRecord.status === 'izin' || todayRecord.status === 'sakit'
                    ? todayRecord.approvalStatus === 'rejected'
                      ? `Pengajuan ${todayRecord.status.toUpperCase()} Ditolak`
                      : todayRecord.approvalStatus === 'approved'
                        ? `Pengajuan ${todayRecord.status.toUpperCase()} Disetujui Admin`
                        : `Pengajuan ${todayRecord.status.toUpperCase()} Terkirim (Menunggu Persetujuan Admin)`
                    : 'Presensi Hadir Hari Ini Sudah Tercatat'}
              </p>
              <p className="text-xs opacity-90">
                {todayRecord.notes || 'Terima kasih sudah menjaga kedisiplinan halaqah.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            {!isAdminBypass && isSessionOpenedToday && (
              <div className="flex flex-wrap gap-2 rounded-2xl bg-[#FDF2F5] p-1.5 border border-[#FBCFE8]">
                <button
                  type="button"
                  onClick={() => setEntryTab('hadir')}
                  className={`flex-1 min-h-[40px] rounded-xl px-4 text-xs font-semibold transition-colors cursor-pointer ${
                    entryTab === 'hadir'
                      ? 'bg-[#DB2777] text-white shadow-sm'
                      : 'text-[#6B7280] hover:text-[#1F2937]'
                  }`}
                >
                  {isPresentWindowOpen
                    ? 'Presensi Hadir (Offline / Online)'
                    : 'Presensi Hadir (Ditutup > 3 Jam)'}
                </button>
                <button
                  type="button"
                  disabled={!isClaimWindowOpen}
                  onClick={() => setEntryTab('claim')}
                  className={`flex-1 min-h-[40px] rounded-xl px-4 text-xs font-semibold transition-colors ${
                    !isClaimWindowOpen
                      ? 'text-gray-400 cursor-not-allowed'
                      : entryTab === 'claim'
                        ? 'bg-[#DB2777] text-white shadow-sm cursor-pointer'
                        : 'text-[#6B7280] hover:text-[#1F2937] cursor-pointer'
                  }`}
                >
                  Ajukan Izin / Sakit (Batas 24 Jam)
                </button>
              </div>
            )}

            {(isAdminBypass || entryTab === 'hadir') && (
              <div className="grid gap-6 lg:grid-cols-2">
            {/* Step 1: GPS Verification or Online Mode Declaration */}
            <div className="rounded-2xl border border-[#FBCFE8] bg-[#FDF2F5]/60 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#1F2937]">
                  {meeting.mode === 'offline'
                    ? '1. Verifikasi Lokasi GPS Real-Time'
                    : '1. Status Pertemuan Online (GMeet)'}
                </h2>
                <MapPin className="h-4 w-4 text-[#DB2777]" />
              </div>

              {meeting.mode === 'offline' ? (
                isAdminBypass ? (
                  <div className="space-y-3">
                    <div className="flex items-start gap-2.5 rounded-xl border border-[#DB2777]/35 bg-[#FCE7F3]/80 p-3.5 text-xs text-[#9D174D]">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#DB2777]" />
                      <div>
                        <p className="font-bold">Mode Admin: Bebas radius GPS</p>
                        <p className="mt-0.5 leading-relaxed text-[#BE185D]">
                          Anda masuk sebagai Admin. Validasi jarak GPS dilewati—silakan ambil foto
                          selfie langsung dan klik &ldquo;Kirim Presensi Sekarang&rdquo; dari mana
                          saja.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={checkGPS}
                      disabled={gpsStatus === 'loading'}
                      className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-[#FBCFE8] bg-white px-4 py-2 text-xs font-semibold text-[#BE185D] transition-colors hover:bg-[#FCE7F3] cursor-pointer"
                    >
                      <LocateFixed className="h-3.5 w-3.5" />
                      {gpsStatus === 'loading'
                        ? 'Mendeteksi Koordinat...'
                        : 'Cek Lokasi Saya (Opsional)'}
                    </button>

                    {gpsStatus === 'ready' && distanceMeters !== null && (
                      <p className="rounded-xl border border-[#FBCFE8] bg-white px-3.5 py-2.5 text-xs text-[#4B5563] tabular-nums">
                        Terdeteksi jarak {distanceMeters} meter dari titik koordinat (diizinkan oleh
                        Mode Admin: Bebas radius GPS).
                      </p>
                    )}

                    {gpsError && (
                      <p className="rounded-xl border border-[#FBCFE8] bg-white p-3 text-xs text-[#6B7280]">
                        {gpsError} Presensi Admin tetap dapat dikirim tanpa GPS.
                      </p>
                    )}
                  </div>
                ) : (
                  <>
                    <p className="text-xs leading-relaxed text-[#6B7280]">
                      Pastikan Anda berada dalam radius maksimal{' '}
                      <strong className="text-[#1F2937]">{meeting.radiusMeters} meter</strong> dari
                      titik lokasi yang ditentukan oleh PJ/Admin.
                    </p>

                    <button
                      type="button"
                      onClick={checkGPS}
                      disabled={gpsStatus === 'loading'}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#FBCFE8] bg-white px-4 py-2.5 text-sm font-semibold text-[#BE185D] transition-colors hover:bg-[#FCE7F3] cursor-pointer"
                    >
                      <LocateFixed className="h-4 w-4" />
                      {gpsStatus === 'loading' ? 'Mendeteksi Koordinat...' : 'Cek Lokasi Saya Sekarang'}
                    </button>

                    {gpsStatus === 'ready' && distanceMeters !== null && (
                      <div
                        className={`rounded-xl border p-3.5 text-xs ${
                          isWithinRadius
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                            : 'border-rose-200 bg-rose-50 text-rose-900'
                        }`}
                      >
                        <p className="font-bold tabular-nums">
                          Jarak ke titik halaqah: {distanceMeters} meter
                        </p>
                        <p className="mt-1">
                          {isWithinRadius
                            ? 'Lokasi valid! Anda berada di dalam area pertemuan.'
                            : `Di luar radius (${meeting.radiusMeters} m). Dekati lokasi pertemuan lalu cek ulang.`}
                        </p>
                      </div>
                    )}

                    {gpsError && (
                      <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                        {gpsError}
                      </p>
                    )}
                  </>
                )
              ) : (
                <div className="space-y-3">
                  {isAdminBypass && (
                    <div className="flex items-center gap-2 rounded-xl border border-[#DB2777]/35 bg-[#FCE7F3]/80 px-3.5 py-2.5 text-xs font-bold text-[#9D174D]">
                      <ShieldCheck className="h-4 w-4 shrink-0 text-[#DB2777]" />
                      Mode Admin: Bebas radius GPS
                    </div>
                  )}
                  <div className="rounded-xl border border-[#FBCFE8] bg-white p-4 text-xs leading-relaxed text-[#4B5563]">
                    <p className="font-semibold text-[#BE185D]">
                      Status: Hadir (Hadir Online · GMeet / Pertemuan di Luar)
                    </p>
                    <p className="mt-1">
                      Mode Online bebas dari batasan radius 100 meter GPS. Peserta tetap wajib
                      mengambil selfie kamera live dan tetap tercatat berstatus Hadir (Hadir Online).
                    </p>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#1F2937]">
                  Catatan Kehadiran (Opsional)
                </label>
                <input
                  type="text"
                  maxLength={250}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={
                    meeting.mode === 'online'
                      ? 'Hadir Online via GMeet'
                      : 'Contoh: Hadir di Aula Masjid Lt. 2'
                  }
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#FBCFE8] bg-white px-3.5 text-sm text-[#1F2937] outline-none focus:border-[#DB2777]"
                />
              </div>
            </div>

            {/* Step 2: Live Camera Only (Zero Gallery Upload) */}
            <div className="rounded-2xl border border-[#FBCFE8] bg-[#FDF2F5]/60 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#1F2937]">
                  2. Selfie Langsung (Kamera Live)
                </h2>
                <Camera className="h-4 w-4 text-[#DB2777]" />
              </div>

              <div className="flex items-start gap-2 rounded-xl bg-[#FCE7F3]/75 px-3.5 py-2.5 text-xs text-[#BE185D]">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Unggahan dari galeri atau file manager diblokir sistem. Ambil foto langsung dari
                  kamera perangkat.
                </span>
              </div>

              {!cameraActive && !capturedPhoto && (
                <button
                  type="button"
                  onClick={() => void startLiveCamera()}
                  className="flex min-h-[160px] w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#FBCFE8] bg-white p-6 text-center transition-colors hover:border-[#DB2777] cursor-pointer"
                >
                  <Video className="h-8 w-8 text-[#DB2777]" />
                  <span className="text-sm font-semibold text-[#1F2937]">
                    Buka Kamera Live Sekarang
                  </span>
                  <span className="text-xs text-[#6B7280]">
                    Kamera depan akan aktif untuk verifikasi wajah
                  </span>
                </button>
              )}

              {cameraActive && (
                <div className="space-y-3">
                  <div className="relative mx-auto aspect-[4/3] w-full max-w-md overflow-hidden rounded-2xl border border-[#FBCFE8] bg-black">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="h-full w-full scale-x-[-1] object-cover object-center"
                    />
                  </div>
                  <div className="flex gap-2.5">
                    <button
                      type="button"
                      onClick={captureSelfieFromStream}
                      className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#DB2777] px-4 text-sm font-semibold text-white hover:bg-[#BE185D] cursor-pointer"
                    >
                      <Camera className="h-4 w-4" />
                      Ambil Foto Selfie
                    </button>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="min-h-[44px] rounded-xl border border-gray-200 bg-white px-4 text-xs font-semibold text-[#6B7280] cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              )}

              {capturedPhoto && (
                <div className="space-y-3">
                  <div className="relative mx-auto aspect-[4/3] w-full max-w-md overflow-hidden rounded-2xl border border-[#FBCFE8] bg-[#FDF2F5]">
                    <img
                      src={capturedPhoto}
                      alt="Hasil selfie live presensi"
                      className="h-full w-full object-cover object-center"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void startLiveCamera()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#FBCFE8] bg-white px-3.5 text-xs font-semibold text-[#BE185D] hover:bg-[#FCE7F3] cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Foto Ulang dari Kamera
                  </button>
                </div>
              )}

              {cameraError && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                  {cameraError}
                </p>
              )}
            </div>
          </div>
            )}

            {/* Izin / Sakit Claim Form (available within 24h of Admin waktuMulaiPresensi) */}
            {!isAdminBypass && entryTab === 'claim' && isSessionOpenedToday && todaySession && (
              <div className="rounded-2xl border border-[#FBCFE8] bg-[#FDF2F5]/60 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-[#1F2937]">
                      Formulir Pengajuan Izin / Sakit (Maksimal 24 Jam)
                    </h2>
                    <p className="text-xs text-[#6B7280]">
                      Klaim akan diperiksa oleh Admin/PJ. Melewati 24 jam tanpa klaim disetujui
                      akan tercatat Alpha.
                    </p>
                  </div>
                  <FileText className="h-5 w-5 text-[#DB2777]" />
                </div>

                {!isClaimWindowOpen ? (
                  <p className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-semibold text-rose-800">
                    Batas waktu pengajuan Izin/Sakit (24 jam) untuk sesi hari ini telah berakhir.
                  </p>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setClaimType('izin')}
                        className={`min-h-[42px] rounded-xl border px-4 text-xs font-bold transition-colors cursor-pointer ${
                          claimType === 'izin'
                            ? 'border-[#DB2777] bg-[#DB2777] text-white'
                            : 'border-[#FBCFE8] bg-white text-[#1F2937] hover:bg-[#FCE7F3]'
                        }`}
                      >
                        Izin (Keperluan Mendesak)
                      </button>
                      <button
                        type="button"
                        onClick={() => setClaimType('sakit')}
                        className={`min-h-[42px] rounded-xl border px-4 text-xs font-bold transition-colors cursor-pointer ${
                          claimType === 'sakit'
                            ? 'border-[#DB2777] bg-[#DB2777] text-white'
                            : 'border-[#FBCFE8] bg-white text-[#1F2937] hover:bg-[#FCE7F3]'
                        }`}
                      >
                        Sakit (Uzur Kesehatan)
                      </button>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#1F2937]">
                        Keterangan / Alasan {claimType === 'izin' ? 'Izin' : 'Sakit'}
                      </label>
                      <textarea
                        rows={3}
                        maxLength={280}
                        value={claimNotes}
                        onChange={(e) => setClaimNotes(e.target.value)}
                        placeholder={
                          claimType === 'izin'
                            ? 'Contoh: Izin ada agenda ujian praktikum / urusan keluarga mendesak...'
                            : 'Contoh: Sakit demam dan sedang istirahat di rumah...'
                        }
                        className="mt-1.5 w-full rounded-xl border border-[#FBCFE8] bg-white p-3 text-sm text-[#1F2937] outline-none focus:border-[#DB2777]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs font-semibold text-[#BE185D] tabular-nums">
                        Sisa waktu pengajuan: {formatCountdownHMS(claimCloseMs - nowMs)}
                      </span>
                      <button
                        type="button"
                        disabled={submittingClaim}
                        onClick={() => void handleSubmitClaim(todaySession)}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#DB2777] px-6 text-sm font-semibold text-white hover:bg-[#BE185D] disabled:opacity-60 cursor-pointer"
                      >
                        <FileText className="h-4 w-4" />
                        {submittingClaim
                          ? 'Mengirim Pengajuan...'
                          : `Kirim Pengajuan ${claimType === 'izin' ? 'Izin' : 'Sakit'}`}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {feedback && (
          <div
            className={`mt-5 rounded-xl border px-4 py-3 text-sm font-medium ${
              feedback.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {meeting.mode !== 'holiday' && !alreadyCheckedInToday && (isAdminBypass || entryTab === 'hadir') && (
          <div className="mt-6 flex flex-col items-stretch justify-end gap-2 sm:flex-row sm:items-center">
            {!isAdminBypass && !isPresentWindowOpen && (
              <p className="text-xs font-semibold text-rose-700 sm:mr-3">
                {!isSessionOpenedToday
                  ? 'Tombol terkunci: menunggu Admin melakukan presensi hadir.'
                  : isClaimWindowOpen
                    ? 'Waktu presensi hadir 3 jam sudah ditutup. Gunakan tab Ajukan Izin / Sakit.'
                    : 'Waktu presensi hadir & klaim 24 jam sudah ditutup.'}
              </p>
            )}
            <button
              type="button"
              disabled={submitting || (!isAdminBypass && !isPresentWindowOpen)}
              onClick={() => void handleSubmitAttendance()}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#DB2777] px-7 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#BE185D] disabled:cursor-not-allowed disabled:bg-gray-300 disabled:text-gray-600 cursor-pointer"
            >
              {!isAdminBypass && !isPresentWindowOpen ? (
                <Lock className="h-4 w-4" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {submitting
                ? 'Mengirim Presensi...'
                : !isAdminBypass && !isSessionOpenedToday
                  ? 'Presensi Belum Dibuka Admin'
                  : !isAdminBypass && !isPresentWindowOpen
                    ? 'Presensi Hadir Ditutup (Lewat 3 Jam)'
                    : 'Kirim Presensi Sekarang'}
            </button>
          </div>
        )}
      </div>

      {/* Past 24-Hour Session Still Open for Izin / Sakit Claim */}
      {claimablePastSession && (
        <div className="rounded-3xl border border-amber-200 bg-amber-50/90 p-6 sm:p-8 space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-bold text-amber-800">
                Sesi Kemarin Masih Terbuka untuk Izin / Sakit (&lt; 24 Jam)
              </p>
              <h2 className="text-lg font-bold text-[#1F2937]">
                {claimablePastSession.title} ({claimablePastSession.sessionDate})
              </h2>
            </div>
            <span className="rounded-xl bg-amber-200/80 px-3 py-1.5 font-mono-tabular text-xs font-bold text-amber-950">
              Sisa{' '}
              {formatCountdownHMS(
                (claimablePastSession.waktuMulaiPresensi?.toMillis() || 0) +
                  ATTENDANCE_CLAIM_WINDOW_MS -
                  nowMs
              )}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:max-w-sm">
            <button
              type="button"
              onClick={() => setClaimType('izin')}
              className={`min-h-[40px] rounded-xl border px-3 text-xs font-bold cursor-pointer ${
                claimType === 'izin'
                  ? 'border-[#DB2777] bg-[#DB2777] text-white'
                  : 'border-amber-300 bg-white text-[#1F2937]'
              }`}
            >
              Izin
            </button>
            <button
              type="button"
              onClick={() => setClaimType('sakit')}
              className={`min-h-[40px] rounded-xl border px-3 text-xs font-bold cursor-pointer ${
                claimType === 'sakit'
                  ? 'border-[#DB2777] bg-[#DB2777] text-white'
                  : 'border-amber-300 bg-white text-[#1F2937]'
              }`}
            >
              Sakit
            </button>
          </div>
          <textarea
            rows={2}
            maxLength={280}
            value={claimNotes}
            onChange={(e) => setClaimNotes(e.target.value)}
            placeholder="Tuliskan alasan Izin / Sakit untuk sesi kemarin..."
            className="w-full rounded-xl border border-amber-200 bg-white p-3 text-sm text-[#1F2937] outline-none focus:border-[#DB2777]"
          />
          <button
            type="button"
            disabled={submittingClaim}
            onClick={() => void handleSubmitClaim(claimablePastSession)}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#DB2777] px-5 text-xs font-semibold text-white hover:bg-[#BE185D] disabled:opacity-60 cursor-pointer"
          >
            <FileText className="h-4 w-4" />
            {submittingClaim
              ? 'Mengirim...'
              : `Ajukan ${claimType === 'izin' ? 'Izin' : 'Sakit'} (${claimablePastSession.sessionDate})`}
          </button>
        </div>
      )}

      {/* Personal Attendance History */}
      <div className="rounded-3xl border border-[#FBCFE8] bg-white p-6 sm:p-8">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#1F2937]">Riwayat Presensi Pribadi</h2>
            <p className="text-xs text-[#6B7280]">
              Hanya menampilkan catatan kehadiran dan selfie milik akun Anda sendiri
            </p>
          </div>
          <span className="text-xs font-semibold text-[#BE185D] tabular-nums">
            Total {attendanceList.length} catatan
          </span>
        </div>

        {attendanceList.length === 0 ? (
          <div className="mt-6 rounded-2xl bg-[#FDF2F5] p-8 text-center text-sm text-[#6B7280]">
            Belum ada riwayat presensi tercatat. Lakukan check-in pada pertemuan hari ini.
          </div>
        ) : (
          <div className="mt-5 divide-y divide-[#FCE7F3]">
            {attendanceList.map((rec) => {
              const timeStr = rec.createdAt?.toDate
                ? rec.createdAt.toDate().toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '--:--';
              return (
                <div
                  key={rec.id}
                  className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-4">
                    {rec.photoDataUrl ? (
                      <img
                        src={rec.photoDataUrl}
                        alt={`Selfie ${rec.sessionDate}`}
                        className="aspect-square h-14 w-14 shrink-0 rounded-xl border border-[#FBCFE8] object-cover object-center"
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[#FDF2F5] text-xs font-semibold text-[#6B7280]">
                        N/A
                      </div>
                    )}
                    <div>
                      <p className="text-sm font-bold text-[#1F2937] tabular-nums">
                        {rec.sessionDate} · Jam {timeStr}
                      </p>
                      <p className="mt-0.5 text-xs text-[#6B7280]">
                        Status:{' '}
                        <strong
                          className={
                            rec.status === 'alpha' || rec.approvalStatus === 'rejected'
                              ? 'text-rose-700'
                              : rec.status === 'izin' || rec.status === 'sakit'
                                ? 'text-amber-700'
                                : 'text-[#BE185D]'
                          }
                        >
                          {rec.status === 'hadir'
                            ? 'Hadir di Tempat'
                            : rec.status === 'online'
                              ? 'Hadir (Hadir Online · GMeet)'
                              : rec.status === 'izin' || rec.status === 'sakit'
                                ? `${rec.status === 'izin' ? 'Izin' : 'Sakit'} (${
                                    rec.approvalStatus === 'approved'
                                      ? 'Disetujui Admin'
                                      : rec.approvalStatus === 'rejected'
                                        ? 'Ditolak'
                                        : 'Menunggu Persetujuan'
                                  })`
                                : 'ALPHA (Tidak Hadir)'}
                        </strong>{' '}
                        {rec.status === 'izin' || rec.status === 'sakit' || rec.status === 'alpha' ? null : rec.status === 'online' || rec.mode === 'online' ? (
                          <span>· Tanpa batas radius GPS</span>
                        ) : rec.notes?.includes('Bebas radius GPS') && rec.latitude === 0 && rec.longitude === 0 ? (
                          <span>· Mode Admin: Bebas radius GPS</span>
                        ) : (
                          <span>
                            · Jarak GPS:{' '}
                            <span className="font-mono-tabular">{rec.distanceMeters} m</span>
                          </span>
                        )}
                      </p>
                      {rec.notes && <p className="mt-0.5 text-xs text-[#6B7280]">{rec.notes}</p>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
