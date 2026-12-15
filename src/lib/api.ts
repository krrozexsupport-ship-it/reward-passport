export interface UserSecurityStatus {
  uid: string;
  email: string;
  displayName: string;
  hasPin: boolean;
  failedAttempts: number;
  remainingAttempts: number;
  isLocked: boolean;
  lockedUntil: number | null;
}

export interface GiftCardItem {
  id: string;
  recipientEmail: string;
  brand: string;
  amount: number;
  currency: string;
  note: string;
  codeHint: string;
  status: 'ASSIGNED' | 'REDEEMED';
  assignedAt: string;
  assignedBy: string;
  redeemedAt: string | null;
}

export interface AdminStatusResponse {
  configured: boolean;
  mode: 'env' | 'claimed' | 'unclaimed';
  claimedAt: string | null;
  googleSignedIn: boolean;
  googleEmail: string | null;
  googleAdminAllowed: boolean;
}

export interface AdminUserItem extends UserSecurityStatus {
  assignedCardCount: number;
  redeemedCardCount: number;
  createdAt: string;
  updatedAt: string;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  data?: Record<string, unknown>;

  constructor(message: string, status: number, code?: string, data?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    idToken?: string | null;
    pinSessionToken?: string | null;
    adminSessionToken?: string | null;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.idToken) {
    headers.Authorization = `Bearer ${options.idToken}`;
  }
  if (options.pinSessionToken) {
    headers['X-PIN-Session'] = options.pinSessionToken;
  }
  if (options.adminSessionToken) {
    headers['X-Admin-Session'] = options.adminSessionToken;
  }

  const res = await fetch(path, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiError(
      typeof data.error === 'string' ? data.error : 'Request failed.',
      res.status,
      typeof data.code === 'string' ? data.code : undefined,
      data
    );
  }
  return data as T;
}

export const passportApi = {
  syncAuth: (idToken: string) =>
    apiRequest<{ status: UserSecurityStatus }>('/api/auth/sync', {
      method: 'POST',
      idToken,
    }),

  getPinStatus: (idToken: string) =>
    apiRequest<{ status: UserSecurityStatus }>('/api/pin/status', {
      idToken,
    }),

  setupPin: (idToken: string, pin: string) =>
    apiRequest<{ status: UserSecurityStatus; pinSessionToken: string; expiresInMs: number }>(
      '/api/pin/setup',
      {
        method: 'POST',
        idToken,
        body: { pin },
      }
    ),

  verifyPin: (idToken: string, pin: string) =>
    apiRequest<{ status: UserSecurityStatus; pinSessionToken: string; expiresInMs: number }>(
      '/api/pin/verify',
      {
        method: 'POST',
        idToken,
        body: { pin },
      }
    ),

  getRewards: (idToken: string, pinSessionToken: string) =>
    apiRequest<{ cards: GiftCardItem[] }>('/api/rewards', {
      idToken,
      pinSessionToken,
    }),

  revealReward: (idToken: string, pinSessionToken: string, cardId: string) =>
    apiRequest<{ card: GiftCardItem; redeemCode: string }>(
      `/api/rewards/${encodeURIComponent(cardId)}/reveal`,
      {
        method: 'POST',
        idToken,
        pinSessionToken,
      }
    ),

  getAdminStatus: (idToken?: string | null) =>
    apiRequest<AdminStatusResponse>('/api/admin/status', { idToken }),

  claimAdminPasscode: (
    passcode: string,
    confirmPasscode: string,
    idToken?: string | null
  ) =>
    apiRequest<{ adminSessionToken: string; expiresInMs: number; mode: string }>(
      '/api/admin/claim',
      {
        method: 'POST',
        idToken,
        body: { passcode, confirmPasscode },
      }
    ),

  unlockAdmin: (passcode: string, idToken?: string | null) =>
    apiRequest<{ adminSessionToken: string; expiresInMs: number; adminEmail: string }>(
      '/api/admin/unlock',
      {
        method: 'POST',
        idToken,
        body: { passcode },
      }
    ),

  adminListCards: (
    adminSessionToken: string,
    filters?: { search?: string; status?: string }
  ) => {
    const params = new URLSearchParams();
    if (filters?.search) params.set('search', filters.search);
    if (filters?.status && filters.status !== 'ALL') params.set('status', filters.status);
    const qs = params.toString();
    return apiRequest<{ cards: GiftCardItem[] }>(`/api/admin/cards${qs ? `?${qs}` : ''}`, {
      adminSessionToken,
    });
  },

  adminAssignCard: (
    adminSessionToken: string,
    payload: {
      recipientEmail: string;
      brand: string;
      amount: number;
      currency: string;
      note: string;
      secretCode: string;
    }
  ) =>
    apiRequest<{ card: GiftCardItem }>('/api/admin/cards', {
      method: 'POST',
      adminSessionToken,
      body: payload,
    }),

  adminRevokeCard: (adminSessionToken: string, cardId: string) =>
    apiRequest<{ removed: GiftCardItem }>(`/api/admin/cards/${encodeURIComponent(cardId)}`, {
      method: 'DELETE',
      adminSessionToken,
    }),

  adminListUsers: (adminSessionToken: string) =>
    apiRequest<{ users: AdminUserItem[] }>('/api/admin/users', {
      adminSessionToken,
    }),

  adminUnlockUserPin: (adminSessionToken: string, uid: string) =>
    apiRequest<{ status: UserSecurityStatus }>(
      `/api/admin/users/${encodeURIComponent(uid)}/unlock-pin`,
      {
        method: 'POST',
        adminSessionToken,
      }
    ),

  adminResetUserPin: (adminSessionToken: string, uid: string) =>
    apiRequest<{ status: UserSecurityStatus }>(
      `/api/admin/users/${encodeURIComponent(uid)}/reset-pin`,
      {
        method: 'POST',
        adminSessionToken,
      }
    ),
};
