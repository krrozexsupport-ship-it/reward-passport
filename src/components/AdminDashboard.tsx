import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Unlock,
  Users,
} from 'lucide-react';
import {
  AdminStatusResponse,
  AdminUserItem,
  ApiError,
  GiftCardItem,
  passportApi,
} from '../lib/api';
import { BRAND } from '../lib/brand';
import { BrandLogoMark } from './PassportPageChrome';
import { PassportUserInfo } from './PassportSpreads';

interface AdminDashboardProps {
  user: PassportUserInfo | null;
  getIdToken: () => Promise<string | null>;
  onGoogleSignIn: () => void;
  authBusy: boolean;
  adminSessionToken: string | null;
  onSetAdminSessionToken: (token: string | null) => void;
  onReturnToPassport: () => void;
}

function formatCurrency(amount: number, currency: string): string {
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

function formatTimestamp(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  getIdToken,
  onGoogleSignIn,
  authBusy,
  adminSessionToken,
  onSetAdminSessionToken,
  onReturnToPassport,
}) => {
  const [adminStatus, setAdminStatus] = useState<AdminStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [gateError, setGateError] = useState<string | null>(null);
  const [gateBusy, setGateBusy] = useState(false);

  // Claim / Unlock inputs
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');

  // Dashboard tabs & data
  const [activeTab, setActiveTab] = useState<'cards' | 'users'>('cards');
  const [cards, setCards] = useState<GiftCardItem[]>([]);
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [actionBanner, setActionBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ASSIGNED' | 'REDEEMED'>('ALL');

  // Assign New Gift Card Form
  const [recipientEmail, setRecipientEmail] = useState('');
  const [brandName, setBrandName] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [note, setNote] = useState('');
  const [secretCode, setSecretCode] = useState('');
  const [assignBusy, setAssignBusy] = useState(false);

  const loadAdminStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const idToken = await getIdToken();
      const status = await passportApi.getAdminStatus(idToken);
      setAdminStatus(status);
    } catch (err) {
      setGateError(err instanceof Error ? err.message : 'Unable to reach admin server.');
    } finally {
      setStatusLoading(false);
    }
  }, [getIdToken]);

  useEffect(() => {
    void loadAdminStatus();
  }, [loadAdminStatus, user?.uid]);

  const loadDashboardData = useCallback(
    async (token: string, search = searchQuery, status = statusFilter) => {
      setDataLoading(true);
      try {
        const [cardsRes, usersRes] = await Promise.all([
          passportApi.adminListCards(token, { search, status }),
          passportApi.adminListUsers(token),
        ]);
        setCards(cardsRes.cards);
        setUsers(usersRes.users);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          onSetAdminSessionToken(null);
          setGateError('Admin session expired. Re-enter your passcode.');
        } else {
          setActionBanner({
            type: 'err',
            text: err instanceof Error ? err.message : 'Failed to load admin records.',
          });
        }
      } finally {
        setDataLoading(false);
      }
    },
    [onSetAdminSessionToken, searchQuery, statusFilter]
  );

  useEffect(() => {
    if (adminSessionToken) {
      void loadDashboardData(adminSessionToken, searchQuery, statusFilter);
    }
  }, [adminSessionToken, loadDashboardData, searchQuery, statusFilter]);

  const handleClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGateError(null);
    if (passcode.trim().length < 8) {
      setGateError('Admin passcode must be at least 8 characters.');
      return;
    }
    if (passcode !== confirmPasscode) {
      setGateError('Passcodes do not match.');
      return;
    }
    setGateBusy(true);
    try {
      const idToken = await getIdToken();
      const res = await passportApi.claimAdminPasscode(passcode, confirmPasscode, idToken);
      onSetAdminSessionToken(res.adminSessionToken);
      setPasscode('');
      setConfirmPasscode('');
      await loadAdminStatus();
    } catch (err) {
      setGateError(err instanceof Error ? err.message : 'Could not claim admin passcode.');
    } finally {
      setGateBusy(false);
    }
  };

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGateError(null);
    if (!passcode.trim()) {
      setGateError('Enter your administrator passcode.');
      return;
    }
    setGateBusy(true);
    try {
      const idToken = await getIdToken();
      const res = await passportApi.unlockAdmin(passcode, idToken);
      onSetAdminSessionToken(res.adminSessionToken);
      setPasscode('');
    } catch (err) {
      setGateError(err instanceof Error ? err.message : 'Invalid administrator passcode.');
    } finally {
      setGateBusy(false);
    }
  };

  const handleAssignCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminSessionToken) return;
    setActionBanner(null);

    const parsedAmount = Number(amount);
    if (!recipientEmail.trim() || !brandName.trim() || !secretCode.trim()) {
      setActionBanner({ type: 'err', text: 'Email, brand name, and secret redeem code are required.' });
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setActionBanner({ type: 'err', text: 'Enter a valid positive reward amount.' });
      return;
    }

    setAssignBusy(true);
    try {
      const { card } = await passportApi.adminAssignCard(adminSessionToken, {
        recipientEmail: recipientEmail.trim().toLowerCase(),
        brand: brandName.trim(),
        amount: parsedAmount,
        currency,
        note: note.trim(),
        secretCode: secretCode.trim(),
      });
      setActionBanner({
        type: 'ok',
        text: `Encrypted ${card.brand} (${formatCurrency(card.amount, card.currency)}) assigned to ${card.recipientEmail}.`,
      });
      setRecipientEmail('');
      setBrandName('');
      setAmount('');
      setNote('');
      setSecretCode('');
      await loadDashboardData(adminSessionToken);
    } catch (err) {
      setActionBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to assign gift card.',
      });
    } finally {
      setAssignBusy(false);
    }
  };

  const handleRevokeCard = async (card: GiftCardItem) => {
    if (!adminSessionToken) return;
    setActionBanner(null);
    try {
      await passportApi.adminRevokeCard(adminSessionToken, card.id);
      setActionBanner({
        type: 'ok',
        text: `Revoked unassigned ${card.brand} reward for ${card.recipientEmail}.`,
      });
      await loadDashboardData(adminSessionToken);
    } catch (err) {
      setActionBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to revoke gift card.',
      });
    }
  };

  const handleUnlockUser = async (u: AdminUserItem) => {
    if (!adminSessionToken) return;
    setActionBanner(null);
    try {
      await passportApi.adminUnlockUserPin(adminSessionToken, u.uid);
      setActionBanner({ type: 'ok', text: `Unlocked PIN attempts for ${u.email}.` });
      await loadDashboardData(adminSessionToken);
    } catch (err) {
      setActionBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to unlock user PIN.',
      });
    }
  };

  const handleResetUserPin = async (u: AdminUserItem) => {
    if (!adminSessionToken) return;
    setActionBanner(null);
    try {
      await passportApi.adminResetUserPin(adminSessionToken, u.uid);
      setActionBanner({
        type: 'ok',
        text: `Reset PIN for ${u.email}. They can configure a new 6-digit PIN on next visit.`,
      });
      await loadDashboardData(adminSessionToken);
    } catch (err) {
      setActionBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to reset user PIN.',
      });
    }
  };

  const totalAssigned = cards.filter((c) => c.status === 'ASSIGNED').length;
  const totalRedeemed = cards.filter((c) => c.status === 'REDEEMED').length;

  return (
    <div className="relative z-20 mx-auto flex min-h-screen w-full max-w-6xl flex-col px-6 pt-10 pb-8 sm:px-10 sm:pt-12">
      {/* Admin Top Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#d7eee0]/25 pb-4">
        <div className="flex items-center gap-3">
          <BrandLogoMark size={30} />
          <div>
            <h1 className="font-condensed text-2xl font-extrabold leading-none tracking-[0.08em] text-[#f6f3ea]">
              {BRAND.name} VAULT ADMINISTRATION
            </h1>
            <p className="mt-0.5 font-mono text-[11px] text-[#cbe8d6]">
              Encrypted Gift Card Issuance &amp; Holder Security · Edition {BRAND.editionYear}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {adminSessionToken && (
            <button
              type="button"
              onClick={() => onSetAdminSessionToken(null)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-[7px] border border-white/25 bg-[#1b4b30]/85 px-3.5 py-2 font-mono text-xs font-semibold text-[#eaf6ee] transition-colors hover:bg-[#153c26] whitespace-nowrap"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Lock Console</span>
            </button>
          )}
          <button
            type="button"
            onClick={onReturnToPassport}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-[7px] border border-[#e6dec9] bg-[#f5f2ea] px-4 py-2 text-xs font-semibold text-[#17234d] shadow-sm transition-colors hover:bg-white whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Return to Passport</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      {!adminSessionToken ? (
        <main className="mx-auto my-auto w-full max-w-md py-10">
          <div className="rounded-[12px] border border-[#d6ccb8] bg-[#f5f2ea] p-6 text-[#1f1c18] shadow-[0_24px_48px_rgba(7,26,16,0.42)] sm:p-7">
            <div className="flex items-center gap-2.5 border-b border-[#1f1c18]/12 pb-3.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#22357a] text-white">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-condensed text-2xl font-extrabold leading-none text-[#17234d]">
                  {adminStatus?.configured ? 'ADMIN SECURITY GATE' : 'FIRST-RUN ADMIN SETUP'}
                </h2>
                <p className="mt-0.5 font-mono text-[10px] tracking-[0.12em] text-[#6d6456]">
                  DUAL-LAYER VERIFICATION
                </p>
              </div>
            </div>

            {/* Layer 1: Optional / Dual-Layer Google Identity */}
            <div className="mt-4 flex items-center justify-between gap-3 rounded-[8px] border border-[#1f1c18]/12 bg-[#ece7da]/70 px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="font-mono text-[10px] font-semibold tracking-[0.12em] text-[#635b4e]">
                  GOOGLE IDENTITY LAYER
                </p>
                <p className="truncate text-xs font-semibold text-[#1f1c18]">
                  {user ? user.email : 'Not signed in (optional)'}
                </p>
              </div>
              {!user && (
                <button
                  type="button"
                  onClick={onGoogleSignIn}
                  disabled={authBusy}
                  className="shrink-0 cursor-pointer rounded-[6px] border border-[#22357a]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#22357a] hover:bg-[#eef2ff] whitespace-nowrap"
                >
                  {authBusy ? 'Signing in...' : 'Sign in'}
                </button>
              )}
            </div>

            {statusLoading ? (
              <p className="py-8 text-center font-mono text-xs text-[#6d6456]">
                Checking administrator configuration...
              </p>
            ) : !adminStatus?.configured ? (
              <form onSubmit={handleClaimSubmit} className="mt-5 space-y-4">
                <p className="text-xs leading-relaxed text-[#575045]">
                  No administrator passcode has been claimed yet. Set your master passcode once to
                  lock setup permanently (stored as a salted scrypt hash on the server).
                </p>
                <div>
                  <label
                    htmlFor="admin-claim-passcode"
                    className="block font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5e564a]"
                  >
                    Create Admin Passcode (min 8 chars)
                  </label>
                  <input
                    id="admin-claim-passcode"
                    type="password"
                    required
                    minLength={8}
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder="Enter strong passcode"
                    className="mt-1.5 w-full rounded-[7px] border border-[#c5baa6] bg-[#fdfbf6] px-3.5 py-2.5 text-sm text-[#1f1c18] focus:border-[#22357a] focus:outline-none focus:ring-2 focus:ring-[#22357a]/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="admin-claim-confirm"
                    className="block font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5e564a]"
                  >
                    Confirm Admin Passcode
                  </label>
                  <input
                    id="admin-claim-confirm"
                    type="password"
                    required
                    minLength={8}
                    value={confirmPasscode}
                    onChange={(e) => setConfirmPasscode(e.target.value)}
                    placeholder="Re-enter passcode"
                    className="mt-1.5 w-full rounded-[7px] border border-[#c5baa6] bg-[#fdfbf6] px-3.5 py-2.5 text-sm text-[#1f1c18] focus:border-[#22357a] focus:outline-none focus:ring-2 focus:ring-[#22357a]/20"
                  />
                </div>
                {gateError && (
                  <p role="alert" className="font-mono text-xs font-semibold text-[#b53226]">
                    {gateError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={gateBusy}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[#22357a] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#19285e] disabled:opacity-60"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>{gateBusy ? 'Securing Admin Vault...' : 'Claim & Lock Admin Passcode'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleUnlockSubmit} className="mt-5 space-y-4">
                <p className="text-xs leading-relaxed text-[#575045]">
                  Enter your server-verified administrator passcode to manage encrypted gift cards
                  and holder PIN lockouts.
                </p>
                <div>
                  <label
                    htmlFor="admin-unlock-passcode"
                    className="block font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5e564a]"
                  >
                    Administrator Passcode
                  </label>
                  <input
                    id="admin-unlock-passcode"
                    type="password"
                    required
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder="Enter admin passcode"
                    className="mt-1.5 w-full rounded-[7px] border border-[#c5baa6] bg-[#fdfbf6] px-3.5 py-2.5 text-sm text-[#1f1c18] focus:border-[#22357a] focus:outline-none focus:ring-2 focus:ring-[#22357a]/20"
                  />
                </div>
                {gateError && (
                  <p role="alert" className="font-mono text-xs font-semibold text-[#b53226]">
                    {gateError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={gateBusy}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[#22357a] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#19285e] disabled:opacity-60"
                >
                  <Unlock className="h-4 w-4" />
                  <span>{gateBusy ? 'Verifying...' : 'Unlock Admin Dashboard'}</span>
                </button>
              </form>
            )}
          </div>
        </main>
      ) : (
        <main className="mt-6 flex-1 space-y-6 pb-8">
          {/* Action Banner */}
          {actionBanner && (
            <div
              role="status"
              className={`rounded-[8px] border px-4 py-3 text-xs font-medium shadow-sm ${
                actionBanner.type === 'ok'
                  ? 'border-[#b9dec6] bg-[#ebf7ef] text-[#174d2c]'
                  : 'border-[#f0c0ba] bg-[#fdf0ee] text-[#9b271c]'
              }`}
            >
              {actionBanner.text}
            </div>
          )}

          {/* Top Summary Strip & Section Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-[10px] border border-[#d6ccb8] bg-[#f5f2ea] px-5 py-4 text-[#1f1c18] shadow-md">
            <div className="flex flex-wrap items-center gap-6 font-mono text-xs">
              <div>
                <p className="text-[10px] tracking-[0.14em] text-[#6d6456]">ASSIGNED</p>
                <p className="mt-0.5 text-xl font-bold text-[#17234d] tabular-nums">
                  {totalAssigned}
                </p>
              </div>
              <span aria-hidden="true" className="h-8 w-px bg-[#1f1c18]/12" />
              <div>
                <p className="text-[10px] tracking-[0.14em] text-[#6d6456]">REDEEMED</p>
                <p className="mt-0.5 text-xl font-bold text-[#216640] tabular-nums">
                  {totalRedeemed}
                </p>
              </div>
              <span aria-hidden="true" className="h-8 w-px bg-[#1f1c18]/12" />
              <div>
                <p className="text-[10px] tracking-[0.14em] text-[#6d6456]">REGISTERED HOLDERS</p>
                <p className="mt-0.5 text-xl font-bold text-[#1f1c18] tabular-nums">
                  {users.length}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 rounded-[8px] bg-[#e6dfd0] p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('cards')}
                  className={`cursor-pointer rounded-[6px] px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeTab === 'cards'
                      ? 'bg-[#22357a] text-white shadow-xs'
                      : 'text-[#4c453a] hover:text-[#1f1c18]'
                  }`}
                >
                  Gift Card Vault
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('users')}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[6px] px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeTab === 'users'
                      ? 'bg-[#22357a] text-white shadow-xs'
                      : 'text-[#4c453a] hover:text-[#1f1c18]'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>Holder Security</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => void loadDashboardData(adminSessionToken)}
                disabled={dataLoading}
                aria-label="Refresh admin data"
                className="cursor-pointer rounded-[7px] border border-[#c5baa6] bg-[#fdfbf6] p-2 text-[#474139] hover:bg-white disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${dataLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {activeTab === 'cards' ? (
            <div className="grid gap-6 lg:grid-cols-12">
              {/* Left Column: Assign New Encrypted Gift Card */}
              <section className="rounded-[12px] border border-[#d6ccb8] bg-[#f5f2ea] p-5 text-[#1f1c18] shadow-md lg:col-span-4">
                <h2 className="font-condensed text-2xl font-extrabold tracking-[0.04em] text-[#17234d]">
                  ASSIGN NEW GIFT CARD
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#5e564a]">
                  Secret redeem codes are encrypted immediately with AES-256-GCM and checked
                  against SHA-256 digests to prevent duplicate issuance.
                </p>

                <form onSubmit={handleAssignCard} className="mt-4 space-y-3.5">
                  <div>
                    <label
                      htmlFor="assign-email"
                      className="block font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5e564a]"
                    >
                      Recipient Email
                    </label>
                    <input
                      id="assign-email"
                      type="email"
                      required
                      value={recipientEmail}
                      onChange={(e) => setRecipientEmail(e.target.value)}
                      placeholder="member@example.com"
                      className="mt-1 w-full rounded-[7px] border border-[#c5baa6] bg-[#fdfbf6] px-3 py-2 text-sm text-[#1f1c18] focus:border-[#22357a] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="assign-brand"
                      className="block font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5e564a]"
                    >
                      Brand Name
                    </label>
                    <input
                      id="assign-brand"
                      type="text"
                      required
                      maxLength={80}
                      value={brandName}
                      onChange={(e) => setBrandName(e.target.value)}
                      placeholder="Amazon, Apple, Steam, Uber..."
                      className="mt-1 w-full rounded-[7px] border border-[#c5baa6] bg-[#fdfbf6] px-3 py-2 text-sm text-[#1f1c18] focus:border-[#22357a] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="col-span-2">
                      <label
                        htmlFor="assign-amount"
                        className="block font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5e564a]"
                      >
                        Amount
                      </label>
                      <input
                        id="assign-amount"
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="50.00"
                        className="mt-1 w-full rounded-[7px] border border-[#c5baa6] bg-[#fdfbf6] px-3 py-2 font-mono text-sm text-[#1f1c18] tabular-nums focus:border-[#22357a] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="assign-currency"
                        className="block font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5e564a]"
                      >
                        Currency
                      </label>
                      <select
                        id="assign-currency"
                        value={currency}
                        onChange={(e) => setCurrency(e.target.value)}
                        className="mt-1 w-full rounded-[7px] border border-[#c5baa6] bg-[#fdfbf6] px-2.5 py-2 font-mono text-sm text-[#1f1c18] focus:border-[#22357a] focus:outline-none"
                      >
                        <option value="USD">USD</option>
                        <option value="EUR">EUR</option>
                        <option value="GBP">GBP</option>
                        <option value="CAD">CAD</option>
                        <option value="AUD">AUD</option>
                        <option value="INR">INR</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="assign-code"
                      className="block font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5e564a]"
                    >
                      Secret Redeem Code
                    </label>
                    <input
                      id="assign-code"
                      type="text"
                      required
                      minLength={4}
                      maxLength={256}
                      value={secretCode}
                      onChange={(e) => setSecretCode(e.target.value)}
                      placeholder="XXXX-XXXX-XXXX-XXXX"
                      className="mt-1 w-full rounded-[7px] border border-[#c5baa6] bg-[#fdfbf6] px-3 py-2 font-mono text-sm text-[#1f1c18] focus:border-[#22357a] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="assign-note"
                      className="block font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5e564a]"
                    >
                      Optional Note
                    </label>
                    <input
                      id="assign-note"
                      type="text"
                      maxLength={240}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Q1 milestone reward"
                      className="mt-1 w-full rounded-[7px] border border-[#c5baa6] bg-[#fdfbf6] px-3 py-2 text-sm text-[#1f1c18] focus:border-[#22357a] focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={assignBusy}
                    className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[#22357a] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#19285e] disabled:opacity-60"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{assignBusy ? 'Encrypting & Assigning...' : 'Encrypt & Assign Reward'}</span>
                  </button>
                </form>
              </section>

              {/* Right Column: Assigned & Redeemed Gift Cards Ledger */}
              <section className="rounded-[12px] border border-[#d6ccb8] bg-[#f5f2ea] p-5 text-[#1f1c18] shadow-md lg:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1f1c18]/12 pb-3.5">
                  <div>
                    <h2 className="font-condensed text-2xl font-extrabold tracking-[0.04em] text-[#17234d]">
                      ISSUED GIFT CARD LEDGER
                    </h2>
                    <p className="font-mono text-[10px] text-[#6d6456]">
                      PLAINTEXT CODES ARE NEVER RETURNED IN LIST RESPONSES
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#7a7162]" />
                      <input
                        type="search"
                        aria-label="Search gift cards by email or brand"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search email or brand..."
                        className="w-48 rounded-[7px] border border-[#c5baa6] bg-[#fdfbf6] py-1.5 pr-3 pl-8 text-xs text-[#1f1c18] focus:border-[#22357a] focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center gap-1 rounded-[7px] bg-[#e6dfd0] p-0.5">
                      {(['ALL', 'ASSIGNED', 'REDEEMED'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setStatusFilter(st)}
                          className={`cursor-pointer rounded-[5px] px-2.5 py-1 font-mono text-[10px] font-semibold transition-colors ${
                            statusFilter === st
                              ? 'bg-white text-[#17234d] shadow-xs'
                              : 'text-[#5b5347] hover:text-[#1f1c18]'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {cards.length === 0 ? (
                  <div className="py-12 text-center">
                    <p className="font-mono text-xs font-semibold text-[#5b5347]">
                      No gift cards match the current filter.
                    </p>
                    <p className="mt-1 text-xs text-[#7a7162]">
                      Assign a real gift card on the left to populate the encrypted vault.
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#1f1c18]/15 font-mono text-[10px] tracking-[0.12em] text-[#6d6456]">
                          <th className="py-2.5 pr-3 font-semibold">BRAND / MASK</th>
                          <th className="py-2.5 pr-3 font-semibold">RECIPIENT</th>
                          <th className="py-2.5 pr-3 font-semibold text-right">VALUE</th>
                          <th className="py-2.5 pr-3 font-semibold">STATUS</th>
                          <th className="py-2.5 pr-3 font-semibold">REDEEMED AT</th>
                          <th className="py-2.5 text-right font-semibold">ACTION</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1f1c18]/10">
                        {cards.map((card) => (
                          <tr key={card.id} className="align-middle">
                            <td className="py-3 pr-3">
                              <p className="font-semibold text-[#17234d]">{card.brand}</p>
                              <p className="font-mono text-[10px] text-[#7a7162]">
                                {card.codeHint}
                                {card.note ? ` · ${card.note}` : ''}
                              </p>
                            </td>
                            <td className="py-3 pr-3 font-mono text-[11px] text-[#2f2b25]">
                              {card.recipientEmail}
                            </td>
                            <td className="py-3 pr-3 text-right font-mono font-bold text-[#1f1c18] tabular-nums">
                              {formatCurrency(card.amount, card.currency)}
                            </td>
                            <td className="py-3 pr-3 font-mono text-[10px] font-bold">
                              <span
                                className={
                                  card.status === 'REDEEMED'
                                    ? 'text-[#216640]'
                                    : 'text-[#22357a]'
                                }
                              >
                                {card.status}
                              </span>
                            </td>
                            <td className="py-3 pr-3 font-mono text-[10px] text-[#6d6456] tabular-nums">
                              {formatTimestamp(card.redeemedAt)}
                            </td>
                            <td className="py-3 text-right">
                              {card.status === 'ASSIGNED' ? (
                                <button
                                  type="button"
                                  onClick={() => void handleRevokeCard(card)}
                                  aria-label={`Revoke ${card.brand} reward for ${card.recipientEmail}`}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-[5px] border border-[#b53226]/30 px-2.5 py-1 font-mono text-[10px] font-semibold text-[#a52b20] hover:bg-[#b53226]/8 whitespace-nowrap"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  <span>Revoke</span>
                                </button>
                              ) : (
                                <span className="font-mono text-[10px] text-[#8a8070]">
                                  Archived
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          ) : (
            /* User Security Oversight Table */
            <section className="rounded-[12px] border border-[#d6ccb8] bg-[#f5f2ea] p-5 text-[#1f1c18] shadow-md">
              <div className="border-b border-[#1f1c18]/12 pb-3.5">
                <h2 className="font-condensed text-2xl font-extrabold tracking-[0.04em] text-[#17234d]">
                  PASSPORT HOLDER SECURITY OVERSIGHT
                </h2>
                <p className="mt-0.5 text-xs text-[#5e564a]">
                  Monitor 6-digit PIN setup status, unlock failed-attempt lockouts, or reset a
                  holder&apos;s PIN if requested.
                </p>
              </div>

              {users.length === 0 ? (
                <p className="py-10 text-center font-mono text-xs text-[#6d6456]">
                  No passport holders have signed in yet.
                </p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#1f1c18]/15 font-mono text-[10px] tracking-[0.12em] text-[#6d6456]">
                        <th className="py-2.5 pr-3 font-semibold">HOLDER</th>
                        <th className="py-2.5 pr-3 font-semibold">PIN STATUS</th>
                        <th className="py-2.5 pr-3 font-semibold">ATTEMPTS</th>
                        <th className="py-2.5 pr-3 font-semibold">REWARDS</th>
                        <th className="py-2.5 text-right font-semibold">SECURITY ACTIONS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1f1c18]/10">
                      {users.map((u) => (
                        <tr key={u.uid}>
                          <td className="py-3 pr-3">
                            <p className="font-semibold text-[#17234d]">{u.displayName}</p>
                            <p className="font-mono text-[10px] text-[#6d6456]">{u.email}</p>
                          </td>
                          <td className="py-3 pr-3 font-mono text-[10px] font-bold">
                            {u.isLocked ? (
                              <span className="text-[#b53226]">LOCKED</span>
                            ) : u.hasPin ? (
                              <span className="text-[#216640]">CONFIGURED</span>
                            ) : (
                              <span className="text-[#8a6a14]">PENDING SETUP</span>
                            )}
                          </td>
                          <td className="py-3 pr-3 font-mono text-[11px] tabular-nums">
                            {u.failedAttempts} / 5 failed
                          </td>
                          <td className="py-3 pr-3 font-mono text-[11px] tabular-nums">
                            {u.redeemedCardCount} / {u.assignedCardCount} redeemed
                          </td>
                          <td className="py-3 text-right">
                            <div className="inline-flex items-center gap-2">
                              {(u.isLocked || u.failedAttempts > 0) && (
                                <button
                                  type="button"
                                  onClick={() => void handleUnlockUser(u)}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-[5px] border border-[#216640]/35 px-2.5 py-1 font-mono text-[10px] font-semibold text-[#1d5937] hover:bg-[#216640]/10 whitespace-nowrap"
                                >
                                  <Unlock className="h-3 w-3" />
                                  <span>Unlock</span>
                                </button>
                              )}
                              {u.hasPin && (
                                <button
                                  type="button"
                                  onClick={() => void handleResetUserPin(u)}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-[5px] border border-[#b53226]/30 px-2.5 py-1 font-mono text-[10px] font-semibold text-[#a52b20] hover:bg-[#b53226]/8 whitespace-nowrap"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                  <span>Reset PIN</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </main>
      )}
    </div>
  );
};
