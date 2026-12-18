import React, { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  increment,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  Copy,
  Gamepad2,
  MapPin,
  RotateCcw,
  Send,
  Sparkles,
  Trophy,
  Wand2,
  XCircle,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BUILTIN_FIQH_GAME,
  calculateLevel,
  CustomGame,
  evaluateGameFeedback,
  GameProposal,
  GameScore,
  GameStage,
  UserProfile,
} from '../types';
import { IslamicAvatar } from './IslamicAvatar';

const POS_MARKERS = [
  { x: '18%', y: '75%', label: 'Pos 1 · Sumber Air' },
  { x: '40%', y: '38%', label: 'Pos 2 · Tempat Wudhu' },
  { x: '66%', y: '62%', label: 'Pos 3 · Shaf Sholat' },
  { x: '80%', y: '28%', label: 'Pos 4 · Imam & Makmum' },
];

export const GameArenaView: React.FC<{
  profile: UserProfile;
  myScores: GameScore[];
}> = ({ profile, myScores }) => {
  const [customGames, setCustomGames] = useState<CustomGame[]>([]);
  const [activeGame, setActiveGame] = useState<
    (Omit<CustomGame, 'createdAt' | 'createdBy'> & { isOfficial?: boolean }) | null
  >(null);

  const [stageIndex, setStageIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [sequenceOrder, setSequenceOrder] = useState<number[]>([]);
  const [answered, setAnswered] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [finished, setFinished] = useState(false);
  const [savingScore, setSavingScore] = useState(false);

  // Ruang Prompt & Ajukan Game Baru (Admin & Peserta)
  const [proposals, setProposals] = useState<GameProposal[]>([]);
  const [topicInput, setTopicInput] = useState('Kuis Adab Menuntut Ilmu & Sirah');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [rawJsonInput, setRawJsonInput] = useState('');
  const [submittingGame, setSubmittingGame] = useState(false);
  const [promptMsg, setPromptMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const q = query(
      collection(db, 'games'),
      where('isPublished', '==', true)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as CustomGame)
          .sort((a, b) => {
            const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
            const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
            return tb - ta;
          });
        setCustomGames(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'games')
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    const q =
      profile.role === 'admin'
        ? query(collection(db, 'gameProposals'))
        : query(collection(db, 'gameProposals'), where('uid', '==', profile.uid));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as GameProposal)
          .sort((a, b) => {
            const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
            const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
            return tb - ta;
          });
        setProposals(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'gameProposals')
    );
    return () => unsub();
  }, [profile.uid, profile.role]);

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
Buat minimal 4 stages (campuran case_study dan sequence).`;

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(generatedPrompt);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2500);
    } catch {
      // ignore clipboard blocked
    }
  };

  const handleSubmitPromptGame = async (e: React.FormEvent) => {
    e.preventDefault();
    setPromptMsg(null);
    if (!rawJsonInput.trim()) {
      setPromptMsg({ type: 'err', text: 'Tempelkan kode JSON game terlebih dahulu.' });
      return;
    }

    setSubmittingGame(true);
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
        setPromptMsg({
          type: 'err',
          text: 'Format JSON belum lengkap. Pastikan terdapat field "title" dan array "stages".',
        });
        setSubmittingGame(false);
        return;
      }

      const cleanTitle = String(parsed.title).trim().slice(0, 115);
      const cleanTopic = String(parsed.topic || topicInput || 'Kajian Islami').trim().slice(0, 115);
      const cleanDesc = String(parsed.description || 'Game kuis kajian Islami').trim().slice(0, 580);
      const cleanXp = Math.max(10, Math.min(500, Number(parsed.xpReward) || 100));
      const cleanStages = parsed.stages.slice(0, 25) as GameStage[];

      if (profile.role === 'admin') {
        const gameId = `game_${Date.now()}`;
        await setDoc(doc(db, 'games', gameId), {
          id: gameId,
          title: cleanTitle,
          topic: cleanTopic,
          description: cleanDesc,
          xpReward: cleanXp,
          isPublished: true,
          stages: cleanStages,
          createdBy: profile.uid,
          createdAt: serverTimestamp(),
        });
        setRawJsonInput('');
        setPromptMsg({
          type: 'ok',
          text: `Game "${cleanTitle}" langsung dipublikasikan ke Arena Game seluruh peserta!`,
        });
      } else {
        const proposalId = `prop_${profile.uid}_${Date.now()}`.replace(/[^a-zA-Z0-9_-]/g, '_');
        await setDoc(doc(db, 'gameProposals', proposalId), {
          id: proposalId,
          uid: profile.uid,
          userName: profile.fullName,
          title: cleanTitle,
          topic: cleanTopic,
          description: cleanDesc,
          xpReward: cleanXp,
          stages: cleanStages,
          status: 'pending',
          adminNote: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setRawJsonInput('');
        setPromptMsg({
          type: 'ok',
          text: `Usulan game "${cleanTitle}" berhasil diajukan! Menunggu persetujuan Admin/PJ untuk tayang ke semua peserta.`,
        });
      }
    } catch (err) {
      setPromptMsg({
        type: 'err',
        text: err instanceof Error ? `JSON error: ${err.message}` : 'Gagal memproses JSON game.',
      });
    } finally {
      setSubmittingGame(false);
    }
  };

  const handleApproveProposal = async (prop: GameProposal) => {
    setPromptMsg(null);
    const gameId = `game_${Date.now()}`;
    const batch = writeBatch(db);
    batch.set(doc(db, 'games', gameId), {
      id: gameId,
      title: prop.title.slice(0, 120),
      topic: prop.topic.slice(0, 120),
      description: prop.description.slice(0, 600),
      xpReward: Math.max(10, Math.min(500, prop.xpReward)),
      isPublished: true,
      stages: prop.stages.slice(0, 30),
      createdBy: profile.uid,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'gameProposals', prop.id), {
      status: 'approved',
      adminNote: 'Disetujui & dipublikasikan ke Arena Game',
      updatedAt: serverTimestamp(),
    });
    try {
      await batch.commit();
      setPromptMsg({
        type: 'ok',
        text: `Usulan "${prop.title}" oleh ${prop.userName} resmi disetujui dan tayang di Arena Game!`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `gameProposals/${prop.id}`);
    }
  };

  const handleRejectProposal = async (prop: GameProposal) => {
    setPromptMsg(null);
    try {
      await updateDoc(doc(db, 'gameProposals', prop.id), {
        status: 'rejected',
        adminNote: 'Perlu penyesuaian materi oleh pengusul',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `gameProposals/${prop.id}`);
    }
  };

  const allGames = [
    { ...BUILTIN_FIQH_GAME, isOfficial: true },
    ...customGames.map((g) => ({ ...g, isOfficial: false })),
  ];

  const startGame = (
    game: Omit<CustomGame, 'createdAt' | 'createdBy'> & { isOfficial?: boolean }
  ) => {
    setActiveGame(game);
    setStageIndex(0);
    setSelectedOption(null);
    setSequenceOrder([]);
    setAnswered(false);
    setIsCorrect(false);
    setCorrectCount(0);
    setFinished(false);
  };

  const currentStage: GameStage | undefined = activeGame?.stages[stageIndex];

  const handleCheckAnswer = () => {
    if (!currentStage || answered) return;
    let right = false;
    if (currentStage.type === 'sequence' && Array.isArray(currentStage.correctAnswer)) {
      right =
        sequenceOrder.length === currentStage.correctAnswer.length &&
        sequenceOrder.every((val, idx) => val === (currentStage.correctAnswer as number[])[idx]);
    } else {
      right = selectedOption === currentStage.correctAnswer;
    }

    setAnswered(true);
    setIsCorrect(right);
    if (right) setCorrectCount((c) => c + 1);
  };

  const handleNextStage = async () => {
    if (!activeGame) return;
    if (stageIndex + 1 < activeGame.stages.length) {
      setStageIndex((i) => i + 1);
      setSelectedOption(null);
      setSequenceOrder([]);
      setAnswered(false);
      setIsCorrect(false);
      return;
    }

    // Finish Game & Record Score
    setFinished(true);
    const totalStages = Math.max(1, activeGame.stages.length);
    const finalScore = Math.round((correctCount / totalStages) * 100);
    const earnedXp = Math.max(10, Math.round((finalScore / 100) * activeGame.xpReward));
    const evalRes = evaluateGameFeedback(finalScore);

    setSavingScore(true);
    try {
      const scoreId = `score_${profile.uid}_${Date.now()}`.replace(/[^a-zA-Z0-9_-]/g, '_');
      try {
        await addDoc(collection(db, 'gameScores'), {
          id: scoreId,
          uid: profile.uid,
          userName: profile.fullName,
          gameId: activeGame.id,
          gameTitle: activeGame.title,
          score: finalScore,
          xpEarned: earnedXp,
          feedbackTier: evalRes.tier,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'gameScores');
      }

      const nextXp = profile.xp + earnedXp;
      const nextBadges = [...profile.badges];
      if (finalScore >= 85 && !nextBadges.includes('Ahli Fiqh Quest')) {
        nextBadges.push('Ahli Fiqh Quest');
      }

      try {
        await updateDoc(doc(db, 'users', profile.uid), {
          xp: increment(earnedXp),
          level: calculateLevel(nextXp),
          badges: nextBadges,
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
          event: 'game',
          detail: `Menyelesaikan "${activeGame.title}" dengan skor ${finalScore}`,
          createdAt: serverTimestamp(),
        });
      } catch {
        // non-blocking
      }
    } finally {
      setSavingScore(false);
    }
  };

  if (activeGame) {
    const totalStages = activeGame.stages.length;
    const finalScore = Math.round((correctCount / Math.max(1, totalStages)) * 100);
    const earnedXp = Math.max(10, Math.round((finalScore / 100) * activeGame.xpReward));
    const evalResult = evaluateGameFeedback(finalScore);
    const mapPosIdx = Math.min(
      POS_MARKERS.length - 1,
      Math.floor((stageIndex / Math.max(1, totalStages)) * POS_MARKERS.length)
    );
    const activeMarker = POS_MARKERS[mapPosIdx];

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FBCFE8] bg-white px-5 py-4">
          <div>
            <p className="text-xs font-semibold text-[#DB2777]">{activeGame.topic}</p>
            <h2 className="text-lg font-bold text-[#1F2937]">{activeGame.title}</h2>
          </div>
          <button
            type="button"
            onClick={() => setActiveGame(null)}
            className="min-h-[40px] rounded-xl border border-[#FBCFE8] bg-[#FDF2F5] px-4 text-xs font-semibold text-[#BE185D] hover:bg-[#FCE7F3] cursor-pointer"
          >
            Kembali ke Daftar Game
          </button>
        </div>

        {/* Visual Map Journey with Moving Avatar Token */}
        <div className="relative overflow-hidden rounded-3xl border border-[#FBCFE8] bg-white">
          <img
            src="/src/assets/images/fiqh_quest_map_1796373116829.jpg"
            alt="Peta Perjalanan Menuju Masjid"
            referrerPolicy="no-referrer"
            className="h-52 w-full object-cover sm:h-64"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1F2937]/70 via-transparent to-transparent" />

          {/* Moving Participant Avatar Token */}
          <div
            className="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-500"
            style={{ left: activeMarker.x, top: activeMarker.y }}
          >
            <div className="rounded-full bg-white p-1 shadow-lg ring-2 ring-[#DB2777]">
              <IslamicAvatar avatar={profile.avatar} size="sm" />
            </div>
          </div>

          <div className="absolute bottom-3 left-4 right-4 flex flex-wrap items-center justify-between gap-2 text-white">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
              <MapPin className="h-4 w-4 text-[#FBCFE8]" />
              {finished ? 'Garis Akhir · Masjid Tercapai!' : activeMarker.label}
            </span>
            <span className="font-mono-tabular text-xs font-semibold">
              Tantangan {Math.min(stageIndex + 1, totalStages)}/{totalStages}
            </span>
          </div>
        </div>

        {finished ? (
          <div className="rounded-3xl border border-[#FBCFE8] bg-white p-7 sm:p-9 text-center space-y-5">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FCE7F3] text-[#BE185D]">
              <Trophy className="h-8 w-8" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#DB2777]">Quest Selesai</p>
              <h3 className="mt-1 font-mono-tabular text-4xl font-bold text-[#1F2937]">
                Skor {finalScore} / 100
              </h3>
              <p className="mt-1 text-sm font-semibold text-emerald-700 tabular-nums">
                +{earnedXp} XP diperoleh {savingScore ? '(menyimpan...)' : ''}
              </p>
            </div>

            <div
              className={`mx-auto max-w-2xl rounded-2xl border p-5 text-sm leading-relaxed ${
                evalResult.tier === 'high'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : evalResult.tier === 'medium'
                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                    : 'border-[#FBCFE8] bg-[#FCE7F3]/75 text-[#BE185D]'
              }`}
            >
              {evalResult.message}
            </div>

            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => startGame(activeGame)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#DB2777] px-6 text-sm font-semibold text-white hover:bg-[#BE185D] cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                Mainkan Ulang
              </button>
              <button
                type="button"
                onClick={() => setActiveGame(null)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#FBCFE8] bg-white px-6 text-sm font-semibold text-[#BE185D] hover:bg-[#FDF2F5] cursor-pointer"
              >
                Pilih Game Lain
              </button>
            </div>
          </div>
        ) : (
          currentStage && (
            <div className="rounded-3xl border border-[#FBCFE8] bg-white p-6 sm:p-8 space-y-5">
              <div>
                <p className="text-xs font-semibold text-[#DB2777]">{currentStage.posTitle}</p>
                <h3 className="mt-1.5 text-lg font-bold leading-snug text-[#1F2937]">
                  {currentStage.prompt}
                </h3>
              </div>

              {currentStage.type === 'sequence' ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-[#6B7280]">
                    <span>Klik pilihan secara berurutan dari langkah 1 ke {currentStage.options.length}</span>
                    {!answered && sequenceOrder.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSequenceOrder([])}
                        className="font-semibold text-[#DB2777] underline cursor-pointer"
                      >
                        Ulangi Urutan
                      </button>
                    )}
                  </div>
                  <div className="space-y-2.5">
                    {currentStage.options.map((opt, idx) => {
                      const orderPos = sequenceOrder.indexOf(idx);
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={answered}
                          onClick={() => {
                            if (orderPos === -1) {
                              setSequenceOrder((prev) => [...prev, idx]);
                            } else {
                              setSequenceOrder((prev) => prev.filter((item) => item !== idx));
                            }
                          }}
                          className={`flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors cursor-pointer ${
                            orderPos !== -1
                              ? 'border-[#DB2777] bg-[#FCE7F3]/75 font-medium text-[#1F2937]'
                              : 'border-[#FBCFE8] bg-[#FDF2F5]/40 text-[#1F2937] hover:bg-[#FDF2F5]'
                          }`}
                        >
                          <span>{opt}</span>
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white font-mono-tabular text-xs font-bold text-[#BE185D] border border-[#FBCFE8]">
                            {orderPos !== -1 ? orderPos + 1 : '—'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {currentStage.options.map((opt, idx) => {
                    const isPicked = selectedOption === idx;
                    const isRightOpt = idx === currentStage.correctAnswer;
                    let styleClass =
                      'border-[#FBCFE8] bg-[#FDF2F5]/40 text-[#1F2937] hover:bg-[#FCE7F3]/40';
                    if (answered) {
                      if (isRightOpt) {
                        styleClass = 'border-emerald-400 bg-emerald-50 text-emerald-950 font-semibold';
                      } else if (isPicked) {
                        styleClass = 'border-rose-400 bg-rose-50 text-rose-900';
                      }
                    } else if (isPicked) {
                      styleClass = 'border-[#DB2777] bg-[#FCE7F3]/80 font-semibold text-[#1F2937]';
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={answered}
                        onClick={() => setSelectedOption(idx)}
                        className={`flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors cursor-pointer ${styleClass}`}
                      >
                        <span>{opt}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {answered && (
                <div
                  className={`flex items-start gap-3 rounded-2xl border p-4 text-sm ${
                    isCorrect
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-rose-200 bg-rose-50 text-rose-900'
                  }`}
                >
                  {isCorrect ? (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  ) : (
                    <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                  )}
                  <div>
                    <p className="font-bold">
                      {isCorrect ? 'Tepat sekali!' : 'Kurang tepat, simak penjelasannya:'}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed">{currentStage.explanation}</p>
                  </div>
                </div>
              )}

              <div className="flex justify-end pt-2">
                {!answered ? (
                  <button
                    type="button"
                    disabled={
                      currentStage.type === 'sequence'
                        ? sequenceOrder.length !== currentStage.options.length
                        : selectedOption === null
                    }
                    onClick={handleCheckAnswer}
                    className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#DB2777] px-6 text-sm font-semibold text-white hover:bg-[#BE185D] disabled:opacity-50 cursor-pointer"
                  >
                    Periksa Jawaban
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleNextStage()}
                    className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#BE185D] px-6 text-sm font-semibold text-white hover:bg-[#9D174D] cursor-pointer"
                  >
                    {stageIndex + 1 < totalStages ? 'Lanjut Pos Berikutnya' : 'Lihat Hasil Akhir'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          )
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="rounded-3xl border border-[#FBCFE8] bg-white p-6 sm:p-8">
        <p className="text-xs font-semibold text-[#DB2777]">Arena Edukasi &amp; Gamifikasi</p>
        <h1 className="mt-1 text-2xl font-bold text-[#1F2937]">Arena Game Islami</h1>
        <p className="mt-1 text-sm text-[#6B7280]">
          Uji pemahaman fiqh dan materi kajian untuk meraih XP serta membuka bingkai avatar eksklusif.
        </p>

        <div className="mt-6 grid gap-5 md:grid-cols-2">
          {allGames.map((game) => (
            <div
              key={game.id}
              className="flex flex-col justify-between rounded-2xl border border-[#FBCFE8] bg-[#FDF2F5]/55 p-6"
            >
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#DB2777]">{game.topic}</span>
                  <span className="font-mono-tabular font-semibold text-[#BE185D]">
                    +{game.xpReward} XP · {game.stages.length} Tantangan
                  </span>
                </div>
                <h2 className="mt-2 text-lg font-bold text-[#1F2937]">{game.title}</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[#6B7280]">{game.description}</p>
              </div>

              <button
                type="button"
                onClick={() => startGame(game)}
                className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#DB2777] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#BE185D] cursor-pointer"
              >
                <Gamepad2 className="h-4 w-4" />
                Mulai Petualangan
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Ruang Prompt & Ajukan Game Baru (Untuk Admin & Peserta) */}
      <div className="rounded-3xl border border-[#FBCFE8] bg-white p-6 sm:p-8 space-y-6">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#DB2777]">
            <Wand2 className="h-4 w-4" />
            Kolaborasi Konten Edukasi · Admin &amp; Peserta
          </p>
          <h2 className="mt-1 text-xl font-bold text-[#1F2937]">
            Ruang Prompt &amp; Ajukan Game Baru
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#6B7280]">
            {profile.role === 'admin'
              ? 'Buat prompt game Islami lalu tempel JSON di sini untuk langsung mempublikasikan game baru ke Arena Game.'
              : 'Buat prompt game Islami, salin ke AI favoritmu, lalu tempel JSON hasilnya untuk mengajukan game baru ke Admin/PJ.'}
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Kolom 1: Generator Prompt */}
          <div className="rounded-2xl border border-[#FBCFE8] bg-[#FDF2F5]/60 p-5 space-y-3.5">
            <h3 className="text-sm font-bold text-[#1F2937]">
              1. Template Prompt Generator (Gratis Tanpa API)
            </h3>
            <div>
              <label className="block text-xs font-semibold text-[#1F2937]">Topik Game Baru</label>
              <input
                type="text"
                value={topicInput}
                onChange={(e) => setTopicInput(e.target.value)}
                placeholder="Contoh: Kuis Tajwid atau Sirah Sahabat"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#FBCFE8] bg-white px-3.5 text-sm outline-none focus:border-[#DB2777]"
              />
            </div>

            <pre className="max-h-56 overflow-auto rounded-xl border border-[#FBCFE8] bg-white p-3.5 font-mono text-[11px] leading-relaxed text-[#1F2937]">
              {generatedPrompt}
            </pre>

            <button
              type="button"
              onClick={() => void handleCopyPrompt()}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#FBCFE8] bg-[#FCE7F3] px-4 text-xs font-semibold text-[#BE185D] hover:bg-[#FBCFE8]/60 cursor-pointer"
            >
              {copiedPrompt ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copiedPrompt ? 'Prompt Berhasil Disalin!' : 'Salin Prompt Siap Pakai'}
            </button>
          </div>

          {/* Kolom 2: Submit / Publish JSON */}
          <form
            onSubmit={(e) => void handleSubmitPromptGame(e)}
            className="rounded-2xl border border-[#FBCFE8] bg-[#FDF2F5]/60 p-5 space-y-3.5"
          >
            <h3 className="text-sm font-bold text-[#1F2937]">
              {profile.role === 'admin'
                ? '2. Tempel JSON & Publish Langsung'
                : '2. Tempel JSON & Ajukan ke Admin'}
            </h3>
            <textarea
              rows={9}
              value={rawJsonInput}
              onChange={(e) => setRawJsonInput(e.target.value)}
              placeholder='Tempel objek JSON hasil prompt di sini: { "title": "...", "stages": [...] }'
              className="w-full rounded-xl border border-[#FBCFE8] bg-white p-3.5 font-mono text-xs outline-none focus:border-[#DB2777]"
            />

            {promptMsg && (
              <p
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  promptMsg.type === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                {promptMsg.text}
              </p>
            )}

            <button
              type="submit"
              disabled={submittingGame}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#DB2777] px-5 text-sm font-semibold text-white hover:bg-[#BE185D] disabled:opacity-60 cursor-pointer"
            >
              <Send className="h-4 w-4" />
              {submittingGame
                ? 'Memproses...'
                : profile.role === 'admin'
                  ? 'Publish Game ke Arena'
                  : 'Ajukan Game Baru'}
            </button>
          </form>
        </div>

        {/* Proposals Queue / User Submissions */}
        {proposals.length > 0 && (
          <div className="border-t border-[#FCE7F3] pt-5 space-y-3">
            <h3 className="text-sm font-bold text-[#1F2937]">
              {profile.role === 'admin'
                ? 'Usulan Game Masuk dari Peserta'
                : 'Daftar Pengajuan Game Saya'}
            </h3>
            <div className="divide-y divide-[#FCE7F3]">
              {proposals.map((prop) => (
                <div
                  key={prop.id}
                  className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-bold text-[#1F2937]">
                      {prop.title}{' '}
                      <span className="text-xs font-normal text-[#6B7280]">
                        · {prop.topic} · {prop.stages.length} tantangan
                        {profile.role === 'admin' ? ` · Pengusul: ${prop.userName}` : ''}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs">
                      Status:{' '}
                      <strong
                        className={
                          prop.status === 'approved'
                            ? 'text-emerald-700'
                            : prop.status === 'rejected'
                              ? 'text-rose-700'
                              : 'text-[#BE185D]'
                        }
                      >
                        {prop.status === 'approved'
                          ? 'Disetujui & Tayang'
                          : prop.status === 'rejected'
                            ? 'Ditolak'
                            : 'Menunggu Review Admin'}
                      </strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        startGame({
                          id: prop.id,
                          title: prop.title,
                          topic: prop.topic,
                          description: prop.description,
                          xpReward: prop.xpReward,
                          isPublished: false,
                          stages: prop.stages,
                        })
                      }
                      className="min-h-[36px] rounded-lg border border-[#FBCFE8] bg-[#FDF2F5] px-3 text-xs font-semibold text-[#BE185D] hover:bg-[#FCE7F3] cursor-pointer"
                    >
                      Uji Coba
                    </button>

                    {profile.role === 'admin' && prop.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleApproveProposal(prop)}
                          className="min-h-[36px] rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                        >
                          Setujui &amp; Publish
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRejectProposal(prop)}
                          className="min-h-[36px] rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-800 hover:bg-rose-100 cursor-pointer"
                        >
                          Tolak
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Personal Game Score History */}
      <div className="rounded-3xl border border-[#FBCFE8] bg-white p-6 sm:p-8">
        <div className="flex items-center gap-2">
          <Award className="h-5 w-5 text-[#DB2777]" />
          <h2 className="text-lg font-bold text-[#1F2937]">Riwayat Skor Permainan Saya</h2>
        </div>

        {myScores.length === 0 ? (
          <p className="mt-4 text-sm text-[#6B7280]">
            Belum ada riwayat skor. Mainkan Petualangan Fiqh Wudhu &amp; Sholat untuk mencatat skor pertama!
          </p>
        ) : (
          <div className="mt-4 divide-y divide-[#FCE7F3]">
            {myScores.map((sc) => (
              <div
                key={sc.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3.5 text-sm"
              >
                <div>
                  <p className="font-bold text-[#1F2937]">{sc.gameTitle}</p>
                  <p className="text-xs text-[#6B7280]">
                    Kategori:{' '}
                    {sc.feedbackTier === 'high'
                      ? 'Mumtaz (Tinggi)'
                      : sc.feedbackTier === 'medium'
                        ? 'Baik (Menengah)'
                        : 'Perlu Murojaah'}
                  </p>
                </div>
                <div className="flex items-center gap-4 font-mono-tabular">
                  <span className="font-bold text-[#1F2937]">{sc.score}/100</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#BE185D]">
                    <Sparkles className="h-3.5 w-3.5" />+{sc.xpEarned} XP
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
