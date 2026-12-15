import React, { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { GiftCardItem, UserSecurityStatus } from '../lib/api';
import { BRAND } from '../lib/brand';
import { SpreadIndex } from '../lib/passportNavigation';
import {
  GoldFoilSeal,
  HalftoneHeroStamp,
  PerforatedMarginWatermark,
} from './PassportPageChrome';

export interface PassportUserInfo {
  uid: string;
  email: string;
  displayName: string;
  firstName: string;
}

export interface PassportSpreadContentProps {
  user: PassportUserInfo | null;
  authBusy: boolean;
  authError: string | null;
  pinStatus: UserSecurityStatus | null;
  isPinVerified: boolean;
  pinBusy: boolean;
  pinError: string | null;
  rewards: GiftCardItem[];
  rewardsLoading: boolean;
  rewardsError: string | null;
  selectedCardId: string | null;
  revealedCodes: Record<string, string>;
  revealingCardId: string | null;
  onGoogleSignIn: () => void;
  onSignOut: () => void;
  onNavigateSpread: (target: SpreadIndex) => void;
  onSetupPin: (pin: string) => Promise<void>;
  onVerifyPin: (pin: string) => Promise<void>;
  onLockPinVault: () => void;
  onRefreshRewards: () => Promise<void>;
  onSelectCard: (cardId: string) => void;
  onRevealCard: (cardId: string) => Promise<void>;
  interactive?: boolean;
}

function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
}

function buildMrzLines(user: PassportUserInfo | null): [string, string] {
  const rawName = (user?.displayName || 'MEMBER')
    .toUpperCase()
    .replace(/[^A-Z\s]/g, '')
    .trim();
  const parts = rawName.split(/\s+/).filter(Boolean);
  const surname = (parts[parts.length - 1] || 'MEMBER').slice(0, 16);
  const given = (parts.slice(0, -1).join('<') || 'HOLDER').slice(0, 14);
  const line1 = `P<${BRAND.mrzCode}<<${surname}<<${given}`.padEnd(44, '<').slice(0, 44);
  const uidFrag = (user?.uid || 'RX20270019').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 9).padEnd(9, '0');
  const line2 = `${uidFrag}7${BRAND.mrzCode}2712314M2712319<<<<<<<<<<<<08`.slice(0, 44);
  return [line1, line2];
}

interface PinBoxGroupProps {
  idPrefix: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  onComplete?: (val: string) => void;
}

const PinBoxGroup: React.FC<PinBoxGroupProps> = ({
  idPrefix,
  label,
  value,
  onChange,
  disabled,
  onComplete,
}) => {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] || '');

  const setDigitAt = (index: number, char: string) => {
    const clean = char.replace(/\D/g, '');
    if (!clean) {
      const nextArr = [...digits];
      nextArr[index] = '';
      onChange(nextArr.join(''));
      return;
    }
    const nextArr = [...digits];
    let cursor = index;
    for (const d of clean) {
      if (cursor >= 6) break;
      nextArr[cursor] = d;
      cursor += 1;
    }
    const joined = nextArr.join('');
    onChange(joined);
    if (cursor < 6) {
      refs.current[cursor]?.focus();
    } else {
      refs.current[5]?.focus();
      if (joined.length === 6 && onComplete) {
        onComplete(joined);
      }
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        const nextArr = [...digits];
        nextArr[index] = '';
        onChange(nextArr.join(''));
      } else if (index > 0) {
        const nextArr = [...digits];
        nextArr[index - 1] = '';
        onChange(nextArr.join(''));
        refs.current[index - 1]?.focus();
      }
      e.preventDefault();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      refs.current[index - 1]?.focus();
      e.preventDefault();
    } else if (e.key === 'ArrowRight' && index < 5) {
      refs.current[index + 1]?.focus();
      e.preventDefault();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    onChange(pasted);
    const focusIdx = Math.min(5, pasted.length - 1);
    refs.current[Math.max(0, focusIdx)]?.focus();
    if (pasted.length === 6 && onComplete) {
      onComplete(pasted);
    }
  };

  return (
    <div data-no-page-drag="true" className="space-y-1.5">
      <label
        htmlFor={`${idPrefix}-0`}
        className="block font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#5e564a]"
      >
        {label}
      </label>
      <div className="grid grid-cols-6 gap-2">
        {digits.map((digit, idx) => (
          <input
            key={idx}
            id={`${idPrefix}-${idx}`}
            ref={(el) => {
              refs.current[idx] = el;
            }}
            type="password"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={6}
            autoComplete="one-time-code"
            aria-label={`${label} digit ${idx + 1}`}
            disabled={disabled}
            value={digit}
            onChange={(e) => setDigitAt(idx, e.target.value)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            onPaste={handlePaste}
            className="h-11 w-full rounded-[6px] border border-[#c5baa6] bg-[#fdfbf6] text-center font-mono text-lg font-bold text-[#1d2542] shadow-inner transition-colors focus:border-[#22357a] focus:outline-none focus:ring-2 focus:ring-[#22357a]/25 disabled:opacity-50"
          />
        ))}
      </div>
    </div>
  );
};

// --- SPREAD 1: PAGE 01 (LEFT) & PAGE 02 (RIGHT) ---
const Page01IdentityLeft: React.FC<{ props: PassportSpreadContentProps }> = ({ props }) => {
  const [mrz1, mrz2] = buildMrzLines(props.user);
  const statusLabel = props.user
    ? props.isPinVerified
      ? 'VAULT UNSEALED'
      : 'VERIFIED'
    : 'AWAITING LOGIN';

  return (
    <div className="paper-archival-left relative flex h-full flex-col justify-between p-6 sm:p-7 text-[#1f1c18]">
      {/* Top folio header */}
      <div className="flex items-center justify-between border-b border-[#1f1c18]/15 pb-2.5">
        <span className="font-mono text-[11px] font-semibold tracking-[0.18em] text-[#4b453c]">
          № 01 · YOUR PASSPORT
        </span>
        <span className="font-mono text-[10px] font-medium tracking-[0.14em] text-[#756c5e]">
          EDITION {BRAND.editionYear}
        </span>
      </div>

      {/* Center hero emblem & metadata */}
      <div className="my-auto flex flex-col gap-5 py-3">
        <div className="flex items-center gap-5">
          <HalftoneHeroStamp />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#4359e6]">
              REWARD HOLDER FOLIO
            </p>
            <h1 className="font-condensed text-[44px] font-extrabold leading-[0.9] tracking-[0.04em] text-[#17234d] sm:text-[50px]">
              {BRAND.name}
            </h1>
            <p className="font-serif text-sm italic text-[#5b5347]">
              Official Reward Passport · {BRAND.editionYear}
            </p>
          </div>
        </div>

        {/* Clean unboxed typographic metadata ledger */}
        <dl className="divide-y divide-[#1f1c18]/12 border-y border-[#1f1c18]/15 font-mono text-xs">
          <div className="flex items-center justify-between py-2">
            <dt className="text-[10px] tracking-[0.15em] text-[#6d6456]">PASSPORT EDITION</dt>
            <dd className="font-semibold text-[#1b1a17] tabular-nums">{BRAND.editionYear}</dd>
          </div>
          <div className="flex items-center justify-between py-2">
            <dt className="text-[10px] tracking-[0.15em] text-[#6d6456]">PROTECTION LAYER</dt>
            <dd className="font-semibold text-[#1b1a17]">Google + PIN</dd>
          </div>
          <div className="flex items-center justify-between py-2">
            <dt className="text-[10px] tracking-[0.15em] text-[#6d6456]">LIVE STATUS</dt>
            <dd
              className={`font-bold tracking-[0.12em] ${
                props.user ? 'text-[#216640]' : 'text-[#b5472a]'
              }`}
            >
              {statusLabel}
            </dd>
          </div>
          <div className="flex items-center justify-between py-2">
            <dt className="text-[10px] tracking-[0.15em] text-[#6d6456]">HOLDER</dt>
            <dd className="max-w-[190px] truncate font-semibold text-[#1b1a17]">
              {props.user ? props.user.displayName : 'UNASSIGNED'}
            </dd>
          </div>
        </dl>
      </div>

      {/* Authentic 2-line MRZ machine-readable passport strip */}
      <div className="rounded-[4px] border border-[#1f1c18]/15 bg-[#ece6d9]/80 px-2 py-2 sm:px-2.5">
        <p className="overflow-hidden whitespace-nowrap font-mono text-[8px] leading-[1.5] tracking-[0.06em] text-[#35302a]/85 sm:text-[10px] sm:tracking-[0.11em]">
          {mrz1}
        </p>
        <p className="overflow-hidden whitespace-nowrap font-mono text-[8px] leading-[1.5] tracking-[0.06em] text-[#35302a]/85 sm:text-[10px] sm:tracking-[0.11em]">
          {mrz2}
        </p>
      </div>
    </div>
  );
};

const Page02SignInRight: React.FC<{ props: PassportSpreadContentProps }> = ({ props }) => {
  const steps = [
    { top: 'GOOGLE', bottom: 'STEP 1', done: Boolean(props.user), active: !props.user },
    {
      top: '6-PIN',
      bottom: 'STEP 2',
      done: props.isPinVerified,
      active: Boolean(props.user) && !props.isPinVerified,
    },
    {
      top: 'REDEEM',
      bottom: 'STEP 3',
      done: props.rewards.some((r) => r.status === 'REDEEMED'),
      active: props.isPinVerified,
    },
    {
      top: 'VAULT',
      bottom: BRAND.editionYear,
      done: props.isPinVerified,
      active: false,
    },
  ];

  const stickerName = (props.user?.firstName || 'MEMBER').slice(0, 14);

  return (
    <div className="paper-archival-right relative flex h-full flex-col justify-between p-6 pr-9 sm:p-7 sm:pr-10 text-[#1f1c18]">
      <PerforatedMarginWatermark />

      {/* Top header */}
      <div className="flex items-center justify-between border-b border-[#1f1c18]/15 pb-2.5">
        <span className="font-mono text-[10px] font-medium tracking-[0.14em] text-[#756c5e]">
          IDENTITY GATE
        </span>
        <span className="font-mono text-[11px] font-semibold tracking-[0.18em] text-[#4b453c]">
          № 02
        </span>
      </div>

      {/* Main welcome & Google Sign-In */}
      <div className="my-auto flex flex-col gap-4 py-2">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#4359e6]">
            HOLDER ENTRY
          </p>
          <h2 className="mt-0.5 font-condensed text-[30px] font-extrabold leading-none tracking-[0.04em] text-[#17234d] sm:text-[34px]">
            WELCOME TO {BRAND.name}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#575045]">
            Sign in with your verified Google account to bind this passport and unlock your personal
            6-digit PIN security vault.
          </p>
        </div>

        {/* Auth Action */}
        <div data-no-page-drag="true" className="space-y-2">
          {!props.user ? (
            <button
              type="button"
              onClick={props.onGoogleSignIn}
              disabled={props.authBusy || props.interactive === false}
              className="flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-[8px] border border-[#1a285c] bg-[#22357a] px-4 py-3 text-sm font-semibold text-[#f8f6ef] shadow-sm transition-colors hover:bg-[#1a2a63] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22357a] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap"
            >
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.86-3c-1.01.68-2.3 1.09-3.42 1.09-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
              </svg>
              <span>{props.authBusy ? 'Signing in...' : 'Continue with Google'}</span>
            </button>
          ) : (
            <div className="space-y-2.5 rounded-[8px] border border-[#216640]/30 bg-[#e8f2ec]/75 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#216640]">
                    GOOGLE VERIFIED
                  </p>
                  <p className="truncate text-xs font-semibold text-[#1c1b18]">{props.user.email}</p>
                </div>
                <button
                  type="button"
                  onClick={props.onSignOut}
                  className="shrink-0 cursor-pointer font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#6d6456] underline underline-offset-2 hover:text-[#1c1b18]"
                >
                  Sign out
                </button>
              </div>
              <button
                type="button"
                onClick={() => props.onNavigateSpread(props.isPinVerified ? 3 : 2)}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[6px] bg-[#22357a] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#19285e] whitespace-nowrap"
              >
                <span>{props.isPinVerified ? 'Open My Rewards' : 'Continue to PIN Vault'}</span>
              </button>
            </div>
          )}

          {props.authError && (
            <p role="alert" className="font-mono text-[11px] font-medium text-[#b53226]">
              {props.authError}
            </p>
          )}
        </div>

        {/* 4-Step Circular Passport Verification Stamp Progress */}
        <div className="grid grid-cols-4 gap-2 pt-1">
          {steps.map((st) => (
            <div
              key={st.top}
              className={`flex aspect-square flex-col items-center justify-center rounded-full border-[1.5px] border-dashed text-center transition-colors ${
                st.done
                  ? 'border-[#216640] bg-[#216640]/10 text-[#1d5937]'
                  : st.active
                    ? 'border-[#22357a] bg-[#22357a]/8 text-[#22357a]'
                    : 'border-[#9c9282]/55 text-[#8a8070]'
              }`}
            >
              <span className="font-condensed text-[11px] font-extrabold leading-none tracking-[0.08em]">
                {st.top}
              </span>
              <span className="mt-0.5 font-mono text-[7.5px] font-semibold tracking-[0.08em]">
                {st.bottom}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Tilted red-bordered "HELLO my name is" sticker */}
      <div className="flex justify-end pt-1">
        <div className="w-44 -rotate-[2.5deg] overflow-hidden rounded-[8px] border-2 border-[#c93b2f] bg-[#fffdf8] shadow-[0_6px_14px_rgba(32,22,12,0.14)]">
          <div className="bg-[#c93b2f] px-2.5 py-1 text-center text-white">
            <p className="font-condensed text-[13px] font-extrabold leading-none tracking-[0.16em]">
              HELLO
            </p>
            <p className="font-mono text-[8px] tracking-[0.14em] text-[#ffe8e5]">my name is</p>
          </div>
          <div className="px-2 py-2 text-center">
            <p
              className="truncate text-[18px] leading-tight text-[#1a2240]"
              style={{ fontFamily: 'var(--font-marker)' }}
            >
              {stickerName}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

// --- SPREAD 2: PAGE 03 (GOLD LEFT) & PAGE 04 (CREAM RIGHT) ---
const Page03PinSecurityLeft: React.FC<{ props: PassportSpreadContentProps }> = ({ props }) => {
  const statusText = !props.pinStatus
    ? 'SYNCING'
    : props.pinStatus.isLocked
      ? 'LOCKED'
      : props.isPinVerified
        ? 'ACTIVE · UNSEALED'
        : props.pinStatus.hasPin
          ? 'ACTIVE · SEALED'
          : 'SETUP REQUIRED';

  return (
    <div className="paper-gold-left relative flex h-full flex-col justify-between p-6 sm:p-7 text-[#261c06]">
      <div className="flex items-center justify-between border-b border-[#261c06]/20 pb-2.5">
        <span className="font-mono text-[11px] font-bold tracking-[0.18em]">
          № 03 · SECURITY FOLIO
        </span>
        <span className="font-mono text-[10px] font-semibold tracking-[0.14em] text-[#59420e]">
          LAYER 02
        </span>
      </div>

      <div className="my-auto space-y-5 py-2">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#5e440c]">
              6-DIGIT VAULT SEAL
            </p>
            <h2 className="mt-1 font-condensed text-[38px] font-extrabold leading-[0.92] tracking-[0.03em] text-[#1f1604]">
              PERSONAL PIN PROTECTION
            </h2>
          </div>

          {/* Circular ink stamp */}
          <div className="flex h-20 w-20 shrink-0 -rotate-12 flex-col items-center justify-center rounded-full border-2 border-[#261c06]/70 text-center">
            <span className="font-mono text-[8px] font-bold tracking-[0.14em]">
              {BRAND.name}
            </span>
            <span className="font-condensed text-[13px] font-extrabold tracking-[0.1em]">
              {props.isPinVerified ? 'CLEARED' : 'SEALED'}
            </span>
            <span className="font-mono text-[8px] font-semibold">{BRAND.editionYear}</span>
          </div>
        </div>

        <dl className="divide-y divide-[#261c06]/18 border-y border-[#261c06]/22 font-mono text-xs">
          <div className="flex items-center justify-between py-2.5">
            <dt className="text-[10px] tracking-[0.14em] text-[#59420e]">HOLDER NAME</dt>
            <dd className="max-w-[180px] truncate font-bold text-[#1f1604]">
              {props.user?.displayName || '—'}
            </dd>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <dt className="text-[10px] tracking-[0.14em] text-[#59420e]">VERIFIED EMAIL</dt>
            <dd className="max-w-[190px] truncate font-semibold text-[#1f1604]">
              {props.user?.email || '—'}
            </dd>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <dt className="text-[10px] tracking-[0.14em] text-[#59420e]">PIN STATUS</dt>
            <dd className="font-extrabold tracking-[0.1em] text-[#1f1604]">{statusText}</dd>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <dt className="text-[10px] tracking-[0.14em] text-[#59420e]">SESSION STORAGE</dt>
            <dd className="font-semibold text-[#1f1604]">In-Memory Only</dd>
          </div>
        </dl>
      </div>

      <p className="font-serif text-xs italic leading-relaxed text-[#4f3a0b]">
        Your 6-digit PIN is salted and hashed on the server. Unlocking issues a short-lived
        in-memory vault token required before any gift card code can be decrypted.
      </p>
    </div>
  );
};

const Page04PinInputRight: React.FC<{ props: PassportSpreadContentProps }> = ({ props }) => {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const hasPin = Boolean(props.pinStatus?.hasPin);
  const isLocked = Boolean(props.pinStatus?.isLocked);

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!/^\d{6}$/.test(pin)) {
      setLocalError('Enter all 6 numeric digits (0-9).');
      return;
    }
    if (pin !== confirmPin) {
      setLocalError('PIN confirmation does not match.');
      return;
    }
    await props.onSetupPin(pin);
    setPin('');
    setConfirmPin('');
  };

  const handleVerifySubmit = async (e?: React.FormEvent, directPin?: string) => {
    if (e) e.preventDefault();
    const targetPin = directPin ?? pin;
    setLocalError(null);
    if (!/^\d{6}$/.test(targetPin)) {
      setLocalError('Enter your 6-digit numeric PIN.');
      return;
    }
    await props.onVerifyPin(targetPin);
    setPin('');
  };

  const lockedMinutes = props.pinStatus?.lockedUntil
    ? Math.max(1, Math.ceil((props.pinStatus.lockedUntil - Date.now()) / 60000))
    : 0;

  return (
    <div className="paper-archival-right relative flex h-full flex-col justify-between p-6 pr-9 sm:p-7 sm:pr-10 text-[#1f1c18]">
      <PerforatedMarginWatermark />

      <div className="flex items-center justify-between border-b border-[#1f1c18]/15 pb-2.5">
        <span className="font-mono text-[10px] font-medium tracking-[0.14em] text-[#756c5e]">
          {hasPin ? 'UNSEAL VAULT' : 'INITIAL PIN SETUP'}
        </span>
        <span className="font-mono text-[11px] font-semibold tracking-[0.18em] text-[#4b453c]">
          № 04
        </span>
      </div>

      <div className="my-auto py-3">
        {props.isPinVerified ? (
          <div data-no-page-drag="true" className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#216640]/12 text-[#216640]">
                <Unlock className="h-5 w-5" />
              </div>
              <div>
                <p className="font-mono text-[10px] font-bold tracking-[0.16em] text-[#216640]">
                  VERIFIED SESSION ACTIVE
                </p>
                <h3 className="font-condensed text-[28px] font-extrabold leading-none text-[#17234d]">
                  REWARDS VAULT UNSEALED
                </h3>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-[#575045]">
              Your encrypted gift card vault is unlocked for this browser session. Flip to Page 05
              to inspect and reveal assigned rewards.
            </p>
            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => props.onNavigateSpread(3)}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[#22357a] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#19285e] whitespace-nowrap"
              >
                <span>Open My Rewards</span>
              </button>
              <button
                type="button"
                onClick={props.onLockPinVault}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-[#1f1c18]/20 bg-transparent px-4 py-2 text-xs font-semibold text-[#474139] transition-colors hover:bg-[#1f1c18]/5 whitespace-nowrap"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Lock PIN Vault Now</span>
              </button>
            </div>
          </div>
        ) : !hasPin ? (
          <form onSubmit={handleSetupSubmit} data-no-page-drag="true" className="space-y-4">
            <div>
              <h3 className="font-condensed text-[28px] font-extrabold leading-none text-[#17234d]">
                CREATE 6-DIGIT PIN
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#575045]">
                Choose a 6-digit numerical PIN (0–9 only) to protect your gift card reveal codes.
              </p>
            </div>

            <PinBoxGroup
              idPrefix="setup-pin"
              label="New 6-Digit PIN"
              value={pin}
              onChange={setPin}
              disabled={props.pinBusy || props.interactive === false}
            />
            <PinBoxGroup
              idPrefix="confirm-pin"
              label="Confirm 6-Digit PIN"
              value={confirmPin}
              onChange={setConfirmPin}
              disabled={props.pinBusy || props.interactive === false}
            />

            {(localError || props.pinError) && (
              <p role="alert" className="font-mono text-[11px] font-semibold text-[#b53226]">
                {localError || props.pinError}
              </p>
            )}

            <button
              type="submit"
              disabled={props.pinBusy || pin.length !== 6 || confirmPin.length !== 6}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[#22357a] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#19285e] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
            >
              <KeyRound className="h-4 w-4" />
              <span>{props.pinBusy ? 'Securing PIN...' : 'Set PIN & Unseal Vault'}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifySubmit} data-no-page-drag="true" className="space-y-4">
            <div>
              <h3 className="font-condensed text-[28px] font-extrabold leading-none text-[#17234d]">
                ENTER YOUR 6-DIGIT PIN
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#575045]">
                Enter your 6-digit numerical PIN to decrypt your assigned rewards on Pages 05–06.
              </p>
            </div>

            {isLocked ? (
              <div
                role="alert"
                className="rounded-[8px] border border-[#c93b2f]/35 bg-[#c93b2f]/8 p-3.5 text-xs text-[#8f2219]"
              >
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em]">
                  VAULT TEMPORARILY LOCKED
                </p>
                <p className="mt-1 leading-relaxed">
                  Too many incorrect PIN entries. Try again in approximately {lockedMinutes}{' '}
                  {lockedMinutes === 1 ? 'minute' : 'minutes'}, or ask an administrator to unlock
                  your passport.
                </p>
              </div>
            ) : (
              <>
                <PinBoxGroup
                  idPrefix="verify-pin"
                  label="6-Digit Security PIN"
                  value={pin}
                  onChange={setPin}
                  disabled={props.pinBusy || props.interactive === false}
                />

                {props.pinStatus && props.pinStatus.failedAttempts > 0 && (
                  <p className="font-mono text-[11px] font-medium text-[#9e5210] tabular-nums">
                    {props.pinStatus.remainingAttempts}{' '}
                    {props.pinStatus.remainingAttempts === 1 ? 'attempt' : 'attempts'} remaining
                    before temporary lockout.
                  </p>
                )}

                {(localError || props.pinError) && (
                  <p role="alert" className="font-mono text-[11px] font-semibold text-[#b53226]">
                    {localError || props.pinError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={props.pinBusy || pin.length !== 6}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[#22357a] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#19285e] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>{props.pinBusy ? 'Verifying...' : 'Verify & Unlock Vault'}</span>
                </button>
              </>
            )}
          </form>
        )}
      </div>

      <p className="font-mono text-[10px] tracking-[0.12em] text-[#7a7162]">
        MAX 5 ATTEMPTS · SCRYPT SALTED HASH
      </p>
    </div>
  );
};

// --- SPREAD 3: PAGE 05 (COBALT LEFT) & PAGE 06 (CREAM RIGHT) ---
const Page05RewardsListLeft: React.FC<{ props: PassportSpreadContentProps }> = ({ props }) => {
  return (
    <div className="paper-cobalt-left relative flex h-full flex-col justify-between p-6 sm:p-7 text-[#f7f8ff]">
      <div className="flex items-center justify-between border-b border-white/20 pb-2.5">
        <span className="font-mono text-[11px] font-semibold tracking-[0.18em] text-[#e2e8ff]">
          № 05 · MY REWARDS
        </span>
        <button
          type="button"
          data-no-page-drag="true"
          onClick={() => void props.onRefreshRewards()}
          disabled={props.rewardsLoading || props.interactive === false}
          aria-label="Refresh assigned rewards"
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-[5px] border border-white/25 px-2 py-1 font-mono text-[10px] font-semibold text-white transition-colors hover:bg-white/12 disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${props.rewardsLoading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="my-3 flex-1 overflow-y-auto pr-1" data-no-page-drag="true">
        <div className="mb-3">
          <h2 className="font-condensed text-[30px] font-extrabold leading-none tracking-[0.04em]">
            ASSIGNED GIFT CARDS
          </h2>
          <p className="mt-1 font-mono text-[10px] text-[#cfd9ff]">
            {props.user?.email || 'Authenticated Holder'}
          </p>
        </div>

        {props.rewardsError && (
          <p role="alert" className="mb-3 rounded-[6px] bg-[#1a2257]/75 p-2.5 font-mono text-[11px] text-[#ffd4cf]">
            {props.rewardsError}
          </p>
        )}

        {props.rewardsLoading && props.rewards.length === 0 ? (
          <p className="py-8 font-mono text-xs text-[#dce4ff]/80">Checking encrypted vault...</p>
        ) : props.rewards.length === 0 ? (
          <div className="mt-4 rounded-[8px] border border-dashed border-white/30 bg-[#2738a3]/45 p-4">
            <p className="font-mono text-[11px] font-bold tracking-[0.14em] text-white">
              NO REWARDS ASSIGNED YET
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#dbe3ff]">
              Gift cards issued by a {BRAND.name} administrator to{' '}
              <span className="font-mono font-semibold text-white">{props.user?.email}</span> will
              appear here automatically.
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {props.rewards.map((card) => {
              const selected = card.id === props.selectedCardId;
              return (
                <li key={card.id}>
                  <button
                    type="button"
                    onClick={() => props.onSelectCard(card.id)}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-[7px] border px-3.5 py-3 text-left transition-colors ${
                      selected
                        ? 'border-white bg-white text-[#17234d] shadow-sm'
                        : 'border-white/25 bg-[#293db3]/55 text-white hover:bg-[#2436a1]/80'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-condensed text-xl font-bold leading-tight tracking-[0.03em]">
                        {card.brand}
                      </p>
                      <p
                        className={`mt-0.5 font-mono text-[10px] ${
                          selected ? 'text-[#5b6587]' : 'text-[#ccd6ff]'
                        }`}
                      >
                        {card.status === 'REDEEMED' ? 'REDEEMED' : 'ASSIGNED'} ·{' '}
                        {formatDate(card.assignedAt)}
                      </p>
                    </div>
                    <span className="ml-3 shrink-0 font-mono text-base font-bold tabular-nums">
                      {formatMoney(card.amount, card.currency)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-white/20 pt-2 font-mono text-[10px] text-[#cfd9ff]">
        <span>AES-256-GCM VAULT</span>
        <span className="tabular-nums">{props.rewards.length} ISSUED</span>
      </div>
    </div>
  );
};

const Page06RewardRevealRight: React.FC<{ props: PassportSpreadContentProps }> = ({ props }) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const selected =
    props.rewards.find((c) => c.id === props.selectedCardId) || props.rewards[0] || null;
  const decryptedCode = selected ? props.revealedCodes[selected.id] : undefined;

  const handleCopy = async (cardId: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(cardId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Clipboard blocked in restricted iframe; code remains selectable
    }
  };

  return (
    <div className="paper-archival-right relative flex h-full flex-col justify-between p-6 pr-9 sm:p-7 sm:pr-10 text-[#1f1c18]">
      <PerforatedMarginWatermark />

      <div className="flex items-center justify-between border-b border-[#1f1c18]/15 pb-2.5">
        <span className="font-mono text-[10px] font-medium tracking-[0.14em] text-[#756c5e]">
          REWARD FOLIO
        </span>
        <span className="font-mono text-[11px] font-semibold tracking-[0.18em] text-[#4b453c]">
          № 06
        </span>
      </div>

      <div className="my-auto py-3" data-no-page-drag="true">
        {!selected ? (
          <div className="space-y-2 py-6">
            <p className="font-mono text-[10px] font-semibold tracking-[0.16em] text-[#7a7162]">
              VAULT STANDBY
            </p>
            <h3 className="font-condensed text-[28px] font-extrabold leading-none text-[#17234d]">
              SELECT A REWARD CARD
            </h3>
            <p className="text-xs leading-relaxed text-[#5e564a]">
              Once an administrator assigns a gift card to your verified email address, select it on
              Page 05 to decrypt and reveal your redeem code here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#4359e6]">
                  {selected.status}
                </p>
                <h3 className="truncate font-condensed text-[34px] font-extrabold leading-none text-[#17234d]">
                  {selected.brand}
                </h3>
              </div>
              <span className="shrink-0 font-mono text-2xl font-bold text-[#17234d] tabular-nums">
                {formatMoney(selected.amount, selected.currency)}
              </span>
            </div>

            <dl className="divide-y divide-[#1f1c18]/12 border-y border-[#1f1c18]/15 font-mono text-[11px]">
              <div className="flex justify-between py-2">
                <dt className="text-[#6d6456]">ASSIGNED</dt>
                <dd className="font-semibold text-[#1f1c18]">{formatDate(selected.assignedAt)}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-[#6d6456]">REDEEMED</dt>
                <dd className="font-semibold text-[#1f1c18]">{formatDate(selected.redeemedAt)}</dd>
              </div>
              {selected.note && (
                <div className="py-2">
                  <dt className="text-[#6d6456]">NOTE</dt>
                  <dd className="mt-0.5 font-sans text-xs text-[#2f2b25]">{selected.note}</dd>
                </div>
              )}
            </dl>

            {/* Protected code reveal block */}
            {decryptedCode ? (
              <div
                data-no-page-drag="true"
                className="space-y-2 rounded-[8px] border border-[#22357a]/30 bg-[#17234d] p-3.5 text-white"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#b9c9ff]">
                    DECRYPTED REDEEM CODE
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy(selected.id, decryptedCode)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-[5px] bg-white/15 px-2 py-1 font-mono text-[10px] font-semibold text-white transition-colors hover:bg-white/25"
                  >
                    {copiedId === selected.id ? (
                      <>
                        <Check className="h-3 w-3" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <code className="block select-all break-all rounded-[5px] bg-black/30 px-3 py-2 font-mono text-sm font-bold tracking-[0.14em] text-[#f9e7a0]">
                  {decryptedCode}
                </code>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="rounded-[7px] border border-dashed border-[#1f1c18]/25 bg-[#ebe5d7]/75 px-3 py-2.5 text-center font-mono text-xs tracking-[0.2em] text-[#6d6456]">
                  {selected.codeHint} · SEALED
                </div>
                <button
                  type="button"
                  onClick={() => void props.onRevealCard(selected.id)}
                  disabled={props.revealingCardId === selected.id || props.interactive === false}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[#22357a] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#19285e] disabled:opacity-60 whitespace-nowrap"
                >
                  <Eye className="h-4 w-4" />
                  <span>
                    {props.revealingCardId === selected.id
                      ? 'Decrypting Code...'
                      : 'Reveal Redeem Code'}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <p className="font-mono text-[10px] tracking-[0.12em] text-[#7a7162]">
        DECRYPTED ON DEMAND · OWNER VERIFIED
      </p>
    </div>
  );
};

// --- SPREAD 4: PAGE 07 (ARCHIVE LEFT) & PAGE 08 (SEAL & EXIT RIGHT) ---
const Page07ArchiveLeft: React.FC<{ props: PassportSpreadContentProps }> = ({ props }) => {
  const redeemed = props.rewards
    .filter((c) => c.status === 'REDEEMED')
    .sort((a, b) => (b.redeemedAt || '').localeCompare(a.redeemedAt || ''));

  return (
    <div className="paper-archival-left relative flex h-full flex-col justify-between p-6 sm:p-7 text-[#1f1c18]">
      <div className="flex items-center justify-between border-b border-[#1f1c18]/15 pb-2.5">
        <span className="font-mono text-[11px] font-semibold tracking-[0.18em] text-[#4b453c]">
          № 07 · REDEMPTION ARCHIVE
        </span>
        <span className="font-mono text-[10px] font-semibold tracking-[0.14em] text-[#756c5e] tabular-nums">
          {redeemed.length} LOGGED
        </span>
      </div>

      <div className="my-3 flex-1 overflow-y-auto pr-1" data-no-page-drag="true">
        <h2 className="font-condensed text-[30px] font-extrabold leading-none text-[#17234d]">
          CLAIMED REWARD LEDGER
        </h2>
        <p className="mt-1 text-xs text-[#5d5549]">
          Chronological record of every decrypted gift card in your {BRAND.editionYear} passport.
        </p>

        {redeemed.length === 0 ? (
          <div className="mt-5 rounded-[8px] border border-dashed border-[#1f1c18]/20 bg-[#ebe5d8]/60 p-4">
            <p className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#595146]">
              ARCHIVE EMPTY
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#6b6255]">
              Revealed gift cards from Page 06 will be permanently stamped here with their
              redemption date.
            </p>
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-[#1f1c18]/12 border-y border-[#1f1c18]/15">
            {redeemed.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-sm text-[#17234d]">{item.brand}</p>
                  <p className="font-mono text-[10px] text-[#6d6456]">
                    Redeemed {formatDate(item.redeemedAt)}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-xs font-bold text-[#216640] tabular-nums">
                  {formatMoney(item.amount, item.currency)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="font-mono text-[10px] tracking-[0.14em] text-[#756c5e]">
        {BRAND.name} · IMMUTABLE REDEMPTION LOG
      </p>
    </div>
  );
};

const Page08ExitSealRight: React.FC<{ props: PassportSpreadContentProps }> = ({ props }) => {
  return (
    <div className="paper-archival-right relative flex h-full flex-col justify-between p-6 pr-9 sm:p-7 sm:pr-10 text-[#1f1c18]">
      <PerforatedMarginWatermark />

      <div className="flex items-center justify-between border-b border-[#1f1c18]/15 pb-2.5">
        <span className="font-mono text-[10px] font-medium tracking-[0.14em] text-[#756c5e]">
          DEPARTURE &amp; SEAL
        </span>
        <span className="font-mono text-[11px] font-semibold tracking-[0.18em] text-[#4b453c]">
          № 08
        </span>
      </div>

      <div className="my-auto flex flex-col items-center gap-5 py-2 text-center">
        <GoldFoilSeal />

        {/* Rectangular EXIT 2027 CLEARED rubber stamp */}
        <div className="-rotate-[3deg] rounded-[4px] border-2 border-[#216640] px-4 py-1.5 text-[#216640]">
          <p className="font-condensed text-[18px] font-extrabold leading-none tracking-[0.18em]">
            EXIT {BRAND.editionYear} CLEARED
          </p>
          <p className="mt-0.5 font-mono text-[8.5px] font-semibold tracking-[0.16em]">
            {BRAND.name} SECURITY CONTROL
          </p>
        </div>

        {/* Quick security controls */}
        <div data-no-page-drag="true" className="w-full space-y-2 pt-1">
          <button
            type="button"
            onClick={props.onLockPinVault}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[7px] border border-[#1f1c18]/20 bg-[#fdfbf6] px-3.5 py-2 text-xs font-semibold text-[#1f1c18] transition-colors hover:bg-[#efe9dc] whitespace-nowrap"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Lock PIN Vault</span>
          </button>
          <button
            type="button"
            onClick={() => props.onNavigateSpread(5)}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[7px] bg-[#22357a] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#19285e] whitespace-nowrap"
          >
            <span>Close Passport</span>
          </button>
          <button
            type="button"
            onClick={props.onSignOut}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[7px] border border-[#b53226]/30 bg-transparent px-3.5 py-2 text-xs font-semibold text-[#a52b20] transition-colors hover:bg-[#b53226]/8 whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      <p className="text-center font-mono text-[9.5px] tracking-[0.14em] text-[#7a7162]">
        TURN RIGHT TO CLOSE BACK COVER
      </p>
    </div>
  );
};

/**
 * Renders the exact real content for any spread half (or cover image for spreads 0 and 5).
 * Used for both resting book halves AND live/animated 3D turning leaves so leaves are never blank.
 */
export function renderSpreadHalf(
  spread: SpreadIndex,
  side: 'left' | 'right',
  props: PassportSpreadContentProps,
  covers: { frontCoverUrl: string; backCoverUrl: string }
): React.ReactNode {
  if (spread === 0) {
    if (side === 'right') {
      return (
        <div className="relative h-full w-full overflow-hidden rounded-r-[16px] rounded-l-[5px] bg-[#1a2b66]">
          {covers.frontCoverUrl && (
            <img
              src={covers.frontCoverUrl}
              alt={`${BRAND.name} ${BRAND.title} Front Cover`}
              draggable={false}
              className="h-full w-full select-none object-cover"
            />
          )}
        </div>
      );
    }
    return null;
  }

  if (spread === 5) {
    if (side === 'left') {
      return (
        <div className="relative h-full w-full overflow-hidden rounded-l-[16px] rounded-r-[5px] bg-[#1a2b66]">
          {covers.backCoverUrl && (
            <img
              src={covers.backCoverUrl}
              alt={`${BRAND.name} ${BRAND.title} Back Cover`}
              draggable={false}
              className="h-full w-full select-none object-cover"
            />
          )}
        </div>
      );
    }
    return null;
  }

  if (spread === 1) {
    return side === 'left' ? (
      <Page01IdentityLeft props={props} />
    ) : (
      <Page02SignInRight props={props} />
    );
  }
  if (spread === 2) {
    return side === 'left' ? (
      <Page03PinSecurityLeft props={props} />
    ) : (
      <Page04PinInputRight props={props} />
    );
  }
  if (spread === 3) {
    return side === 'left' ? (
      <Page05RewardsListLeft props={props} />
    ) : (
      <Page06RewardRevealRight props={props} />
    );
  }
  return side === 'left' ? (
    <Page07ArchiveLeft props={props} />
  ) : (
    <Page08ExitSealRight props={props} />
  );
}
