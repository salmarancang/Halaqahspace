import React, { useEffect, useMemo, useRef, useState } from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  BarChart3,
  Calendar,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  Gamepad2,
  LocateFixed,
  Mail,
  MapPin,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import {
  auth,
  createParticipantAuthAccount,
  db,
  FIREBASE_PROJECT_ID,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  ActivityLog,
  ATTENDANCE_CLAIM_WINDOW_MS,
  ATTENDANCE_PRESENT_WINDOW_MS,
  AttendanceRecord,
  AttendanceSession,
  formatWibTime,
  GameScore,
  getTodayDateString,
  isSafeExternalUrl,
  MeetingMode,
  MeetingSettings,
  MutabaahEntry,
  SubmissionStatus,
  TaskSubmission,
  usernameToAuthEmail,
  UserProfile,
} from '../types';
import { downloadTaskAttachment, formatBytesLabel } from '../utils/submissionFile';

export const AdminDashboardView: React.FC<{
  adminProfile: UserProfile;
  meeting: MeetingSettings;
  attendanceSessions: AttendanceSession[];
}> = ({ adminProfile, meeting, attendanceSessions }) => {
  const [adminTab, setAdminTab] = useState<'monitoring' | 'meeting' | 'accounts' | 'studio'>(
    'monitoring'
  );
  const syncedAlphaKeysRef = useRef<Set<string>>(new Set());

  // Admin full datasets (strictly protected by Firestore Rules)
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [allAttendance, setAllAttendance] = useState<AttendanceRecord[]>([]);
  const [allMutabaah, setAllMutabaah] = useState<MutabaahEntry[]>([]);
  const [allSubmissions, setAllSubmissions] = useState<TaskSubmission[]>([]);
  const [allScores, setAllScores] = useState<GameScore[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);

  // Meeting controls state
  const [meetingTitle, setMeetingTitle] = useState(meeting.title);
  const [meetingMode, setMeetingMode] = useState<MeetingMode>(meeting.mode);
  const [targetLat, setTargetLat] = useState(meeting.targetLat);
  const [targetLng, setTargetLng] = useState(meeting.targetLng);
  const [radiusMeters, setRadiusMeters] = useState(meeting.radiusMeters);
  const [minAttPct, setMinAttPct] = useState(meeting.minAttendancePct);
  const [totalSessions, setTotalSessions] = useState(meeting.totalScheduledSessions);
  const [savingMeeting, setSavingMeeting] = useState(false);
  const [meetingMsg, setMeetingMsg] = useState<string | null>(null);

  // Account creation state
  const [newFullName, setNewFullName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRecoveryEmail, setNewRecoveryEmail] = useState('');
  const [creatingAcc, setCreatingAcc] = useState(false);
  const [accMsg, setAccMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Task grading & grouped list state
  const [gradingTask, setGradingTask] = useState<TaskSubmission | null>(null);
  const [gradeScore, setGradeScore] = useState(90);
  const [gradeStatus, setGradeStatus] = useState<SubmissionStatus>('reviewed');
  const [gradeFeedback, setGradeFeedback] = useState('');
  const [taskSearch, setTaskSearch] = useState('');
  const [taskStatusFilter, setTaskStatusFilter] = useState<'all' | SubmissionStatus>('all');
  const [downloadingTaskId, setDownloadingTaskId] = useState<string | null>(null);
  const [taskDownloadErr, setTaskDownloadErr] = useState<string | null>(null);

  // Studio Tambah Game (Prompt Generator + JSON Publisher)
  const [topicInput, setTopicInput] = useState('Kuis Tajwid Hukum Nun Sukun');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [rawJsonInput, setRawJsonInput] = useState('');
  const [publishingGame, setPublishingGame] = useState(false);
  const [studioMsg, setStudioMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setMeetingTitle(meeting.title);
    setMeetingMode(meeting.mode);
    setTargetLat(meeting.targetLat);
    setTargetLng(meeting.targetLng);
    setRadiusMeters(meeting.radiusMeters);
    setMinAttPct(meeting.minAttendancePct);
    setTotalSessions(meeting.totalScheduledSessions);
  }, [meeting]);

  useEffect(() => {
    const unsubs = [
      onSnapshot(
        collection(db, 'users'),
        (snap) => setUsers(snap.docs.map((d) => d.data() as UserProfile)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'users')
      ),
      onSnapshot(
        query(collection(db, 'attendance'), orderBy('createdAt', 'desc')),
        (snap) => setAllAttendance(snap.docs.map((d) => ({ ...d.data(), id: d.id } as AttendanceRecord))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'attendance')
      ),
      onSnapshot(
        query(collection(db, 'mutabaah'), orderBy('updatedAt', 'desc')),
        (snap) => setAllMutabaah(snap.docs.map((d) => d.data() as MutabaahEntry)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'mutabaah')
      ),
      onSnapshot(
        query(collection(db, 'submissions'), orderBy('createdAt', 'desc')),
        (snap) => setAllSubmissions(snap.docs.map((d) => ({ ...d.data(), id: d.id } as TaskSubmission))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'submissions')
      ),
      onSnapshot(
        query(collection(db, 'gameScores'), orderBy('createdAt', 'desc')),
        (snap) => setAllScores(snap.docs.map((d) => d.data() as GameScore)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'gameScores')
      ),
      onSnapshot(
        query(collection(db, 'activityLogs'), orderBy('createdAt', 'desc')),
        (snap) => setActivityLogs(snap.docs.map((d) => d.data() as ActivityLog)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'activityLogs')
      ),
    ];
    return () => unsubs.forEach((u) => u());
  }, []);

  const mentees = useMemo(() => users.filter((u) => u.role === 'mentee'), [users]);
  const todayStr = getTodayDateString();
  const todaySession = attendanceSessions.find((s) => s.sessionDate === todayStr) || null;
  const claimRequests = useMemo(
    () =>
      allAttendance
        .filter((a) => a.status === 'izin' || a.status === 'sakit')
        .sort((a, b) => {
          const score = (x: AttendanceRecord) =>
            !x.approvalStatus || x.approvalStatus === 'pending' ? 0 : 1;
          return score(a) - score(b);
        }),
    [allAttendance]
  );

  // Ensure mentees who missed >24h without attendance or approved claim are recorded as Alpha
  useEffect(() => {
    if (mentees.length === 0 || attendanceSessions.length === 0) return;
    const nowMs = Date.now();

    attendanceSessions.forEach((sess) => {
      if (sess.mode === 'holiday' || !sess.waktuMulaiPresensi) return;
      const startMs =
        typeof sess.waktuMulaiPresensi.toMillis === 'function'
          ? sess.waktuMulaiPresensi.toMillis()
          : 0;
      if (!startMs) return;
      const deadline24hMs = startMs + ATTENDANCE_CLAIM_WINDOW_MS;
      if (nowMs <= deadline24hMs) return;

      mentees.forEach((m) => {
        if (!m.isActive) return;
        const mCreatedMs =
          m.createdAt && typeof m.createdAt.toMillis === 'function' ? m.createdAt.toMillis() : 0;
        if (mCreatedMs > deadline24hMs) return;

        const key = `${m.uid}_${sess.sessionDate}`;
        const existing = allAttendance.find(
          (a) => a.uid === m.uid && a.sessionDate === sess.sessionDate
        );

        if (!existing && !syncedAlphaKeysRef.current.has(key)) {
          syncedAlphaKeysRef.current.add(key);
          const alphaId = `att_alpha_${m.uid}_${sess.sessionDate}`
            .replace(/[^a-zA-Z0-9_-]/g, '_')
            .slice(0, 128);
          void setDoc(doc(db, 'attendance', alphaId), {
            id: alphaId,
            uid: m.uid,
            userName: m.fullName,
            sessionDate: sess.sessionDate,
            mode: sess.mode === 'online' ? 'online' : 'offline',
            status: 'alpha',
            distanceMeters: 0,
            latitude: 0,
            longitude: 0,
            photoDataUrl: '',
            notes:
              'Otomatis tercatat Alpha (melewati batas 24 jam tanpa kehadiran atau klaim yang disetujui).',
            createdAt: serverTimestamp(),
          }).catch(() => {
            syncedAlphaKeysRef.current.delete(key);
          });
        } else if (
          existing &&
          (existing.status === 'izin' || existing.status === 'sakit') &&
          existing.approvalStatus === 'rejected' &&
          !syncedAlphaKeysRef.current.has(`rej_${key}`)
        ) {
          syncedAlphaKeysRef.current.add(`rej_${key}`);
          void updateDoc(doc(db, 'attendance', existing.id), {
            status: 'alpha',
            notes: `${existing.notes ? `${existing.notes} · ` : ''}Otomatis Alpha (klaim ditolak & lewat 24 jam)`,
          }).catch(() => {
            syncedAlphaKeysRef.current.delete(`rej_${key}`);
          });
        }
      });
    });
  }, [mentees, attendanceSessions, allAttendance]);

  const handleReviewClaim = async (rec: AttendanceRecord, decision: 'approved' | 'rejected') => {
    try {
      const sess = attendanceSessions.find((s) => s.sessionDate === rec.sessionDate);
      const sessStart =
        sess?.waktuMulaiPresensi && typeof sess.waktuMulaiPresensi.toMillis === 'function'
          ? sess.waktuMulaiPresensi.toMillis()
          : 0;
      const past24h = sessStart > 0 && Date.now() > sessStart + ATTENDANCE_CLAIM_WINDOW_MS;

      if (decision === 'rejected' && past24h) {
        await updateDoc(doc(db, 'attendance', rec.id), {
          approvalStatus: 'rejected',
          status: 'alpha',
          notes: `${rec.notes ? `${rec.notes} · ` : ''}Klaim ditolak Admin & >24 jam (Alpha)`,
        });
      } else {
        await updateDoc(doc(db, 'attendance', rec.id), {
          approvalStatus: decision,
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `attendance/${rec.id}`);
    }
  };

  const captureAdminGPS = () => {
    setMeetingMsg(null);
    if (!navigator.geolocation) {
      setMeetingMsg('Browser tidak mendukung GPS.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setTargetLat(Number(pos.coords.latitude.toFixed(6)));
        setTargetLng(Number(pos.coords.longitude.toFixed(6)));
        setMeetingMsg('Koordinat GPS lokasi Anda berhasil diambil. Klik Simpan Pengaturan.');
      },
      () => {
        setMeetingMsg('Gagal mengambil koordinat GPS. Pastikan izin lokasi browser aktif.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSaveMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMeeting(true);
    setMeetingMsg(null);
    try {
      await setDoc(doc(db, 'settings', 'meeting'), {
        mode: meetingMode,
        title: meetingTitle.trim() || 'Pertemuan Halaqah Pekanan',
        targetLat: Number(targetLat),
        targetLng: Number(targetLng),
        radiusMeters: Math.max(10, Math.min(5000, Number(radiusMeters))),
        minAttendancePct: Math.max(0, Math.min(100, Number(minAttPct))),
        totalScheduledSessions: Math.max(1, Math.min(500, Number(totalSessions))),
        updatedBy: adminProfile.uid,
        updatedAt: serverTimestamp(),
      });
      setMeetingMsg('Pengaturan pertemuan berhasil diperbarui secara real-time.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/meeting');
    } finally {
      setSavingMeeting(false);
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccMsg(null);
    const cleanUsername = newUsername.trim().toLowerCase();
    if (!newFullName.trim() || !/^[a-z0-9_.-]{3,30}$/.test(cleanUsername)) {
      setAccMsg({
        type: 'err',
        text: 'Nama lengkap wajib diisi dan username harus 3–30 karakter (huruf kecil, angka, titik, atau garis bawah).',
      });
      return;
    }
    if (newPassword.length < 6) {
      setAccMsg({ type: 'err', text: 'Password awal minimal 6 karakter.' });
      return;
    }

    setCreatingAcc(true);
    try {
      const authEmail = usernameToAuthEmail(cleanUsername);
      const newUid = await createParticipantAuthAccount(authEmail, newPassword);

      await setDoc(doc(db, 'users', newUid), {
        uid: newUid,
        username: cleanUsername,
        fullName: newFullName.trim(),
        role: 'mentee',
        isActive: true,
        recoveryEmail: newRecoveryEmail.trim(),
        xp: 0,
        level: 1,
        currentStreak: 0,
        bestStreak: 0,
        lastMutabaahDate: '',
        badges: ['Anggota Halaqah'],
        avatar: {
          gender: 'akhwat',
          headColor: '#BE185D',
          outfitColor: '#9D174D',
          glasses: false,
          frameId: 'classic_rose',
        },
        unlockedFrames: ['classic_rose'],
        lastActiveAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setNewFullName('');
      setNewUsername('');
      setNewPassword('');
      setNewRecoveryEmail('');
      setAccMsg({
        type: 'ok',
        text: `Akun peserta @${cleanUsername} berhasil diterbitkan dan siap digunakan login.`,
      });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
        setAccMsg({
          type: 'err',
          text: `Aktifkan penyedia Email/Password terlebih dahulu di Firebase Console (project: ${FIREBASE_PROJECT_ID}) pada menu Authentication -> Sign-in method.`,
        });
      } else if (code === 'auth/email-already-in-use') {
        setAccMsg({ type: 'err', text: 'Username tersebut sudah terdaftar di sistem.' });
      } else {
        setAccMsg({
          type: 'err',
          text: err instanceof Error ? err.message : 'Gagal membuat akun peserta.',
        });
      }
    } finally {
      setCreatingAcc(false);
    }
  };

  const handleToggleUserActive = async (u: UserProfile) => {
    try {
      await updateDoc(doc(db, 'users', u.uid), {
        isActive: !u.isActive,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${u.uid}`);
    }
  };

  const handleResetPassword = async (u: UserProfile) => {
    setAccMsg(null);
    if (!u.recoveryEmail) {
      setAccMsg({
        type: 'err',
        text: `Peserta @${u.username} belum memiliki Email Pemulihan. Sarankan peserta mengganti kata sandi dari menu Profil, atau tambahkan email pemulihan terlebih dahulu.`,
      });
      return;
    }
    try {
      await sendPasswordResetEmail(auth, u.recoveryEmail);
      setAccMsg({
        type: 'ok',
        text: `Email reset password telah dikirim ke ${u.recoveryEmail}.`,
      });
    } catch (err) {
      setAccMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengirim email reset password.',
      });
    }
  };

  const formatTaskTimestamp = (ts: TaskSubmission['createdAt']): string => {
    if (!ts || typeof ts.toDate !== 'function') return 'Baru saja';
    return ts.toDate().toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const handleAdminDownloadTask = async (sub: TaskSubmission) => {
    setDownloadingTaskId(sub.id);
    setTaskDownloadErr(null);
    try {
      await downloadTaskAttachment(sub);
    } catch (err) {
      setTaskDownloadErr(
        err instanceof Error ? err.message : `Gagal mengunduh file "${sub.fileName || sub.title}".`
      );
    } finally {
      setDownloadingTaskId(null);
    }
  };

  const groupedParticipantTasks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    const filtered = allSubmissions.filter((sub) => {
      if (taskStatusFilter !== 'all' && sub.status !== taskStatusFilter) return false;
      if (!q) return true;
      return (
        sub.userName.toLowerCase().includes(q) ||
        sub.title.toLowerCase().includes(q) ||
        (sub.description || '').toLowerCase().includes(q)
      );
    });

    const userMap = new Map<string, UserProfile>();
    for (const u of users) userMap.set(u.uid, u);

    const groupsMap = new Map<
      string,
      {
        uid: string;
        fullName: string;
        username: string;
        tasks: TaskSubmission[];
        pendingCount: number;
      }
    >();

    for (const sub of filtered) {
      const u = userMap.get(sub.uid);
      const existingGroup = groupsMap.get(sub.uid);
      if (existingGroup) {
        existingGroup.tasks.push(sub);
        if (sub.status === 'submitted') existingGroup.pendingCount += 1;
      } else {
        groupsMap.set(sub.uid, {
          uid: sub.uid,
          fullName: u?.fullName || sub.userName,
          username: u?.username || '',
          tasks: [sub],
          pendingCount: sub.status === 'submitted' ? 1 : 0,
        });
      }
    }

    return Array.from(groupsMap.values());
  }, [allSubmissions, users, taskSearch, taskStatusFilter]);

  const handleSaveTaskGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradingTask) return;
    try {
      await updateDoc(doc(db, 'submissions', gradingTask.id), {
        status: gradeStatus,
        score: Math.max(0, Math.min(100, Number(gradeScore))),
        adminFeedback: gradeFeedback.trim(),
        updatedAt: serverTimestamp(),
      });
      setGradingTask(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `submissions/${gradingTask.id}`);
    }
  };

  const generatedPrompt = `Buatkan 1 objek JSON valid (tanpa teks pembuka/penutup) untuk game edukasi Islami di HalaqahSpace dengan topik "${topicInput}".
Gunakan struktur PERSIS seperti berikut:
{
  "title": "Judul Game Menarik",
  "topic": "${topicInput}",
  "description": "Ringkasan singkat game (maks 2 kalimat)",
  "xpReward": 100,
  "stages": [
    {
      "posTitle": "Pos 1 · Pemahaman Dasar",
      "type": "case_study",
      "prompt": "Pertanyaan studi kasus atau fiqh yang jelas...",
      "options": ["Pilihan A (benar)", "Pilihan B", "Pilihan C", "Pilihan D"],
      "correctAnswer": 0,
      "explanation": "Penjelasan dalil/ilmu singkat."
    },
    {
      "posTitle": "Pos 2 · Urutan Langkah",
      "type": "sequence",
      "prompt": "Urutkan langkah berikut dari 1 ke 4:",
      "options": ["Langkah kedua", "Langkah pertama", "Langkah keempat", "Langkah ketiga"],
      "correctAnswer": [1, 0, 3, 2],
      "explanation": "Penjelasan urutan yang benar."
    }
  ]
}
Buat minimal 5 stages (campuran case_study dan sequence).`;

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(generatedPrompt);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2500);
    } catch {
      // ignore
    }
  };

  const handlePublishJsonGame = async (e: React.FormEvent) => {
    e.preventDefault();
    setStudioMsg(null);
    if (!rawJsonInput.trim()) {
      setStudioMsg({ type: 'err', text: 'Tempelkan kode JSON game terlebih dahulu.' });
      return;
    }

    setPublishingGame(true);
    try {
      const cleaned = rawJsonInput
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```$/i, '');
      const parsed = JSON.parse(cleaned) as {
        title?: string;
        topic?: string;
        description?: string;
        xpReward?: number;
        stages?: unknown[];
      };

      if (!parsed.title || !Array.isArray(parsed.stages) || parsed.stages.length === 0) {
        setStudioMsg({
          type: 'err',
          text: 'Format JSON tidak valid. Pastikan terdapat field "title" dan array "stages".',
        });
        setPublishingGame(false);
        return;
      }

      const gameId = `game_${Date.now()}`;
      await setDoc(doc(db, 'games', gameId), {
        id: gameId,
        title: String(parsed.title).slice(0, 115),
        topic: String(parsed.topic || topicInput).slice(0, 115),
        description: String(parsed.description || 'Game kuis kajian Islami').slice(0, 580),
        xpReward: Math.max(10, Math.min(500, Number(parsed.xpReward) || 100)),
        isPublished: true,
        stages: parsed.stages.slice(0, 25),
        createdBy: adminProfile.uid,
        createdAt: serverTimestamp(),
      });

      setRawJsonInput('');
      setStudioMsg({
        type: 'ok',
        text: `Game "${parsed.title}" berhasil dipublikasikan ke Arena Game seluruh peserta!`,
      });
    } catch (err) {
      setStudioMsg({
        type: 'err',
        text: err instanceof Error ? `JSON error: ${err.message}` : 'Gagal mempublikasikan game.',
      });
    } finally {
      setPublishingGame(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Admin Header */}
      <div className="rounded-3xl border border-[#FBCFE8] bg-white p-6 sm:p-7">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#DB2777]">
              <ShieldCheck className="h-4 w-4" />
              Panel Kontrol Super Admin / PJ
            </p>
            <h1 className="mt-1 text-2xl font-bold text-[#1F2937]">
              Pusat Manajemen HalaqahSpace
            </h1>
          </div>
          <div className="flex flex-wrap gap-1.5 rounded-xl bg-[#FDF2F5] p-1">
            {[
              { id: 'monitoring', label: 'Monitoring Peserta' },
              { id: 'meeting', label: 'Kontrol Pertemuan' },
              { id: 'accounts', label: 'Manajemen Akun' },
              { id: 'studio', label: 'Studio Tambah Game' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setAdminTab(t.id as typeof adminTab)}
                className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  adminTab === t.id
                    ? 'bg-[#DB2777] text-white'
                    : 'text-[#6B7280] hover:text-[#1F2937]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* TAB 1: MONITORING REAL-TIME */}
      {adminTab === 'monitoring' && (
        <div className="space-y-6">
          {/* Status Sesi Presensi Hari Ini (3 Jam / 24 Jam) */}
          <div className="rounded-2xl border border-[#FBCFE8] bg-[#FDF2F5]/80 p-4 text-xs">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#DB2777]" />
                {todaySession?.waktuMulaiPresensi ? (
                  <div>
                    <p className="font-bold text-[#1F2937]">
                      Sesi Presensi Hari Ini ({todayStr}) Aktif
                    </p>
                    <p className="mt-0.5 text-[#6B7280]">
                      Mulai ({todaySession.startedByName}):{' '}
                      <strong className="text-[#BE185D]">
                        {formatWibTime(todaySession.waktuMulaiPresensi.toMillis())}
                      </strong>{' '}
                      · Tutup Hadir 3 Jam:{' '}
                      <strong>
                        {formatWibTime(
                          todaySession.waktuMulaiPresensi.toMillis() + ATTENDANCE_PRESENT_WINDOW_MS
                        )}
                      </strong>{' '}
                      · Batas Izin/Sakit 24 Jam:{' '}
                      <strong>
                        {formatWibTime(
                          todaySession.waktuMulaiPresensi.toMillis() + ATTENDANCE_CLAIM_WINDOW_MS
                        )}
                      </strong>
                    </p>
                  </div>
                ) : (
                  <div>
                    <p className="font-bold text-[#1F2937]">
                      Sesi Presensi Hari Ini Belum Dibuka
                    </p>
                    <p className="mt-0.5 text-[#6B7280]">
                      Buka menu <strong>Presensi</strong> lalu kirim presensi hadir Admin untuk
                      memulai hitung mundur 3 jam bagi seluruh peserta.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Summary KPI Strip */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#FBCFE8] bg-white p-5">
              <p className="text-xs font-semibold text-[#6B7280]">Total Peserta</p>
              <p className="mt-1.5 text-3xl font-bold text-[#1F2937] tabular-nums">
                {mentees.length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#FBCFE8] bg-white p-5">
              <p className="text-xs font-semibold text-[#6B7280]">Presensi Hari Ini</p>
              <p className="mt-1.5 text-3xl font-bold text-[#BE185D] tabular-nums">
                {allAttendance.filter((a) => a.sessionDate === todayStr).length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#FBCFE8] bg-white p-5">
              <p className="text-xs font-semibold text-[#6B7280]">Mutabaah Hari Ini</p>
              <p className="mt-1.5 text-3xl font-bold text-emerald-700 tabular-nums">
                {allMutabaah.filter((m) => m.date === todayStr).length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#FBCFE8] bg-white p-5">
              <p className="text-xs font-semibold text-[#6B7280]">Tugas Masuk</p>
              <p className="mt-1.5 text-3xl font-bold text-[#1F2937] tabular-nums">
                {allSubmissions.length}
              </p>
            </div>
          </div>

          {/* Persetujuan Klaim Izin / Sakit */}
          {claimRequests.length > 0 && (
            <div className="rounded-3xl border border-[#FBCFE8] bg-white p-6">
              <div className="flex items-center gap-2">
                <FileCheck2 className="h-5 w-5 text-[#DB2777]" />
                <h2 className="text-base font-bold text-[#1F2937]">
                  Persetujuan Pengajuan Izin &amp; Sakit (Maks. 24 Jam)
                </h2>
              </div>
              <div className="mt-4 divide-y divide-[#FCE7F3]">
                {claimRequests.slice(0, 15).map((claim) => {
                  const statusLabel =
                    claim.approvalStatus === 'approved'
                      ? 'Disetujui'
                      : claim.approvalStatus === 'rejected'
                        ? 'Ditolak'
                        : 'Menunggu';
                  return (
                    <div
                      key={claim.id}
                      className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-0.5 text-xs">
                        <p className="text-sm font-bold text-[#1F2937]">
                          {claim.userName} ·{' '}
                          <span className="text-[#DB2777] uppercase">{claim.status}</span>{' '}
                          <span className="font-mono-tabular text-[#6B7280]">
                            ({claim.sessionDate})
                          </span>
                        </p>
                        <p className="text-[#4B5563]">{claim.notes}</p>
                        <p className="font-semibold text-[#BE185D]">Status Klaim: {statusLabel}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleReviewClaim(claim, 'approved')}
                          disabled={claim.approvalStatus === 'approved'}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Setujui
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReviewClaim(claim, 'rejected')}
                          disabled={claim.approvalStatus === 'rejected'}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                          Tolak
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Attendance Percentage Chart per Participant */}
          <div className="rounded-3xl border border-[#FBCFE8] bg-white p-6">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-[#DB2777]" />
              <h2 className="text-base font-bold text-[#1F2937]">
                Grafik Persentase Kehadiran &amp; Streak Peserta
              </h2>
            </div>
            {mentees.length === 0 ? (
              <p className="mt-4 text-sm text-[#6B7280]">
                Belum ada akun peserta. Buat akun peserta melalui tab Manajemen Akun.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {mentees.map((m) => {
                  const mAtt = allAttendance.filter((a) => a.uid === m.uid);
                  const present = mAtt.filter(
                    (a) => a.status === 'hadir' || a.status === 'online'
                  ).length;
                  const pct = Math.min(
                    100,
                    Math.round(
                      (present / Math.max(meeting.totalScheduledSessions, mAtt.length, 1)) * 100
                    )
                  );
                  return (
                    <div key={m.uid} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#1F2937]">
                          {m.fullName} (@{m.username})
                        </span>
                        <span className="font-mono-tabular text-[#BE185D]">
                          {pct}% · Streak {m.currentStreak}h · {m.xp} XP
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#FDF2F5]">
                        <div
                          className="h-full rounded-full bg-[#DB2777]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Galeri Selfie Presensi & Jarak GPS */}
          <div className="rounded-3xl border border-[#FBCFE8] bg-white p-6">
            <h2 className="text-base font-bold text-[#1F2937]">
              Galeri Selfie Check-In &amp; Verifikasi Lokasi Semua Peserta
            </h2>
            {allAttendance.length === 0 ? (
              <p className="mt-4 text-sm text-[#6B7280]">Belum ada presensi yang masuk.</p>
            ) : (
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {allAttendance.slice(0, 12).map((att) => (
                  <div
                    key={att.id}
                    className="overflow-hidden rounded-2xl border border-[#FBCFE8] bg-[#FDF2F5]/40"
                  >
                    {att.photoDataUrl && (
                      <img
                        src={att.photoDataUrl}
                        alt={`Selfie ${att.userName}`}
                        className="aspect-[4/3] w-full object-cover object-center"
                      />
                    )}
                    <div className="p-4 text-xs space-y-1">
                      <p className="text-sm font-bold text-[#1F2937]">{att.userName}</p>
                      <p className="font-mono-tabular text-[#6B7280]">
                        {att.sessionDate} ·{' '}
                        {att.createdAt?.toDate
                          ? att.createdAt.toDate().toLocaleTimeString('id-ID', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '--:--'}
                      </p>
                      <p
                        className={`font-semibold ${
                          att.status === 'alpha' || att.approvalStatus === 'rejected'
                            ? 'text-rose-700'
                            : att.status === 'izin' || att.status === 'sakit'
                              ? 'text-amber-700'
                              : 'text-[#BE185D]'
                        }`}
                      >
                        {att.status === 'online'
                          ? 'Hadir Online (GMeet)'
                          : att.status === 'hadir'
                            ? `Hadir (${att.distanceMeters} m)`
                            : att.status === 'izin' || att.status === 'sakit'
                              ? `${att.status.toUpperCase()} (${
                                  att.approvalStatus === 'approved'
                                    ? 'Disetujui'
                                    : att.approvalStatus === 'rejected'
                                      ? 'Ditolak'
                                      : 'Menunggu'
                                })`
                              : 'ALPHA'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Tugas Masuk & Penilaian (Dikelompokkan per Peserta) */}
          <div className="rounded-3xl border border-[#FBCFE8] bg-white p-6 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-bold text-[#1F2937]">
                  Daftar Tugas Peserta (Dikelompokkan per Peserta)
                </h2>
                <p className="text-xs text-[#6B7280]">
                  {allSubmissions.length} total tugas dari{' '}
                  {new Set(allSubmissions.map((s) => s.uid)).size} peserta · unduh atau buka tautan
                  masing-masing tugas secara terpisah.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]" />
                  <input
                    type="text"
                    value={taskSearch}
                    onChange={(e) => setTaskSearch(e.target.value)}
                    placeholder="Cari nama atau judul tugas..."
                    className="h-9 w-52 rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 pl-8 pr-3 text-xs outline-none focus:border-[#DB2777]"
                  />
                </div>
                <select
                  value={taskStatusFilter}
                  onChange={(e) => setTaskStatusFilter(e.target.value as 'all' | SubmissionStatus)}
                  className="h-9 rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 px-3 text-xs font-semibold text-[#1F2937] outline-none focus:border-[#DB2777]"
                >
                  <option value="all">Semua Status ({allSubmissions.length})</option>
                  <option value="submitted">
                    Menunggu Review ({allSubmissions.filter((s) => s.status === 'submitted').length})
                  </option>
                  <option value="reviewed">
                    Sudah Dinilai ({allSubmissions.filter((s) => s.status === 'reviewed').length})
                  </option>
                  <option value="revision">
                    Perlu Revisi ({allSubmissions.filter((s) => s.status === 'revision').length})
                  </option>
                </select>
              </div>
            </div>

            {taskDownloadErr && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
                {taskDownloadErr}
              </p>
            )}

            {groupedParticipantTasks.length === 0 ? (
              <p className="rounded-2xl bg-[#FDF2F5] p-6 text-center text-sm text-[#6B7280]">
                {allSubmissions.length === 0
                  ? 'Belum ada file atau link tugas terkumpul.'
                  : 'Tidak ada tugas yang cocok dengan filter pencarian.'}
              </p>
            ) : (
              <div className="space-y-4">
                {groupedParticipantTasks.map((group) => (
                  <div
                    key={group.uid}
                    className="rounded-2xl border border-[#FBCFE8] bg-[#FDF2F5]/45 p-4 sm:p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#FCE7F3] pb-3">
                      <div>
                        <p className="text-sm font-bold text-[#1F2937]">
                          {group.fullName}{' '}
                          {group.username && (
                            <span className="font-mono-tabular text-xs font-normal text-[#6B7280]">
                              (@{group.username})
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-[#6B7280]">
                          Terakhir kirim: {formatTaskTimestamp(group.tasks[0]?.createdAt)} WIB
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-lg border border-[#FBCFE8] bg-white px-2.5 py-1 font-semibold text-[#BE185D] tabular-nums">
                          {group.tasks.length} Tugas
                        </span>
                        {group.pendingCount > 0 && (
                          <span className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 font-semibold text-amber-800 tabular-nums">
                            {group.pendingCount} Menunggu Nilai
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      {group.tasks.map((sub, idx) => (
                        <div
                          key={sub.id}
                          className="flex flex-col gap-3 rounded-xl border border-[#FCE7F3] bg-white p-3.5 sm:flex-row sm:items-start sm:justify-between"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-md bg-[#FCE7F3] px-2 py-0.5 font-mono-tabular text-[10px] font-bold text-[#BE185D]">
                                #{group.tasks.length - idx}
                              </span>
                              <p className="text-sm font-bold text-[#1F2937]">{sub.title}</p>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#6B7280]">
                              <span className="inline-flex items-center gap-1 font-mono-tabular">
                                <Calendar className="h-3.5 w-3.5 text-[#DB2777]" />
                                {formatTaskTimestamp(sub.createdAt)} WIB
                              </span>
                              <span>·</span>
                              <span>
                                {sub.fileName
                                  ? `File: ${sub.fileName} (${formatBytesLabel(sub.fileSize)})`
                                  : 'Link Eksternal'}
                              </span>
                              <span>·</span>
                              <span
                                className={`font-semibold ${
                                  sub.status === 'reviewed'
                                    ? 'text-emerald-700'
                                    : sub.status === 'revision'
                                      ? 'text-amber-700'
                                      : 'text-[#BE185D]'
                                }`}
                              >
                                {sub.status === 'reviewed'
                                  ? `Dinilai (${sub.score}/100)`
                                  : sub.status === 'revision'
                                    ? 'Perlu Revisi'
                                    : 'Menunggu Review'}
                              </span>
                            </div>

                            {sub.description && (
                              <p className="text-xs leading-relaxed text-[#4B5563]">
                                {sub.description}
                              </p>
                            )}
                            {sub.adminFeedback && (
                              <p className="text-[11px] text-[#BE185D]">
                                Catatan Admin: {sub.adminFeedback}
                              </p>
                            )}
                          </div>

                          <div className="flex shrink-0 flex-wrap gap-2">
                            {sub.taskLink && isSafeExternalUrl(sub.taskLink) && (
                              <a
                                href={sub.taskLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#FBCFE8] bg-white px-3 text-xs font-semibold text-[#DB2777] hover:bg-[#FDF2F5]"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                Buka Link
                              </a>
                            )}
                            {sub.fileName && (
                              <button
                                type="button"
                                disabled={downloadingTaskId === sub.id}
                                onClick={() => void handleAdminDownloadTask(sub)}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#FBCFE8] bg-[#FDF2F5] px-3 text-xs font-semibold text-[#BE185D] hover:bg-[#FCE7F3] disabled:opacity-50 cursor-pointer"
                              >
                                <Download className="h-3.5 w-3.5" />
                                {downloadingTaskId === sub.id ? 'Menyiapkan...' : 'Unduh'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setGradingTask(sub);
                                setGradeScore(sub.score || 90);
                                setGradeStatus(sub.status);
                                setGradeFeedback(sub.adminFeedback || '');
                              }}
                              className="min-h-[36px] rounded-xl bg-[#DB2777] px-3.5 text-xs font-semibold text-white hover:bg-[#BE185D] cursor-pointer"
                            >
                              Nilai Tugas
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Log Aktivitas Login & Skor Game */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-3xl border border-[#FBCFE8] bg-white p-6">
              <h2 className="text-base font-bold text-[#1F2937]">
                Log Aktivitas &amp; Login Terbaru
              </h2>
              <div className="mt-4 max-h-72 space-y-2.5 overflow-y-auto pr-1">
                {activityLogs.slice(0, 20).map((log) => (
                  <div
                    key={log.id}
                    className="flex items-start justify-between gap-2 border-b border-[#FDF2F5] pb-2 text-xs"
                  >
                    <div>
                      <span className="font-bold text-[#1F2937]">{log.userName}</span>
                      <p className="text-[#6B7280]">{log.detail}</p>
                    </div>
                    <span className="shrink-0 font-mono-tabular text-[#6B7280]">
                      {log.createdAt?.toDate
                        ? log.createdAt.toDate().toLocaleString('id-ID', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-3xl border border-[#FBCFE8] bg-white p-6">
              <h2 className="text-base font-bold text-[#1F2937]">Skor Arena Game Peserta</h2>
              <div className="mt-4 max-h-72 space-y-2.5 overflow-y-auto pr-1">
                {allScores.slice(0, 20).map((sc) => (
                  <div
                    key={sc.id}
                    className="flex items-center justify-between border-b border-[#FDF2F5] pb-2 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#1F2937]">{sc.userName}</p>
                      <p className="text-[#6B7280]">{sc.gameTitle}</p>
                    </div>
                    <span className="font-mono-tabular font-bold text-[#BE185D]">
                      {sc.score}/100 (+{sc.xpEarned} XP)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: KONTROL PERTEMUAN */}
      {adminTab === 'meeting' && (
        <form
          onSubmit={(e) => void handleSaveMeeting(e)}
          className="rounded-3xl border border-[#FBCFE8] bg-white p-6 sm:p-8 space-y-5"
        >
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-[#DB2777]" />
            <h2 className="text-lg font-bold text-[#1F2937]">
              Kontrol Mode Pertemuan &amp; Titik Koordinat GPS
            </h2>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[#1F2937]">
                Judul / Agenda Pertemuan
              </label>
              <input
                type="text"
                value={meetingTitle}
                onChange={(e) => setMeetingTitle(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 px-3.5 text-sm outline-none focus:border-[#DB2777]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1F2937]">Mode Pertemuan</label>
              <select
                value={meetingMode}
                onChange={(e) => setMeetingMode(e.target.value as MeetingMode)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 px-3 text-sm outline-none focus:border-[#DB2777]"
              >
                <option value="offline">Offline (Di Tempat · Cek GPS Radius)</option>
                <option value="online">Online (GMeet / Pertemuan di Luar)</option>
                <option value="holiday">Mode Libur (UTS / UAS / Tanggal Merah)</option>
              </select>
            </div>
          </div>

          <div className="rounded-2xl border border-[#FBCFE8] bg-[#FDF2F5]/60 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-[#1F2937]">Titik Lokasi GPS PJ / Masjid</p>
                <p className="text-xs text-[#6B7280]">
                  Peserta harus berada di dalam radius yang ditentukan saat mode Offline aktif.
                </p>
              </div>
              <button
                type="button"
                onClick={captureAdminGPS}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#DB2777] px-4 text-xs font-semibold text-white hover:bg-[#BE185D] cursor-pointer"
              >
                <LocateFixed className="h-4 w-4" />
                Ambil Lokasi GPS Saya Sekarang
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-[#1F2937]">Latitude</label>
                <input
                  type="number"
                  step="any"
                  value={targetLat}
                  onChange={(e) => setTargetLat(Number(e.target.value))}
                  className="mt-1 h-11 w-full rounded-xl border border-[#FBCFE8] bg-white px-3 font-mono-tabular text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1F2937]">Longitude</label>
                <input
                  type="number"
                  step="any"
                  value={targetLng}
                  onChange={(e) => setTargetLng(Number(e.target.value))}
                  className="mt-1 h-11 w-full rounded-xl border border-[#FBCFE8] bg-white px-3 font-mono-tabular text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1F2937]">
                  Radius Maksimal (Meter)
                </label>
                <input
                  type="number"
                  min={10}
                  max={5000}
                  value={radiusMeters}
                  onChange={(e) => setRadiusMeters(Number(e.target.value))}
                  className="mt-1 h-11 w-full rounded-xl border border-[#FBCFE8] bg-white px-3 font-mono-tabular text-sm"
                />
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[#1F2937]">
                Batas Minimal Kehadiran (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={minAttPct}
                onChange={(e) => setMinAttPct(Number(e.target.value))}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 px-3.5 font-mono-tabular text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1F2937]">
                Total Sesi Terjadwal Semester
              </label>
              <input
                type="number"
                min={1}
                max={500}
                value={totalSessions}
                onChange={(e) => setTotalSessions(Number(e.target.value))}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 px-3.5 font-mono-tabular text-sm"
              />
            </div>
          </div>

          {meetingMsg && (
            <p className="rounded-xl bg-[#FCE7F3] px-4 py-3 text-xs font-semibold text-[#BE185D]">
              {meetingMsg}
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingMeeting}
              className="min-h-[46px] rounded-xl bg-[#DB2777] px-7 text-sm font-semibold text-white hover:bg-[#BE185D] disabled:opacity-60 cursor-pointer"
            >
              {savingMeeting ? 'Menyimpan...' : 'Simpan Pengaturan Pertemuan'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: MANAJEMEN AKUN */}
      {adminTab === 'accounts' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={(e) => void handleCreateAccount(e)}
            className="rounded-3xl border border-[#FBCFE8] bg-white p-6 lg:col-span-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-[#DB2777]" />
              <h2 className="text-base font-bold text-[#1F2937]">Buat Akun Peserta Baru</h2>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1F2937]">Nama Lengkap</label>
              <input
                type="text"
                value={newFullName}
                onChange={(e) => setNewFullName(e.target.value)}
                placeholder="Contoh: Siti Fatimah Az-Zahra"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 px-3.5 text-sm outline-none focus:border-[#DB2777]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1F2937]">
                Username Login (tanpa spasi)
              </label>
              <input
                type="text"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="contoh: siti.fatimah"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 px-3.5 text-sm outline-none focus:border-[#DB2777]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1F2937]">
                Password Awal (min. 6 karakter)
              </label>
              <input
                type="text"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Password awal peserta"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 px-3.5 text-sm outline-none focus:border-[#DB2777]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1F2937]">
                Email Pemulihan (Opsional, untuk Reset Password)
              </label>
              <input
                type="email"
                value={newRecoveryEmail}
                onChange={(e) => setNewRecoveryEmail(e.target.value)}
                placeholder="peserta@email.com"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 px-3.5 text-sm outline-none focus:border-[#DB2777]"
              />
            </div>

            {accMsg && (
              <p
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  accMsg.type === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                {accMsg.text}
              </p>
            )}

            <button
              type="submit"
              disabled={creatingAcc}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#DB2777] px-5 text-sm font-semibold text-white hover:bg-[#BE185D] disabled:opacity-60 cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              {creatingAcc ? 'Menerbitkan Akun...' : 'Terbitkan Akun Peserta'}
            </button>
          </form>

          <div className="rounded-3xl border border-[#FBCFE8] bg-white p-6 lg:col-span-7">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-[#DB2777]" />
                <h2 className="text-base font-bold text-[#1F2937]">Daftar Seluruh Anggota</h2>
              </div>
              <span className="text-xs font-semibold text-[#BE185D] tabular-nums">
                {users.length} akun
              </span>
            </div>

            <div className="mt-4 divide-y divide-[#FCE7F3]">
              {users.map((u) => (
                <div
                  key={u.uid}
                  className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-bold text-[#1F2937]">
                      {u.fullName}{' '}
                      <span className="font-mono-tabular text-xs font-normal text-[#6B7280]">
                        (@{u.username})
                      </span>
                    </p>
                    <p className="text-xs text-[#6B7280]">
                      {u.role === 'admin' ? 'Super Admin' : 'Peserta'} · Status:{' '}
                      <strong className={u.isActive ? 'text-emerald-700' : 'text-rose-700'}>
                        {u.isActive ? 'Aktif' : 'Dinonaktifkan'}
                      </strong>{' '}
                      · {u.xp} XP
                    </p>
                  </div>

                  {u.role !== 'admin' && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void handleResetPassword(u)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#FBCFE8] bg-[#FDF2F5] px-3 text-xs font-semibold text-[#BE185D] hover:bg-[#FCE7F3] cursor-pointer"
                      >
                        <Mail className="h-3.5 w-3.5" />
                        Reset Sandi
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleUserActive(u)}
                        className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold cursor-pointer ${
                          u.isActive
                            ? 'border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                            : 'bg-emerald-600 text-white hover:bg-emerald-700'
                        }`}
                      >
                        {u.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: STUDIO TAMBAH GAME (TANPA BIAYA API) */}
      {adminTab === 'studio' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-[#FBCFE8] bg-white p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Wand2 className="h-5 w-5 text-[#DB2777]" />
              <h2 className="text-base font-bold text-[#1F2937]">
                1. Template Prompt Generator (Gratis Tanpa API)
              </h2>
            </div>
            <p className="text-xs leading-relaxed text-[#6B7280]">
              Ketik topik game Islami yang diinginkan, salin prompt di bawah ini, lalu tempel ke
              AI eksternal gratis (Gemini / ChatGPT) untuk menghasilkan JSON siap pakai.
            </p>

            <div>
              <label className="block text-xs font-semibold text-[#1F2937]">Topik Game Baru</label>
              <input
                type="text"
                value={topicInput}
                onChange={(e) => setTopicInput(e.target.value)}
                placeholder="Contoh: Kuis Sirah Nabawiyah Periode Madinah"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 px-3.5 text-sm outline-none focus:border-[#DB2777]"
              />
            </div>

            <pre className="max-h-64 overflow-auto rounded-2xl border border-[#FBCFE8] bg-[#FDF2F5] p-4 font-mono text-[11px] leading-relaxed text-[#1F2937]">
              {generatedPrompt}
            </pre>

            <button
              type="button"
              onClick={() => void handleCopyPrompt()}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#FBCFE8] bg-[#FCE7F3] px-5 text-sm font-semibold text-[#BE185D] hover:bg-[#FBCFE8]/60 cursor-pointer"
            >
              {copiedPrompt ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copiedPrompt ? 'Prompt Disalin!' : 'Salin Prompt Siap Pakai'}
            </button>
          </div>

          <form
            onSubmit={(e) => void handlePublishJsonGame(e)}
            className="rounded-3xl border border-[#FBCFE8] bg-white p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Gamepad2 className="h-5 w-5 text-[#DB2777]" />
              <h2 className="text-base font-bold text-[#1F2937]">2. Publish Game Baru (JSON)</h2>
            </div>
            <p className="text-xs text-[#6B7280]">
              Tempel kode JSON hasil dari AI eksternal di bawah ini. Game akan langsung tayang di
              Arena Game peserta.
            </p>

            <textarea
              rows={12}
              value={rawJsonInput}
              onChange={(e) => setRawJsonInput(e.target.value)}
              placeholder='Tempel JSON game di sini: { "title": "...", "stages": [...] }'
              className="w-full rounded-2xl border border-[#FBCFE8] bg-[#FDF2F5]/50 p-4 font-mono text-xs outline-none focus:border-[#DB2777]"
            />

            {studioMsg && (
              <p
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  studioMsg.type === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                {studioMsg.text}
              </p>
            )}

            <button
              type="submit"
              disabled={publishingGame}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#DB2777] px-5 text-sm font-semibold text-white hover:bg-[#BE185D] disabled:opacity-60 cursor-pointer"
            >
              <Gamepad2 className="h-4 w-4" />
              {publishingGame ? 'Mempublikasikan...' : 'Publish Game Baru ke Peserta'}
            </button>
          </form>
        </div>
      )}

      {/* Task Grading Modal */}
      {gradingTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={(e) => void handleSaveTaskGrade(e)}
            className="w-full max-w-md rounded-3xl border border-[#FBCFE8] bg-white p-6 shadow-xl space-y-4"
          >
            <h3 className="text-lg font-bold text-[#1F2937]">
              Beri Nilai: {gradingTask.userName}
            </h3>
            <p className="text-xs text-[#6B7280]">{gradingTask.title}</p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#1F2937]">Nilai (0-100)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={gradeScore}
                  onChange={(e) => setGradeScore(Number(e.target.value))}
                  className="mt-1 h-11 w-full rounded-xl border border-[#FBCFE8] px-3 font-mono-tabular text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1F2937]">Status</label>
                <select
                  value={gradeStatus}
                  onChange={(e) => setGradeStatus(e.target.value as SubmissionStatus)}
                  className="mt-1 h-11 w-full rounded-xl border border-[#FBCFE8] px-3 text-sm"
                >
                  <option value="reviewed">Selesai Dinilai</option>
                  <option value="revision">Perlu Revisi</option>
                  <option value="submitted">Menunggu Review</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1F2937]">
                Catatan Pembimbing
              </label>
              <textarea
                rows={3}
                value={gradeFeedback}
                onChange={(e) => setGradeFeedback(e.target.value)}
                placeholder="Masukkan apresiasi atau catatan perbaikan..."
                className="mt-1 w-full rounded-xl border border-[#FBCFE8] p-3 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setGradingTask(null)}
                className="min-h-[40px] rounded-xl border border-gray-200 px-4 text-xs font-semibold text-[#6B7280] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="min-h-[40px] rounded-xl bg-[#DB2777] px-5 text-xs font-semibold text-white hover:bg-[#BE185D] cursor-pointer"
              >
                Simpan Penilaian
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
