import React, { useEffect, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  increment,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  Camera,
  CheckCircle2,
  LocateFixed,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Video,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AttendanceRecord,
  getTodayDateString,
  haversineMeters,
  MeetingSettings,
  UserProfile,
} from '../types';

export const AttendanceView: React.FC<{
  profile: UserProfile;
  meeting: MeetingSettings;
  attendanceList: AttendanceRecord[];
}> = ({ profile, meeting, attendanceList }) => {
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

  const todayStr = getTodayDateString();
  const alreadyCheckedInToday = attendanceList.some((r) => r.sessionDate === todayStr);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const startLiveCamera = async () => {
    setCameraError(null);
    setCapturedPhoto(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Browser ini tidak mendukung kamera WebRTC langsung. Gunakan Chrome/Safari modern.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);
    } catch {
      setCameraError(
        'Izin kamera ditolak atau kamera sedang digunakan aplikasi lain. Aktifkan izin kamera untuk presensi.'
      );
    }
  };

  const captureSelfieFromStream = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 240;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Mirror selfie horizontally for natural preview
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.68);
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
    if (!capturedPhoto) {
      setFeedback({
        type: 'err',
        text: 'Wajib mengambil foto selfie langsung dari kamera sebelum mengirim presensi.',
      });
      return;
    }
    if (meeting.mode === 'offline') {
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
      const recordId = `att_${profile.uid}_${todayStr}`.replace(/[^a-zA-Z0-9_-]/g, '_');
      const status = meeting.mode === 'online' ? 'online' : 'hadir';
      const payload = {
        id: recordId,
        uid: profile.uid,
        userName: profile.fullName,
        sessionDate: todayStr,
        mode: meeting.mode,
        status,
        distanceMeters: meeting.mode === 'online' ? 0 : distanceMeters ?? 0,
        latitude: coords?.lat ?? 0,
        longitude: coords?.lng ?? 0,
        photoDataUrl: capturedPhoto,
        notes:
          meeting.mode === 'online'
            ? notes.trim() || 'Hadir Online (Pertemuan di Luar / GMeet)'
            : notes.trim() || 'Hadir di tempat tepat waktu',
        createdAt: serverTimestamp(),
      };

      try {
        await addDoc(collection(db, 'attendance'), {
          ...payload,
          id: `${profile.uid}_${Date.now()}`,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'attendance');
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
              ? 'Presensi Hadir Online (GMeet)'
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
        text: 'Alhamdulillah, presensi berhasil tercatat (+25 XP)!',
      });
    } finally {
      setSubmitting(false);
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

        {meeting.mode === 'holiday' ? (
          <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-900">
            <h2 className="text-base font-bold">Presensi Sedang Dinonaktifkan (Mode Libur)</h2>
            <p className="mt-1.5 text-sm leading-relaxed">
              Admin/PJ mengaktifkan mode libur untuk pertemuan ini (UTS/UAS/Tanggal Merah).
              Persentase kehadiran Anda tetap aman dan tidak akan berkurang.
            </p>
          </div>
        ) : alreadyCheckedInToday ? (
          <div className="mt-6 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900">
            <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
            <div>
              <p className="text-sm font-bold">Presensi Hari Ini Sudah Tercatat</p>
              <p className="text-xs text-emerald-800">
                Terima kasih sudah hadir dan menjaga kedisiplinan halaqah.
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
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
                <>
                  <p className="text-xs leading-relaxed text-[#6B7280]">
                    Pastikan Anda berada dalam radius maksimal{' '}
                    <strong className="text-[#1F2937]">{meeting.radiusMeters} meter</strong> dari titik
                    lokasi yang ditentukan oleh PJ/Admin.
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
              ) : (
                <div className="rounded-xl border border-[#FBCFE8] bg-white p-4 text-xs leading-relaxed text-[#4B5563]">
                  <p className="font-semibold text-[#BE185D]">
                    Status: Hadir (Hadir Online · GMeet / Pertemuan di Luar)
                  </p>
                  <p className="mt-1">
                    Mode Online bebas dari batasan radius 100 meter GPS. Peserta tetap wajib
                    mengambil selfie kamera live dan tetap tercatat berstatus Hadir (Hadir Online).
                  </p>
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
                  <div className="overflow-hidden rounded-2xl border border-[#FBCFE8] bg-black">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="h-56 w-full scale-x-[-1] object-cover"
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
                  <div className="overflow-hidden rounded-2xl border border-[#FBCFE8] bg-white">
                    <img
                      src={capturedPhoto}
                      alt="Hasil selfie live presensi"
                      className="h-56 w-full object-cover"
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

        {meeting.mode !== 'holiday' && !alreadyCheckedInToday && (
          <div className="mt-6 flex justify-end">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmitAttendance()}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#DB2777] px-7 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#BE185D] disabled:opacity-60 cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              {submitting ? 'Mengirim Presensi...' : 'Kirim Presensi Sekarang'}
            </button>
          </div>
        )}
      </div>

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
                        className="h-14 w-14 shrink-0 rounded-xl border border-[#FBCFE8] object-cover"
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
                        <strong className="text-[#BE185D]">
                          {rec.status === 'hadir'
                            ? 'Hadir di Tempat'
                            : rec.status === 'online'
                              ? 'Hadir (Hadir Online · GMeet)'
                              : rec.status.toUpperCase()}
                        </strong>{' '}
                        {rec.status === 'online' || rec.mode === 'online' ? (
                          <span>· Tanpa batas radius GPS</span>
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
