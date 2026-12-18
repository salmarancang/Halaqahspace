import React, { useState } from 'react';
import { Check, Lock, Sparkles } from 'lucide-react';
import {
  AVATAR_FRAMES,
  AvatarConfig,
  HEAD_COLOR_PALETTE,
  OUTFIT_COLOR_PALETTE,
  UserProfile,
} from '../types';

export const IslamicAvatar: React.FC<{
  avatar: AvatarConfig;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}> = ({ avatar, size = 'md' }) => {
  const frame = AVATAR_FRAMES.find((f) => f.id === avatar.frameId) || AVATAR_FRAMES[0];

  const dimClass =
    size === 'sm'
      ? 'h-10 w-10'
      : size === 'md'
        ? 'h-14 w-14'
        : size === 'lg'
          ? 'h-20 w-20'
          : 'h-32 w-32';

  const ringThickness = size === 'sm' ? 'ring-2' : size === 'xl' ? 'ring-4' : 'ring-[3px]';

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#FDF2F5] ${dimClass} ${ringThickness} ${frame.ringClass}`}
      aria-label={`Avatar ${avatar.gender}`}
    >
      <svg viewBox="0 0 120 120" className="h-full w-full">
        <defs>
          <radialGradient id={`bg-${avatar.frameId}`} cx="50%" cy="35%" r="70%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#FCE7F3" />
          </radialGradient>
        </defs>
        <rect width="120" height="120" fill={`url(#bg-${avatar.frameId})`} />

        {/* Subtle geometric halo for unlocked higher frames */}
        {avatar.frameId !== 'classic_rose' && (
          <g opacity="0.22" stroke={frame.accentHex} strokeWidth="1.4" fill="none">
            <rect x="20" y="20" width="80" height="80" rx="8" />
            <rect x="20" y="20" width="80" height="80" rx="8" transform="rotate(45 60 60)" />
          </g>
        )}

        {avatar.gender === 'akhwat' ? (
          <g>
            {/* Outer Hijab Drape */}
            <path
              d="M27 118 C27 72, 34 32, 60 32 C86 32, 93 72, 93 118 Z"
              fill={avatar.headColor}
            />
            {/* Gamis Shoulders */}
            <path
              d="M22 120 C24 94, 40 88, 60 88 C80 88, 96 94, 98 120 Z"
              fill={avatar.outfitColor}
            />
            {/* Hijab Front Layer */}
            <path
              d="M34 62 C34 36, 44 26, 60 26 C76 26, 86 36, 86 62 C86 80, 74 95, 60 95 C46 95, 34 80, 34 62 Z"
              fill={avatar.headColor}
            />
            {/* Face */}
            <ellipse cx="60" cy="56" rx="18" ry="20" fill="#FDE2C8" />
            {/* Inner Ciput */}
            <path
              d="M42 48 C44 37, 76 37, 78 48 C72 43, 48 43, 42 48 Z"
              fill="#FFFFFF"
              opacity="0.7"
            />
            {/* Eyes & Warm Smile */}
            <circle cx="53" cy="55" r="2.2" fill="#1F2937" />
            <circle cx="67" cy="55" r="2.2" fill="#1F2937" />
            <circle cx="48" cy="61" r="2.6" fill="#F472B6" opacity="0.35" />
            <circle cx="72" cy="61" r="2.6" fill="#F472B6" opacity="0.35" />
            <path
              d="M55 64 Q60 68 65 64"
              fill="none"
              stroke="#9D174D"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </g>
        ) : (
          <g>
            {/* Koko Body */}
            <path
              d="M22 120 C25 90, 40 84, 60 84 C80 84, 95 90, 98 120 Z"
              fill={avatar.outfitColor}
            />
            {/* Koko Collar Placket */}
            <path d="M53 84 L67 84 L64 106 L56 106 Z" fill="#FFFFFF" opacity="0.55" />
            <rect x="50" y="80" width="20" height="7" rx="3" fill={avatar.outfitColor} stroke="#FFFFFF" strokeWidth="1" />
            {/* Neck */}
            <rect x="54" y="72" width="12" height="12" rx="4" fill="#F6D2B2" />
            {/* Hair / Sides */}
            <path
              d="M40 52 C40 36, 80 36, 80 52 L80 58 L40 58 Z"
              fill="#1F2937"
            />
            {/* Face */}
            <ellipse cx="60" cy="56" rx="18" ry="20" fill="#FDE2C8" />
            {/* Peci / Kopiah */}
            <path
              d="M41 44 C41 31, 79 31, 79 44 L80 48 C68 45, 52 45, 40 48 Z"
              fill={avatar.headColor}
            />
            {/* Peci Trim */}
            <path d="M41 45 Q60 42 79 45" fill="none" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1.5" />
            {/* Eyes & Smile */}
            <circle cx="53" cy="56" r="2.2" fill="#1F2937" />
            <circle cx="67" cy="56" r="2.2" fill="#1F2937" />
            <path
              d="M55 65 Q60 69 65 65"
              fill="none"
              stroke="#78350F"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </g>
        )}

        {/* Optional Glasses */}
        {avatar.glasses && (
          <g stroke="#374151" strokeWidth="1.6" fill="#FFFFFF" fillOpacity="0.18">
            <rect x="46" y="50" width="11" height="9" rx="3" />
            <rect x="63" y="50" width="11" height="9" rx="3" />
            <line x1="57" y1="54" x2="63" y2="54" />
          </g>
        )}
      </svg>
    </div>
  );
};

export const AvatarCustomizer: React.FC<{
  profile: UserProfile;
  onSave: (nextAvatar: AvatarConfig, nextUnlocked: string[], xpSpent: number) => Promise<void>;
}> = ({ profile, onSave }) => {
  const [draft, setDraft] = useState<AvatarConfig>(profile.avatar);
  const [unlocked, setUnlocked] = useState<string[]>(profile.unlockedFrames);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const pendingUnlockCost = AVATAR_FRAMES.reduce((acc, frame) => {
    if (!profile.unlockedFrames.includes(frame.id) && unlocked.includes(frame.id)) {
      return acc + frame.xpCost;
    }
    return acc;
  }, 0);

  const availableXp = profile.xp - pendingUnlockCost;

  const handleSelectFrame = (frameId: string, xpCost: number) => {
    setNotice(null);
    if (unlocked.includes(frameId)) {
      setDraft({ ...draft, frameId });
      return;
    }
    if (availableXp < xpCost) {
      setNotice(`XP belum cukup. Butuh ${xpCost} XP untuk membuka bingkai ini.`);
      return;
    }
    setUnlocked([...unlocked, frameId]);
    setDraft({ ...draft, frameId });
  };

  const handleSave = async () => {
    setSaving(true);
    setNotice(null);
    try {
      await onSave(draft, unlocked, pendingUnlockCost);
      setNotice('Tampilan avatar berhasil disimpan.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Gagal menyimpan avatar.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#FBCFE8] bg-white p-6">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className="flex flex-col items-center rounded-2xl bg-[#FDF2F5] p-6 lg:w-64 shrink-0">
          <IslamicAvatar avatar={draft} size="xl" />
          <p className="mt-4 text-sm font-semibold text-[#1F2937]">{profile.fullName}</p>
          <p className="mt-1 text-xs text-[#6B7280] tabular-nums">
            XP Tersedia: <strong className="text-[#BE185D]">{availableXp} XP</strong>
          </p>
        </div>

        <div className="flex-1 space-y-5">
          <div>
            <p className="text-xs font-semibold text-[#6B7280]">Karakter</p>
            <div className="mt-2 inline-flex rounded-xl bg-[#FDF2F5] p-1">
              <button
                type="button"
                onClick={() => setDraft({ ...draft, gender: 'akhwat' })}
                className={`min-h-[40px] rounded-lg px-4 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                  draft.gender === 'akhwat'
                    ? 'bg-white text-[#BE185D] shadow-sm'
                    : 'text-[#6B7280] hover:text-[#1F2937]'
                }`}
              >
                Akhwat (Hijab &amp; Gamis)
              </button>
              <button
                type="button"
                onClick={() => setDraft({ ...draft, gender: 'ikhwan' })}
                className={`min-h-[40px] rounded-lg px-4 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                  draft.gender === 'ikhwan'
                    ? 'bg-white text-[#BE185D] shadow-sm'
                    : 'text-[#6B7280] hover:text-[#1F2937]'
                }`}
              >
                Ikhwan (Peci &amp; Koko)
              </button>
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold text-[#6B7280]">
                {draft.gender === 'akhwat' ? 'Warna Hijab' : 'Warna Peci'}
              </p>
              <div className="mt-2 flex flex-wrap gap-2.5">
                {HEAD_COLOR_PALETTE.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => setDraft({ ...draft, headColor: c.hex })}
                    title={c.label}
                    aria-label={c.label}
                    className={`flex h-10 w-10 items-center justify-center rounded-full border transition-transform cursor-pointer ${
                      draft.headColor === c.hex
                        ? 'scale-105 border-[#BE185D] ring-2 ring-[#FBCFE8]'
                        : 'border-gray-200 hover:scale-105'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  >
                    {draft.headColor === c.hex && (
                      <Check className="h-4 w-4 text-white drop-shadow" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-[#6B7280]">
                {draft.gender === 'akhwat' ? 'Warna Gamis' : 'Warna Koko'}
              </p>
              <div className="mt-2 flex flex-wrap gap-2.5">
                {OUTFIT_COLOR_PALETTE.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => setDraft({ ...draft, outfitColor: c.hex })}
                    title={c.label}
                    aria-label={c.label}
                    className={`flex h-10 w-10 items-center justify-center rounded-full border transition-transform cursor-pointer ${
                      draft.outfitColor === c.hex
                        ? 'scale-105 border-[#BE185D] ring-2 ring-[#FBCFE8]'
                        : 'border-gray-200 hover:scale-105'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  >
                    {draft.outfitColor === c.hex && (
                      <Check className="h-4 w-4 text-white drop-shadow" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[#FBCFE8] bg-[#FDF2F5]/60 px-4 py-3">
            <div>
              <p className="text-sm font-medium text-[#1F2937]">Aksesori Kacamata</p>
              <p className="text-xs text-[#6B7280]">Tampilkan bingkai kacamata santri modern</p>
            </div>
            <button
              type="button"
              onClick={() => setDraft({ ...draft, glasses: !draft.glasses })}
              className={`min-h-[40px] rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                draft.glasses
                  ? 'bg-[#DB2777] text-white'
                  : 'border border-[#FBCFE8] bg-white text-[#6B7280]'
              }`}
            >
              {draft.glasses ? 'Dipakai' : 'Nonaktif'}
            </button>
          </div>

          <div>
            <p className="text-xs font-semibold text-[#6B7280]">
              Bingkai Avatar (Buka dengan XP dari Mutabaah &amp; Game)
            </p>
            <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
              {AVATAR_FRAMES.map((frame) => {
                const isUnlocked = unlocked.includes(frame.id);
                const isSelected = draft.frameId === frame.id;
                return (
                  <button
                    key={frame.id}
                    type="button"
                    onClick={() => handleSelectFrame(frame.id, frame.xpCost)}
                    className={`flex min-h-[48px] items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#DB2777] bg-[#FCE7F3]/70'
                        : 'border-gray-200 bg-white hover:border-[#FBCFE8]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-4 w-4 rounded-full border border-white shadow-sm"
                        style={{ backgroundColor: frame.accentHex }}
                      />
                      <span className="text-sm font-medium text-[#1F2937]">{frame.name}</span>
                    </div>
                    {isUnlocked ? (
                      <span className="text-xs font-semibold text-[#BE185D]">
                        {isSelected ? 'Dipakai' : 'Terbuka'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#6B7280] tabular-nums">
                        <Lock className="h-3 w-3" />
                        {frame.xpCost} XP
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {notice && (
            <p className="rounded-xl bg-[#FCE7F3] px-4 py-2.5 text-xs font-medium text-[#BE185D]">
              {notice}
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#DB2777] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#BE185D] disabled:opacity-60 cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              {saving ? 'Menyimpan...' : 'Simpan Kustomisasi Avatar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
