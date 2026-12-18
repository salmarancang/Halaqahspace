import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  BellRing,
  BookOpenCheck,
  CalendarCheck,
  CalendarDays,
  Gamepad2,
  Home,
  ListChecks,
  LogOut,
  ShieldCheck,
  UploadCloud,
} from 'lucide-react';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AttendanceView } from './components/AttendanceView';
import { CalendarView } from './components/CalendarView';
import { AppSection, DashboardHome } from './components/DashboardHome';
import { GameArenaView } from './components/GameArenaView';
import { IslamicAvatar } from './components/IslamicAvatar';
import { LoginView } from './components/LoginView';
import { MutabaahView } from './components/MutabaahView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAWidgets';
import { QuranKhatamanView } from './components/QuranKhatamanView';
import { TasksAndProfileView } from './components/TasksAndProfileView';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  ATTENDANCE_CLAIM_WINDOW_MS,
  AttendanceRecord,
  AttendanceSession,
  GameScore,
  getTodayDateString,
  isSuperAdminEmail,
  KhatamanNotification,
  MeetingSettings,
  MutabaahEntry,
  SUPER_ADMIN_EMAIL,
  TaskSubmission,
  UserProfile,
} from './types';

const DEFAULT_MEETING: MeetingSettings = {
  mode: 'offline',
  title: 'Halaqah Mentoring Pekanan',
  targetLat: -6.3621,
  targetLng: 106.8249,
  radiusMeters: 100,
  minAttendancePct: 85,
  totalScheduledSessions: 12,
  updatedBy: 'system',
  updatedAt: null,
};

function readSectionFromHash(): AppSection {
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  if (
    hash === 'attendance' ||
    hash === 'quran' ||
    hash === 'mutabaah' ||
    hash === 'calendar' ||
    hash === 'tasks' ||
    hash === 'games' ||
    hash === 'admin'
  ) {
    return hash;
  }
  return 'dashboard';
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [routeGuardNotice, setRouteGuardNotice] = useState<string | null>(null);

  const [section, setSection] = useState<AppSection>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('room')) return 'quran';
    return readSectionFromHash();
  });

  const [initialRoomCode] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('room');
  });

  const [quranInitialTab, setQuranInitialTab] = useState<'khataman' | 'mushaf' | 'sholat'>(
    initialRoomCode ? 'khataman' : 'sholat'
  );
  const [focusRoomRequest, setFocusRoomRequest] = useState<{
    roomId: string;
    roomCode: string;
    seq: number;
  } | null>(null);
  const [meeting, setMeeting] = useState<MeetingSettings>(DEFAULT_MEETING);
  const [attendanceSessions, setAttendanceSessions] = useState<AttendanceSession[]>([]);
  const [myAttendance, setMyAttendance] = useState<AttendanceRecord[]>([]);
  const [myMutabaah, setMyMutabaah] = useState<MutabaahEntry[]>([]);
  const [mySubmissions, setMySubmissions] = useState<TaskSubmission[]>([]);
  const [myScores, setMyScores] = useState<GameScore[]>([]);
  const [myNotifications, setMyNotifications] = useState<KhatamanNotification[]>([]);

  // Listen to URL hash changes (enforces strict route guard if participant types #/admin)
  useEffect(() => {
    const handleHashChange = () => {
      const target = readSectionFromHash();
      if (target === 'admin' && profile && profile.role !== 'admin') {
        window.location.hash = '#/dashboard';
        setSection('dashboard');
        setRouteGuardNotice(
          'Akses ke halaman Admin ditolak. Halaman ini hanya tersedia untuk Admin / PJ.'
        );
        return;
      }
      setSection(target);
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [profile]);

  const navigateTo = (next: AppSection) => {
    setRouteGuardNotice(null);
    if (next === 'admin' && profile?.role !== 'admin') {
      window.location.hash = '#/dashboard';
      setSection('dashboard');
      setRouteGuardNotice(
        'Akses ke halaman Admin ditolak. Halaman ini hanya tersedia untuk Admin / PJ.'
      );
      return;
    }
    window.location.hash = `#/${next}`;
    setSection(next);
  };

  // Auth State & Admin Bootstrap
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setAuthReady(true);
        return;
      }

      const isGoogleProvider = user.providerData.some((p) => p.providerId === 'google.com');
      const isBootstrapAdmin = isSuperAdminEmail(user.email) && user.emailVerified;

      if (isGoogleProvider && !isBootstrapAdmin) {
        setLoginError(
          'Akses ditolak. Masuk via Google hanya diizinkan untuk email Super Admin terdaftar.'
        );
        await signOut(auth);
        setAuthReady(true);
        return;
      }

      if (isBootstrapAdmin) {
        try {
          const adminDocRef = doc(db, 'admins', user.uid);
          const adminSnap = await getDoc(adminDocRef);
          if (!adminSnap.exists()) {
            await setDoc(adminDocRef, {
              uid: user.uid,
              email: user.email || SUPER_ADMIN_EMAIL,
              displayName: user.displayName || 'Super Admin HalaqahSpace',
              createdAt: serverTimestamp(),
            });
          }

          const userDocRef = doc(db, 'users', user.uid);
          const userSnap = await getDoc(userDocRef);
          if (!userSnap.exists()) {
            await setDoc(userDocRef, {
              uid: user.uid,
              username: 'admin.pj',
              fullName: user.displayName || 'PJ / Super Admin',
              role: 'admin',
              isActive: true,
              recoveryEmail: user.email || SUPER_ADMIN_EMAIL,
              xp: 150,
              level: 2,
              currentStreak: 1,
              bestStreak: 1,
              lastMutabaahDate: '',
              badges: ['Pembina Halaqah'],
              avatar: {
                gender: 'ikhwan',
                headColor: '#BE185D',
                outfitColor: '#9D174D',
                glasses: true,
                frameId: 'rosegold_arch',
              },
              unlockedFrames: ['classic_rose', 'rosegold_arch'],
              lastActiveAt: serverTimestamp(),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          const settingRef = doc(db, 'settings', 'meeting');
          const settingSnap = await getDoc(settingRef);
          if (!settingSnap.exists()) {
            await setDoc(settingRef, {
              ...DEFAULT_MEETING,
              updatedBy: user.uid,
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `admins/${user.uid}`);
        }
      }

      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // User Profile Listener + Strict Active/Role Enforcement
  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    const userRef = doc(db, 'users', firebaseUser.uid);
    const unsub = onSnapshot(
      userRef,
      async (snap) => {
        if (!snap.exists()) {
          if (sessionStorage.getItem('halaqah_registering') === '1') {
            return;
          }
          const isSuper = isSuperAdminEmail(firebaseUser.email) && firebaseUser.emailVerified;
          if (!isSuper) {
            setLoginError(
              'Akun Anda belum terdaftar atau telah dihapus oleh Admin. Hubungi PJ kelompok.'
            );
            await signOut(auth);
            return;
          }
          return;
        }

        const data = snap.data() as UserProfile;
        if (!data.isActive) {
          setLoginError('Akun Anda sedang dinonaktifkan oleh Admin / PJ.');
          await signOut(auth);
          return;
        }

        setLoginError(null);
        setProfile(data);

        // Enforce strict Route Guard immediately if participant tries to stay on #/admin
        if (section === 'admin' && data.role !== 'admin') {
          window.location.hash = '#/dashboard';
          setSection('dashboard');
          setRouteGuardNotice(
            'Akses ke halaman Admin ditolak. Halaman ini hanya tersedia untuk Admin / PJ.'
          );
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${firebaseUser.uid}`)
    );

    return () => unsub();
  }, [authReady, firebaseUser, section]);

  // Log session open once per sign-in
  useEffect(() => {
    if (!profile) return;
    const sessionKey = `halaqah_logged_${profile.uid}`;
    if (sessionStorage.getItem(sessionKey)) return;
    sessionStorage.setItem(sessionKey, '1');

    void updateDoc(doc(db, 'users', profile.uid), {
      lastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch(() => {});

    void addDoc(collection(db, 'activityLogs'), {
      id: `log_${profile.uid}_${Date.now()}`,
      uid: profile.uid,
      userName: profile.fullName,
      event: 'login',
      detail: 'Membuka aplikasi HalaqahSpace',
      createdAt: serverTimestamp(),
    }).catch(() => {});
  }, [profile]);

  // Isolated Data Listeners (Strict UID scoping)
  useEffect(() => {
    if (!profile) return;

    const unsubMeeting = onSnapshot(
      doc(db, 'settings', 'meeting'),
      (snap) => {
        if (snap.exists()) {
          setMeeting(snap.data() as MeetingSettings);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'settings/meeting')
    );

    const toMillis = (ts: { toMillis?: () => number } | null | undefined) =>
      ts && typeof ts.toMillis === 'function' ? ts.toMillis() : 0;

    const unsubAtt = onSnapshot(
      query(collection(db, 'attendance'), where('uid', '==', profile.uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...d.data(), id: d.id } as AttendanceRecord))
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setMyAttendance(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'attendance')
    );

    const unsubMut = onSnapshot(
      query(collection(db, 'mutabaah'), where('uid', '==', profile.uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as MutabaahEntry)
          .sort((a, b) => b.date.localeCompare(a.date));
        setMyMutabaah(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'mutabaah')
    );

    const unsubSub = onSnapshot(
      query(collection(db, 'submissions'), where('uid', '==', profile.uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...d.data(), id: d.id } as TaskSubmission))
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setMySubmissions(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'submissions')
    );

    const unsubScores = onSnapshot(
      query(collection(db, 'gameScores'), where('uid', '==', profile.uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as GameScore)
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setMyScores(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'gameScores')
    );

    const unsubAttSessions = onSnapshot(
      collection(db, 'attendanceSessions'),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...d.data(), id: d.id } as AttendanceSession))
          .sort((a, b) => b.sessionDate.localeCompare(a.sessionDate));
        setAttendanceSessions(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'attendanceSessions')
    );

    const unsubNotifs = onSnapshot(
      query(collection(db, 'notifications'), where('recipientUid', '==', profile.uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as KhatamanNotification)
          .filter((n) => !n.isRead)
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setMyNotifications(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    return () => {
      unsubMeeting();
      unsubAtt();
      unsubAttSessions();
      unsubMut();
      unsubSub();
      unsubScores();
      unsubNotifs();
    };
  }, [profile]);

  // Auto-mark Alpha for participants when >24 hours have passed since Admin waktuMulaiPresensi
  useEffect(() => {
    if (!profile || profile.role === 'admin' || attendanceSessions.length === 0) return;

    const nowMs = Date.now();
    const profileCreatedMs =
      profile.createdAt && typeof profile.createdAt.toMillis === 'function'
        ? profile.createdAt.toMillis()
        : 0;

    attendanceSessions.forEach((sess) => {
      if (sess.mode === 'holiday' || !sess.waktuMulaiPresensi) return;
      const startMs =
        typeof sess.waktuMulaiPresensi.toMillis === 'function'
          ? sess.waktuMulaiPresensi.toMillis()
          : 0;
      if (!startMs) return;

      const deadline24hMs = startMs + ATTENDANCE_CLAIM_WINDOW_MS;
      if (nowMs <= deadline24hMs) return;
      if (profileCreatedMs > deadline24hMs) return;

      const existingRec = myAttendance.find((r) => r.sessionDate === sess.sessionDate);
      if (!existingRec) {
        const alphaId = `att_alpha_${profile.uid}_${sess.sessionDate}`
          .replace(/[^a-zA-Z0-9_-]/g, '_')
          .slice(0, 128);
        void setDoc(doc(db, 'attendance', alphaId), {
          id: alphaId,
          uid: profile.uid,
          userName: profile.fullName,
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
        }).catch(() => {});
      } else if (
        (existingRec.status === 'izin' || existingRec.status === 'sakit') &&
        existingRec.approvalStatus === 'rejected'
      ) {
        void updateDoc(doc(db, 'attendance', existingRec.id), {
          status: 'alpha',
          notes: `${existingRec.notes ? `${existingRec.notes} · ` : ''}Otomatis Alpha (klaim ditolak & melewati 24 jam)`,
        }).catch(() => {});
      }
    });
  }, [profile, attendanceSessions, myAttendance]);

  const handleMarkNotificationRead = async (notifId: string) => {
    try {
      await updateDoc(doc(db, 'notifications', notifId), {
        isRead: true,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${notifId}`);
    }
  };

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FDF2F5]">
        <div className="text-center space-y-3">
          <img src="/icon.svg" alt="HalaqahSpace" className="mx-auto h-12 w-12 rounded-2xl" />
          <p className="text-sm font-semibold text-[#BE185D]">Memuat HalaqahSpace...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !profile) {
    return (
      <>
        <LoginView externalError={loginError} />
        <OfflineIndicator />
      </>
    );
  }

  const todayStr = getTodayDateString();
  const todayMutabaah = myMutabaah.find((m) => m.date === todayStr) || null;

  const navLinks: { id: AppSection; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Beranda', icon: <Home className="h-4 w-4" /> },
    { id: 'attendance', label: 'Presensi', icon: <CalendarCheck className="h-4 w-4" /> },
    { id: 'mutabaah', label: 'Mutabaah', icon: <ListChecks className="h-4 w-4" /> },
    { id: 'calendar', label: 'Kalender', icon: <CalendarDays className="h-4 w-4" /> },
    { id: 'quran', label: 'Qur’an', icon: <BookOpenCheck className="h-4 w-4" /> },
    { id: 'games', label: 'Game', icon: <Gamepad2 className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#FDF2F5] pb-24 md:pb-10">
      {/* Desktop & Mobile Top Bar (Clean 3-Zone Contract) */}
      <header className="sticky top-0 z-30 border-b border-[#FBCFE8] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          {/* Zone 1: Single-Line Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigateTo('dashboard')}
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-[#1F2937] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img src="/icon.svg" alt="" className="h-7 w-7 rounded-lg" />
            HalaqahSpace
          </button>

          {/* Zone 2: Concise Desktop Nav Links */}
          <nav className="hidden md:flex items-center gap-4 text-sm font-medium text-[#6B7280]">
            {navLinks.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
                  section === item.id
                    ? 'border-b-2 border-[#DB2777] font-semibold text-[#BE185D]'
                    : 'hover:text-[#1F2937]'
                }`}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => navigateTo('tasks')}
              className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
                section === 'tasks'
                  ? 'border-b-2 border-[#DB2777] font-semibold text-[#BE185D]'
                  : 'hover:text-[#1F2937]'
              }`}
            >
              Tugas &amp; Profil
            </button>
            {profile.role === 'admin' && (
              <button
                type="button"
                onClick={() => navigateTo('admin')}
                className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
                  section === 'admin'
                    ? 'border-b-2 border-[#DB2777] font-semibold text-[#BE185D]'
                    : 'text-[#DB2777] hover:text-[#BE185D]'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Admin
              </button>
            )}
          </nav>

          {/* Zone 3: Primary Action / User & Install */}
          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => navigateTo('tasks')}
              className="hidden sm:flex items-center gap-2 rounded-xl border border-[#FBCFE8] bg-[#FDF2F5] px-2.5 py-1 hover:bg-[#FCE7F3] cursor-pointer"
              title="Profil & Avatar"
            >
              <IslamicAvatar avatar={profile.avatar} size="sm" />
              <span className="max-w-[110px] truncate text-xs font-semibold text-[#1F2937]">
                {profile.fullName}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                sessionStorage.removeItem(`halaqah_logged_${profile.uid}`);
                void signOut(auth);
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#DB2777] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#BE185D] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar
            </button>
          </div>
        </div>
      </header>

      {/* Main Viewport */}
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        {routeGuardNotice && (
          <div className="mb-6 flex items-center justify-between gap-4 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3.5 text-xs font-semibold text-rose-900">
            <span>{routeGuardNotice}</span>
            <button
              type="button"
              onClick={() => setRouteGuardNotice(null)}
              className="underline cursor-pointer"
            >
              Tutup
            </button>
          </div>
        )}

        {myNotifications.length > 0 && (
          <div className="mb-6 space-y-2.5">
            {myNotifications.slice(0, 3).map((notif) => (
              <div
                key={notif.id}
                className="flex flex-col gap-3 rounded-2xl border border-[#FBCFE8] bg-[#FCE7F3]/90 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3">
                  <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-[#DB2777]" />
                  <div>
                    <p className="text-xs font-bold text-[#BE185D]">
                      Pengingat Khataman dari {notif.senderName} · Room {notif.roomName}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#1F2937]">
                      {notif.message}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setQuranInitialTab('khataman');
                      setFocusRoomRequest({
                        roomId: notif.roomId,
                        roomCode: notif.roomCode,
                        seq: Date.now(),
                      });
                      navigateTo('quran');
                    }}
                    className="min-h-[36px] rounded-xl bg-[#DB2777] px-3.5 text-xs font-semibold text-white hover:bg-[#BE185D] cursor-pointer"
                  >
                    Buka Room
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleMarkNotificationRead(notif.id)}
                    className="min-h-[36px] rounded-xl border border-[#FBCFE8] bg-white px-3 text-xs font-semibold text-[#BE185D] hover:bg-[#FDF2F5] cursor-pointer"
                  >
                    Tandai Dibaca
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {section === 'dashboard' && (
          <DashboardHome
            profile={profile}
            meeting={meeting}
            attendanceList={myAttendance}
            todayMutabaah={todayMutabaah}
            onNavigate={navigateTo}
          />
        )}

        {section === 'attendance' && (
          <AttendanceView
            profile={profile}
            meeting={meeting}
            attendanceList={myAttendance}
            attendanceSessions={attendanceSessions}
          />
        )}

        {section === 'mutabaah' && (
          <MutabaahView
            profile={profile}
            todayEntry={todayMutabaah}
            history={myMutabaah}
            onOpenMushaf={() => {
              setQuranInitialTab('mushaf');
              navigateTo('quran');
            }}
            onOpenCalendar={() => navigateTo('calendar')}
          />
        )}

        {section === 'calendar' && (
          <CalendarView
            profile={profile}
            mutabaahHistory={myMutabaah}
            onNavigate={navigateTo}
          />
        )}

        {section === 'quran' && (
          <QuranKhatamanView
            profile={profile}
            initialRoomCode={initialRoomCode}
            initialSubTab={quranInitialTab}
            focusRoomRequest={focusRoomRequest}
          />
        )}

        {section === 'tasks' && (
          <TasksAndProfileView profile={profile} submissions={mySubmissions} />
        )}

        {section === 'games' && (
          <GameArenaView profile={profile} myScores={myScores} />
        )}

        {section === 'admin' && profile.role === 'admin' && (
          <AdminDashboardView
            adminProfile={profile}
            meeting={meeting}
            attendanceSessions={attendanceSessions}
          />
        )}
      </main>

      {/* Mobile Bottom Thumb-Zone Tab Bar (56px height -> total sticky < 15% viewport) */}
      <nav
        aria-label="Navigasi Utama Mobile"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#FBCFE8] bg-white/95 backdrop-blur-md md:hidden"
      >
        <div className="grid h-14 grid-flow-col auto-cols-fr items-center">
          {navLinks.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                section === item.id ? 'text-[#BE185D] font-bold' : 'text-[#6B7280]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
          {profile.role === 'admin' ? (
            <button
              type="button"
              onClick={() => navigateTo('admin')}
              className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                section === 'admin' ? 'text-[#BE185D] font-bold' : 'text-[#6B7280]'
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Admin</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigateTo('tasks')}
              className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                section === 'tasks' ? 'text-[#BE185D] font-bold' : 'text-[#6B7280]'
              }`}
            >
              <UploadCloud className="h-4 w-4" />
              <span>Tugas</span>
            </button>
          )}
        </div>
      </nav>

      <OfflineIndicator />
    </div>
  );
}
