import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  Eye,
  EyeOff,
  Lock,
  LogIn,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import { auth, db, FIREBASE_PROJECT_ID } from '../firebase';
import { isSuperAdminEmail, usernameToAuthEmail } from '../types';
import { PWAInstallButton } from './PWAWidgets';

export const LoginView: React.FC<{
  externalError?: string | null;
}> = ({ externalError }) => {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showEmailProviderHint, setShowEmailProviderHint] = useState(false);

  const handleUsernameLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setShowEmailProviderHint(false);

    if (!username.trim() || !password) {
      setError('Masukkan username dan kata sandi terlebih dahulu.');
      return;
    }

    setLoading(true);
    try {
      const authEmail = usernameToAuthEmail(username);
      await signInWithEmailAndPassword(auth, authEmail, password);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
        setShowEmailProviderHint(true);
        setError(
          'Login Username & Password memerlukan aktivasi penyedia Email/Password di Firebase Console terlebih dahulu oleh Admin.'
        );
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setError('Username atau kata sandi tidak sesuai. Hubungi PJ/Admin jika perlu reset akun.');
      } else if (code === 'auth/too-many-requests') {
        setError('Terlalu banyak percobaan masuk. Tunggu beberapa saat lalu coba lagi.');
      } else {
        setError('Gagal masuk. Periksa koneksi internet dan kredensial Anda.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSelfRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setShowEmailProviderHint(false);

    const cleanName = fullName.trim();
    const cleanUsername = username.trim().toLowerCase();

    if (cleanName.length < 2) {
      setError('Masukkan nama lengkap minimal 2 karakter.');
      return;
    }
    if (!/^[a-z0-9_.-]{3,30}$/.test(cleanUsername)) {
      setError(
        'Username harus 3–30 karakter dan hanya boleh huruf kecil, angka, titik (.), atau garis bawah (_).'
      );
      return;
    }
    if (password.length < 6) {
      setError('Kata sandi minimal 6 karakter.');
      return;
    }

    setLoading(true);
    sessionStorage.setItem('halaqah_registering', '1');
    try {
      const authEmail = usernameToAuthEmail(cleanUsername);
      const cred = await createUserWithEmailAndPassword(auth, authEmail, password);
      const newUid = cred.user.uid;

      await setDoc(doc(db, 'users', newUid), {
        uid: newUid,
        username: cleanUsername,
        fullName: cleanName,
        role: 'mentee',
        isActive: true,
        recoveryEmail: '',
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
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
        setShowEmailProviderHint(true);
        setError(
          'Pendaftaran Username & Password memerlukan aktivasi penyedia Email/Password di Firebase Console terlebih dahulu oleh Admin.'
        );
      } else if (code === 'auth/email-already-in-use') {
        setError('Username tersebut sudah terdaftar. Silakan gunakan username lain atau langsung Masuk.');
      } else {
        setError('Gagal mendaftarkan akun baru. Periksa kembali isian dan koneksi Anda.');
      }
    } finally {
      sessionStorage.removeItem('halaqah_registering');
      setLoading(false);
    }
  };

  const handleAdminGoogleLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, provider);
      if (!isSuperAdminEmail(result.user.email) || !result.user.emailVerified) {
        await signOut(auth);
        setError(
          'Akses ditolak. Masuk via Google hanya diizinkan untuk email Super Admin terdaftar.'
        );
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setError('Jendela masuk Google ditutup sebelum selesai.');
      } else {
        setError('Gagal masuk menggunakan akun Google.');
      }
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (next: 'login' | 'register') => {
    setAuthMode(next);
    setError(null);
    setShowEmailProviderHint(false);
  };

  const displayError = error || externalError;

  return (
    <div className="min-h-screen bg-[#FDF2F5] islamic-lattice-bg flex flex-col justify-between">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-6 px-6 py-5">
        <div className="flex items-center gap-3">
          <img
            src="/icon.svg"
            alt="Logo HalaqahSpace"
            className="h-9 w-9 rounded-xl shadow-sm"
            referrerPolicy="no-referrer"
          />
          <span className="text-xl font-bold tracking-tight text-[#1F2937] whitespace-nowrap">
            HalaqahSpace
          </span>
        </div>
        <PWAInstallButton />
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-6 py-6">
        <div className="grid w-full items-stretch gap-8 lg:grid-cols-12">
          {/* Editorial Sanctuary Visual */}
          <div className="relative overflow-hidden rounded-3xl border border-[#FBCFE8] bg-white lg:col-span-6">
            <img
              src="/src/assets/images/halaqah_sanctuary_hero_1796373116509.jpg"
              alt="Ruang Kajian Islami Modern HalaqahSpace"
              referrerPolicy="no-referrer"
              className="h-64 w-full object-cover lg:h-full lg:min-h-[520px]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#1F2937]/85 via-[#1F2937]/25 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-7 text-white">
              <p className="text-xs font-medium text-[#FBCFE8]">
                Kelompok Mentoring &amp; Kajian Eksklusif
              </p>
              <h1 className="mt-2 text-2xl font-bold leading-snug text-balance sm:text-3xl">
                Bertumbuh dalam Ilmu, Istiqamah dalam Amal.
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-white/85">
                Presensi cerdas anti-titip absen, mutabaah harian, lobi khataman bersama 30 Juz,
                dan arena fiqh interaktif dalam satu ruang terjaga.
              </p>
            </div>
          </div>

          {/* Login / Self-Registration Form Card */}
          <div className="flex flex-col justify-center rounded-3xl border border-[#FBCFE8] bg-white p-7 sm:p-10 lg:col-span-6">
            <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-xl border border-[#FBCFE8] bg-[#FDF2F5] p-1">
              <button
                type="button"
                disabled={loading}
                onClick={() => switchMode('login')}
                className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer ${
                  authMode === 'login'
                    ? 'bg-[#DB2777] text-white'
                    : 'text-[#6B7280] hover:text-[#1F2937]'
                }`}
              >
                Masuk
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => switchMode('register')}
                className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer ${
                  authMode === 'register'
                    ? 'bg-[#DB2777] text-white'
                    : 'text-[#6B7280] hover:text-[#1F2937]'
                }`}
              >
                Daftar Akun Baru
              </button>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#DB2777]">
                {authMode === 'login' ? 'Akses Anggota Terdaftar' : 'Pendaftaran Peserta Baru'}
              </p>
              <h2 className="mt-1.5 text-2xl font-bold text-[#1F2937]">
                {authMode === 'login' ? 'Masuk ke HalaqahSpace' : 'Daftar Akun Baru'}
              </h2>
              <p className="mt-1.5 text-sm text-[#6B7280]">
                {authMode === 'login'
                  ? 'Gunakan username dan kata sandi akun HalaqahSpace Anda.'
                  : 'Lengkapi data diri di bawah ini untuk bergabung sebagai Peserta (Mentee).'}
              </p>
            </div>

            <form
              onSubmit={(e) =>
                void (authMode === 'login' ? handleUsernameLogin(e) : handleSelfRegister(e))
              }
              className="mt-6 space-y-4"
            >
              {authMode === 'register' && (
                <div>
                  <label
                    htmlFor="register-fullname"
                    className="block text-xs font-semibold text-[#1F2937]"
                  >
                    Nama Lengkap
                  </label>
                  <div className="relative mt-1.5">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
                    <input
                      id="register-fullname"
                      type="text"
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="contoh: Ahmad Fauzi"
                      className="h-12 w-full rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 pl-10 pr-4 text-sm text-[#1F2937] outline-none transition-colors focus:border-[#DB2777] focus:bg-white"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="login-username"
                  className="block text-xs font-semibold text-[#1F2937]"
                >
                  Username
                </label>
                <div className="relative mt-1.5">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="contoh: ahmad.fauzi"
                    className="h-12 w-full rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 pl-10 pr-4 text-sm text-[#1F2937] outline-none transition-colors focus:border-[#DB2777] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-[#1F2937]"
                >
                  Kata Sandi
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      authMode === 'login' ? 'Masukkan kata sandi' : 'Minimal 6 karakter'
                    }
                    className="h-12 w-full rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 pl-10 pr-12 text-sm text-[#1F2937] outline-none transition-colors focus:border-[#DB2777] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#FCE7F3] cursor-pointer"
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {displayError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs leading-relaxed text-rose-800">
                  {displayError}
                </div>
              )}

              {showEmailProviderHint && (
                <div className="rounded-xl border border-[#FBCFE8] bg-[#FCE7F3]/70 p-4 text-xs leading-relaxed text-[#1F2937]">
                  <p className="font-semibold text-[#BE185D]">
                    Panduan Aktivasi Login Username/Password (Khusus Admin):
                  </p>
                  <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[#4B5563]">
                    <li>
                      Buka{' '}
                      <a
                        href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/providers`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-[#DB2777] underline"
                      >
                        Firebase Console · Sign-in Method
                      </a>
                      .
                    </li>
                    <li>Klik <strong>Email/Password</strong>, aktifkan tombol <strong>Enable</strong>, lalu simpan.</li>
                    <li>Masuk sebagai Admin via Google di bawah jika ingin mengelola akun peserta.</li>
                  </ol>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#DB2777] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#BE185D] disabled:opacity-60 cursor-pointer"
              >
                {authMode === 'login' ? (
                  <>
                    <LogIn className="h-4 w-4" />
                    {loading ? 'Memverifikasi...' : 'Masuk'}
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4" />
                    {loading ? 'Mendaftarkan Akun...' : 'Buat Akun Peserta'}
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={() => switchMode(authMode === 'login' ? 'register' : 'login')}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#FBCFE8] bg-white px-5 text-sm font-semibold text-[#BE185D] transition-colors hover:bg-[#FDF2F5] disabled:opacity-60 cursor-pointer"
              >
                {authMode === 'login' ? (
                  <>
                    <UserPlus className="h-4 w-4" />
                    Daftar Akun Baru
                  </>
                ) : (
                  <>
                    <LogIn className="h-4 w-4" />
                    Sudah punya akun? Masuk
                  </>
                )}
              </button>
            </form>

            <div className="my-6 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#FBCFE8]" />
              <span className="text-xs text-[#6B7280]">atau akses Super Admin</span>
              <div className="h-px flex-1 bg-[#FBCFE8]" />
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => void handleAdminGoogleLogin()}
              className="flex h-12 w-full items-center justify-center gap-2.5 rounded-xl border border-[#FBCFE8] bg-[#FDF2F5] px-5 text-sm font-semibold text-[#BE185D] transition-colors hover:bg-[#FCE7F3] disabled:opacity-60 cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" />
              Masuk Admin / PJ via Google
            </button>
          </div>
        </div>
      </main>

      <footer className="mx-auto w-full max-w-6xl px-6 py-4 text-center text-xs text-[#6B7280]">
        HalaqahSpace · Ruang Mentoring &amp; Kajian Islami Terjaga
      </footer>
    </div>
  );
};
