import React, { useState } from 'react';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Calendar,
  Download,
  ExternalLink,
  FileText,
  KeyRound,
  Link2,
  Paperclip,
  Plus,
  Send,
  Sparkles,
  UserCog,
  X,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  AvatarConfig,
  isSafeExternalUrl,
  MAX_TASK_FILE_BYTES,
  TaskSubmission,
  UserProfile,
} from '../types';
import {
  downloadTaskAttachment,
  formatBytesLabel,
  INLINE_DATA_URL_LIMIT,
  readTaskFileAsDataUrl,
  splitDataUrlChunks,
  uploadSubmissionChunks,
} from '../utils/submissionFile';
import { AvatarCustomizer } from './IslamicAvatar';

export const TasksAndProfileView: React.FC<{
  profile: UserProfile;
  submissions: TaskSubmission[];
}> = ({ profile, submissions }) => {
  const [subTab, setSubTab] = useState<'tasks' | 'avatar' | 'security'>('tasks');

  // Task Form State (supports multiple files/links at once or staged sequentially)
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [taskLinks, setTaskLinks] = useState<string[]>(['']);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadStatusText, setUploadStatusText] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [taskMsg, setTaskMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Password Change State
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwLoading, setPwLoading] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const formatSubmissionDate = (ts: TaskSubmission['createdAt']): string => {
    if (!ts || typeof ts.toDate !== 'function') return 'Baru saja dikirim';
    return ts.toDate().toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const handleAddFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const incoming = Array.from(fileList);
    const oversized = incoming.filter((f) => f.size > MAX_TASK_FILE_BYTES);
    const valid = incoming.filter((f) => f.size <= MAX_TASK_FILE_BYTES);

    if (oversized.length > 0) {
      setTaskMsg({
        type: 'err',
        text: `File "${oversized[0].name}" (${formatBytesLabel(oversized[0].size)}) melebihi batas maksimal 25 MB.`,
      });
    } else {
      setTaskMsg(null);
    }

    if (valid.length > 0) {
      setSelectedFiles((prev) => {
        const next = [...prev];
        for (const file of valid) {
          const exists = next.some(
            (x) => x.name === file.name && x.size === file.size && x.lastModified === file.lastModified
          );
          if (!exists) next.push(file);
        }
        return next;
      });
    }
  };

  const handleSubmitTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setTaskMsg(null);
    setUploadProgress(null);
    setUploadStatusText(null);

    const baseTitle = title.trim();
    const cleanLinks = taskLinks.map((l) => l.trim()).filter(Boolean);

    if (!baseTitle) {
      setTaskMsg({ type: 'err', text: 'Judul tugas wajib diisi.' });
      return;
    }
    if (selectedFiles.length === 0 && cleanLinks.length === 0) {
      setTaskMsg({
        type: 'err',
        text: 'Unggah minimal satu file tugas (maks. 25 MB) atau isi Link Tugas (Google Drive / Canva / YouTube).',
      });
      return;
    }
    const invalidLink = cleanLinks.find((l) => !isSafeExternalUrl(l));
    if (invalidLink) {
      setTaskMsg({
        type: 'err',
        text: `Link Tugas "${invalidLink}" harus diawali https:// atau http:// yang valid.`,
      });
      return;
    }
    const oversizedFile = selectedFiles.find((f) => f.size > MAX_TASK_FILE_BYTES);
    if (oversizedFile) {
      setTaskMsg({
        type: 'err',
        text: `Ukuran file "${oversizedFile.name}" melebihi batas maksimal 25 MB.`,
      });
      return;
    }

    // Build separate submission items so multiple files/links are stored independently without overwriting
    const itemsToCreate: { itemTitle: string; file: File | null; link: string }[] = [];
    if (selectedFiles.length <= 1 && cleanLinks.length <= 1) {
      itemsToCreate.push({
        itemTitle: baseTitle.slice(0, 140),
        file: selectedFiles[0] || null,
        link: cleanLinks[0] || '',
      });
    } else {
      selectedFiles.forEach((file, idx) => {
        const composed = `${baseTitle} — ${file.name}`;
        itemsToCreate.push({
          itemTitle: (composed.length <= 140 ? composed : `${baseTitle.slice(0, 90)} (${idx + 1})`).slice(0, 140),
          file,
          link: cleanLinks.length === 1 && idx === 0 ? cleanLinks[0] : '',
        });
      });
      if (cleanLinks.length > 1 || selectedFiles.length === 0) {
        cleanLinks.forEach((link, idx) => {
          itemsToCreate.push({
            itemTitle: `${baseTitle.slice(0, 115)} — Tautan ${idx + 1}`,
            file: null,
            link,
          });
        });
      }
    }

    setSubmitting(true);
    try {
      const batchTimestamp = Date.now();
      for (let idx = 0; idx < itemsToCreate.length; idx += 1) {
        const item = itemsToCreate[idx];
        let fileName = '';
        let fileType = '';
        let fileSize = 0;
        let fileDataUrl = '';
        let chunks: string[] = [];

        if (item.file) {
          setUploadStatusText(
            itemsToCreate.length > 1
              ? `Memproses berkas ${idx + 1} dari ${itemsToCreate.length}: ${item.file.name}`
              : `Memproses berkas: ${item.file.name}`
          );
          const processed = await readTaskFileAsDataUrl(item.file);
          fileName = item.file.name.slice(0, 175);
          fileType = processed.type.slice(0, 115);
          fileSize = processed.size;

          if (processed.dataUrl.length <= INLINE_DATA_URL_LIMIT) {
            fileDataUrl = processed.dataUrl;
          } else {
            chunks = splitDataUrlChunks(processed.dataUrl);
            if (chunks.length > 120) {
              setTaskMsg({
                type: 'err',
                text: `Ukuran file "${item.file.name}" setelah encoding melebihi batas penyimpanan.`,
              });
              setSubmitting(false);
              return;
            }
          }
        }

        const randSuffix = Math.random().toString(36).slice(2, 6);
        const submissionId = `task_${profile.uid}_${batchTimestamp}_${idx}_${randSuffix}`
          .replace(/[^a-zA-Z0-9_-]/g, '_')
          .slice(0, 128);

        try {
          await setDoc(doc(db, 'submissions', submissionId), {
            id: submissionId,
            uid: profile.uid,
            userName: profile.fullName,
            title: item.itemTitle,
            description: description.trim(),
            taskLink: item.link.slice(0, 500),
            fileName,
            fileType,
            fileSize,
            fileDataUrl,
            chunkCount: chunks.length,
            status: 'submitted',
            score: 0,
            adminFeedback: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          if (chunks.length > 0) {
            setUploadProgress(5);
            await uploadSubmissionChunks(submissionId, profile.uid, chunks, (pct) => {
              const overall = Math.round(((idx + pct / 100) / itemsToCreate.length) * 100);
              setUploadProgress(overall);
            });
          } else if (itemsToCreate.length > 1) {
            setUploadProgress(Math.round(((idx + 1) / itemsToCreate.length) * 100));
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `submissions/${submissionId}`);
        }
      }

      const xpEarnedTotal = 20 * itemsToCreate.length;
      try {
        await updateDoc(doc(db, 'users', profile.uid), {
          xp: increment(xpEarnedTotal),
          lastActiveAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${profile.uid}`);
      }

      try {
        await addDoc(collection(db, 'activityLogs'), {
          id: `log_${profile.uid}_${Date.now()}`,
          uid: profile.uid,
          userName: profile.fullName,
          event: 'task',
          detail:
            itemsToCreate.length > 1
              ? `Mengumpulkan ${itemsToCreate.length} tugas: ${baseTitle.slice(0, 100)}`
              : `Mengumpulkan tugas: ${baseTitle.slice(0, 120)}`,
          createdAt: serverTimestamp(),
        });
      } catch {
        // ignore log error
      }

      setTitle('');
      setDescription('');
      setTaskLinks(['']);
      setSelectedFiles([]);
      setUploadProgress(null);
      setUploadStatusText(null);
      setTaskMsg({
        type: 'ok',
        text:
          itemsToCreate.length > 1
            ? `${itemsToCreate.length} tugas berhasil dikirim sebagai item terpisah (+${xpEarnedTotal} XP)! Menunggu pemeriksaan PJ/Admin.`
            : 'Tugas berhasil dikirim (+20 XP)! Menunggu pemeriksaan dan penilaian PJ/Admin.',
      });
    } catch (err) {
      setTaskMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memproses file tugas.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadSubmission = async (item: TaskSubmission) => {
    setDownloadingId(item.id);
    setTaskMsg(null);
    try {
      await downloadTaskAttachment(item);
    } catch (err) {
      setTaskMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengunduh lampiran.',
      });
    } finally {
      setDownloadingId(null);
    }
  };

  const handleSaveAvatar = async (
    nextAvatar: AvatarConfig,
    nextUnlocked: string[],
    xpSpent: number
  ) => {
    try {
      await updateDoc(doc(db, 'users', profile.uid), {
        avatar: nextAvatar,
        unlockedFrames: nextUnlocked,
        xp: Math.max(0, profile.xp - xpSpent),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${profile.uid}`);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    const user = auth.currentUser;
    if (!user) return;
    if (newPw.length < 6) {
      setPwMsg({ type: 'err', text: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }
    if (newPw !== confirmPw) {
      setPwMsg({ type: 'err', text: 'Konfirmasi kata sandi baru tidak cocok.' });
      return;
    }

    setPwLoading(true);
    try {
      if (currentPw && user.email) {
        const cred = EmailAuthProvider.credential(user.email, currentPw);
        await reauthenticateWithCredential(user, cred);
      }
      await updatePassword(user, newPw);
      setCurrentPw('');
      setNewPw('');
      setConfirmPw('');
      setPwMsg({ type: 'ok', text: 'Kata sandi akun Anda berhasil diperbarui.' });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/requires-recent-login') {
        setPwMsg({
          type: 'err',
          text: 'Masukkan kata sandi lama Anda pada kolom Kata Sandi Saat Ini untuk verifikasi ulang.',
        });
      } else if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        setPwMsg({ type: 'err', text: 'Kata sandi saat ini tidak sesuai.' });
      } else {
        setPwMsg({
          type: 'err',
          text: 'Gagal mengganti kata sandi. Pastikan Anda login menggunakan Username & Password.',
        });
      }
    } finally {
      setPwLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[#FBCFE8] bg-white p-3">
        <button
          type="button"
          onClick={() => setSubTab('tasks')}
          className={`min-h-[42px] rounded-xl px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            subTab === 'tasks'
              ? 'bg-[#DB2777] text-white'
              : 'text-[#6B7280] hover:bg-[#FDF2F5] hover:text-[#1F2937]'
          }`}
        >
          Upload Tugas
        </button>
        <button
          type="button"
          onClick={() => setSubTab('avatar')}
          className={`min-h-[42px] rounded-xl px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            subTab === 'avatar'
              ? 'bg-[#DB2777] text-white'
              : 'text-[#6B7280] hover:bg-[#FDF2F5] hover:text-[#1F2937]'
          }`}
        >
          Skin Avatar Islami
        </button>
        <button
          type="button"
          onClick={() => setSubTab('security')}
          className={`min-h-[42px] rounded-xl px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            subTab === 'security'
              ? 'bg-[#DB2777] text-white'
              : 'text-[#6B7280] hover:bg-[#FDF2F5] hover:text-[#1F2937]'
          }`}
        >
          Profil &amp; Ganti Sandi
        </button>
      </div>

      {/* TAB 1: UPLOAD TUGAS */}
      {subTab === 'tasks' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={(e) => void handleSubmitTask(e)}
            className="rounded-3xl border border-[#FBCFE8] bg-white p-6 sm:p-7 lg:col-span-5 space-y-4"
          >
            <div>
              <p className="text-xs font-semibold text-[#DB2777]">Pengumpulan Tugas Halaqah</p>
              <h2 className="mt-1 text-lg font-bold text-[#1F2937]">Kirim Tugas Baru</h2>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1F2937]">Judul Tugas</label>
              <input
                type="text"
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Resume Kajian Bab Thaharah Pekan 3"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 px-3.5 text-sm outline-none focus:border-[#DB2777]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1F2937]">
                Deskripsi / Catatan
              </label>
              <textarea
                rows={4}
                maxLength={1400}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Tuliskan ringkasan singkat atau catatan untuk pembimbing..."
                className="mt-1.5 w-full rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 p-3.5 text-sm outline-none focus:border-[#DB2777]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-[#1F2937]">
                  Link Tugas (Google Drive / Canva / YouTube)
                </label>
                <button
                  type="button"
                  onClick={() => setTaskLinks((prev) => (prev.length < 5 ? [...prev, ''] : prev))}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#DB2777] hover:text-[#BE185D] cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  Tambah Link
                </button>
              </div>
              <div className="mt-1.5 space-y-2">
                {taskLinks.map((linkVal, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
                      <input
                        type="url"
                        maxLength={500}
                        value={linkVal}
                        onChange={(e) =>
                          setTaskLinks((prev) =>
                            prev.map((item, i) => (i === idx ? e.target.value : item))
                          )
                        }
                        placeholder="https://drive.google.com/... / canva.com/... / youtu.be/..."
                        className="h-11 w-full rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 pl-10 pr-3.5 text-sm outline-none focus:border-[#DB2777]"
                      />
                    </div>
                    {taskLinks.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setTaskLinks((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label="Hapus link"
                        className="flex h-11 w-10 shrink-0 items-center justify-center rounded-xl border border-[#FBCFE8] bg-white text-[#6B7280] hover:bg-[#FDF2F5] hover:text-[#BE185D] cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1F2937]">
                Unggah File Langsung (Bisa Pilih Banyak File · maks. 25 MB/file)
              </label>
              <label className="mt-1.5 flex min-h-[92px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-[#FBCFE8] bg-[#FDF2F5]/40 p-4 text-center hover:border-[#DB2777]">
                <Paperclip className="h-5 w-5 text-[#DB2777]" />
                <span className="text-xs font-semibold text-[#1F2937]">
                  {selectedFiles.length > 0
                    ? `${selectedFiles.length} file dipilih — klik untuk menambah file lain`
                    : 'Klik untuk memilih 1 atau banyak file tugas (opsional jika isi link)'}
                </span>
                <span className="text-[11px] text-[#6B7280]">
                  Mendukung PDF, DOCX, PPTX, TXT, ZIP, Gambar, Audio, Video (maks. 25 MB/file)
                </span>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.zip,image/*,video/*,audio/*"
                  onChange={(e) => {
                    handleAddFiles(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>

              {selectedFiles.length > 0 && (
                <div className="mt-2.5 space-y-1.5">
                  {selectedFiles.map((file, idx) => (
                    <div
                      key={`${file.name}_${file.size}_${file.lastModified}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/60 px-3 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[#DB2777]" />
                        <span className="truncate font-medium text-[#1F2937]">{file.name}</span>
                        <span className="shrink-0 font-mono-tabular text-[11px] text-[#6B7280]">
                          ({formatBytesLabel(file.size)})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedFiles((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Hapus ${file.name}`}
                        className="shrink-0 rounded-md p-1 text-[#6B7280] hover:bg-white hover:text-[#BE185D] cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {uploadProgress !== null && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-medium text-[#BE185D] tabular-nums">
                  <span className="truncate pr-2">
                    {uploadStatusText || 'Mengunggah berkas...'}
                  </span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#FDF2F5]">
                  <div
                    className="h-full rounded-full bg-[#DB2777] transition-all duration-200"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {taskMsg && (
              <p
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  taskMsg.type === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                {taskMsg.text}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#DB2777] px-5 text-sm font-semibold text-white hover:bg-[#BE185D] disabled:opacity-60 cursor-pointer"
            >
              <Send className="h-4 w-4" />
              {submitting
                ? 'Mengirim Tugas...'
                : selectedFiles.length > 1 || taskLinks.filter((l) => l.trim()).length > 1
                  ? `Kirim Semua Tugas (${Math.max(selectedFiles.length, taskLinks.filter((l) => l.trim()).length)} Item)`
                  : 'Kirim Tugas (+20 XP)'}
            </button>
          </form>

          {/* Submitted Tasks List */}
          <div className="rounded-3xl border border-[#FBCFE8] bg-white p-6 sm:p-7 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-[#1F2937]">Riwayat Tugas Pribadi</h2>
                <p className="text-xs text-[#6B7280]">
                  Setiap tugas tersimpan terpisah dan tidak saling menimpa.
                </p>
              </div>
              <span className="rounded-lg bg-[#FDF2F5] px-3 py-1 text-xs font-semibold text-[#BE185D] tabular-nums border border-[#FBCFE8]">
                Total {submissions.length} tugas
              </span>
            </div>

            {submissions.length === 0 ? (
              <div className="mt-6 rounded-2xl bg-[#FDF2F5] p-10 text-center text-sm text-[#6B7280]">
                Belum ada tugas yang dikumpulkan. Kirim tugas pertama Anda melalui formulir di samping.
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {submissions.map((item, index) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-[#FCE7F3] bg-[#FDF2F5]/30 p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-[#FCE7F3] px-2 py-0.5 font-mono-tabular text-[10px] font-bold text-[#BE185D]">
                            #{submissions.length - index}
                          </span>
                          <h3 className="text-sm font-bold text-[#1F2937]">{item.title}</h3>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6B7280]">
                          <span className="inline-flex items-center gap-1 font-mono-tabular">
                            <Calendar className="h-3.5 w-3.5 text-[#DB2777]" />
                            Dikirim: {formatSubmissionDate(item.createdAt)} WIB
                          </span>
                          <span>·</span>
                          <span>
                            {item.fileName
                              ? `File: ${item.fileName} (${formatBytesLabel(item.fileSize)})`
                              : 'Lampiran Link Eksternal'}
                          </span>
                          <span>·</span>
                          <strong
                            className={
                              item.status === 'reviewed'
                                ? 'text-emerald-700'
                                : item.status === 'revision'
                                  ? 'text-amber-700'
                                  : 'text-[#BE185D]'
                            }
                          >
                            {item.status === 'reviewed'
                              ? `Dinilai (${item.score}/100)`
                              : item.status === 'revision'
                                ? 'Perlu Revisi'
                                : 'Menunggu Review'}
                          </strong>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {item.taskLink && isSafeExternalUrl(item.taskLink) && (
                          <a
                            href={item.taskLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#FBCFE8] bg-white px-3 py-1.5 text-xs font-semibold text-[#DB2777] hover:bg-[#FDF2F5]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Buka Link
                          </a>
                        )}
                        {item.fileName && (
                          <button
                            type="button"
                            disabled={downloadingId === item.id}
                            onClick={() => void handleDownloadSubmission(item)}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#FBCFE8] bg-[#FCE7F3] px-3 py-1.5 text-xs font-semibold text-[#BE185D] hover:bg-[#FBCFE8] disabled:opacity-50 cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" />
                            {downloadingId === item.id ? 'Menyiapkan...' : 'Unduh File'}
                          </button>
                        )}
                      </div>
                    </div>

                    {item.description && (
                      <p className="rounded-xl bg-white/80 px-3 py-2 text-xs leading-relaxed text-[#4B5563] border border-[#FCE7F3]">
                        {item.description}
                      </p>
                    )}

                    {item.adminFeedback && (
                      <div className="rounded-xl bg-[#FCE7F3]/60 px-3.5 py-2.5 text-xs text-[#1F2937]">
                        <span className="font-semibold text-[#BE185D]">Catatan Admin: </span>
                        {item.adminFeedback}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: AVATAR CUSTOMIZER */}
      {subTab === 'avatar' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#FBCFE8] bg-white p-5">
            <div className="flex items-center gap-2 text-[#BE185D]">
              <Sparkles className="h-4 w-4" />
              <h2 className="text-base font-bold text-[#1F2937]">
                Kustomisasi Skin Avatar Islami
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#6B7280]">
              Pilih gaya ikhwan/akhwat, warna hijab atau peci, gamis/koko, kacamata, dan buka
              bingkai eksklusif menggunakan XP dari mutabaah dan arena game.
            </p>
          </div>
          <AvatarCustomizer profile={profile} onSave={handleSaveAvatar} />
        </div>
      )}

      {/* TAB 3: PROFIL & GANTI PASSWORD */}
      {subTab === 'security' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-[#FBCFE8] bg-white p-6 sm:p-7 space-y-4">
            <div className="flex items-center gap-2.5">
              <UserCog className="h-5 w-5 text-[#DB2777]" />
              <h2 className="text-lg font-bold text-[#1F2937]">Informasi Akun</h2>
            </div>
            <dl className="divide-y divide-[#FCE7F3] text-sm">
              <div className="flex justify-between py-3">
                <dt className="text-[#6B7280]">Nama Lengkap</dt>
                <dd className="font-semibold text-[#1F2937]">{profile.fullName}</dd>
              </div>
              <div className="flex justify-between py-3">
                <dt className="text-[#6B7280]">Username</dt>
                <dd className="font-mono-tabular font-semibold text-[#1F2937]">
                  @{profile.username}
                </dd>
              </div>
              <div className="flex justify-between py-3">
                <dt className="text-[#6B7280]">Peran</dt>
                <dd className="font-semibold text-[#BE185D]">
                  {profile.role === 'admin' ? 'Admin / PJ Halaqah' : 'Peserta (Mentee)'}
                </dd>
              </div>
              <div className="flex justify-between py-3">
                <dt className="text-[#6B7280]">Total XP &amp; Level</dt>
                <dd className="font-mono-tabular font-semibold text-[#1F2937]">
                  Level {profile.level} · {profile.xp} XP
                </dd>
              </div>
            </dl>
            <div className="rounded-xl bg-[#FDF2F5] p-4 text-xs text-[#6B7280]">
              <FileText className="mb-1 h-4 w-4 text-[#DB2777]" />
              Koleksi Lencana: {profile.badges.length > 0 ? profile.badges.join(', ') : 'Belum ada lencana. Selesaikan mutabaah 7 hari atau taklukkan Game Fiqh!'}
            </div>
          </div>

          <form
            onSubmit={(e) => void handleChangePassword(e)}
            className="rounded-3xl border border-[#FBCFE8] bg-white p-6 sm:p-7 space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <KeyRound className="h-5 w-5 text-[#DB2777]" />
              <h2 className="text-lg font-bold text-[#1F2937]">Ganti Kata Sandi Pribadi</h2>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1F2937]">
                Kata Sandi Saat Ini
              </label>
              <input
                type="password"
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                placeholder="Masukkan kata sandi lama"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 px-3.5 text-sm outline-none focus:border-[#DB2777]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1F2937]">
                Kata Sandi Baru (min. 6 karakter)
              </label>
              <input
                type="password"
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                placeholder="Kata sandi baru"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 px-3.5 text-sm outline-none focus:border-[#DB2777]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1F2937]">
                Ulangi Kata Sandi Baru
              </label>
              <input
                type="password"
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                placeholder="Konfirmasi kata sandi baru"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/50 px-3.5 text-sm outline-none focus:border-[#DB2777]"
              />
            </div>

            {pwMsg && (
              <p
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  pwMsg.type === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                {pwMsg.text}
              </p>
            )}

            <button
              type="submit"
              disabled={pwLoading}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#DB2777] px-5 text-sm font-semibold text-white hover:bg-[#BE185D] disabled:opacity-60 cursor-pointer"
            >
              {pwLoading ? 'Menyimpan...' : 'Perbarui Kata Sandi'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
