import type {
  AdminBootstrapStatus,
  GiftCardAdminRecord,
  GiftCardPublic,
  PinStatusResponse,
  RedemptionRecord,
  RevealedGiftCard,
  UserProfile,
} from '../../shared/types';

export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;

  constructor(status: number, message: string, data: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

async function apiRequest<T>(
  url: string,
  options: {
    method?: 'GET' | 'POST' | 'DELETE';
    body?: unknown;
    firebaseIdToken?: string | null;
    pinSessionToken?: string | null;
    adminSessionToken?: string | null;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.firebaseIdToken) {
    headers.Authorization = `Bearer ${options.firebaseIdToken}`;
  }
  if (options.pinSessionToken) {
    headers['X-Pin-Session'] = options.pinSessionToken;
  }
  if (options.adminSessionToken) {
    headers['X-Admin-Session'] = options.adminSessionToken;
  }

  const response = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const message = typeof payload.error === 'string' ? payload.error : `Request failed (${response.status})`;
    throw new ApiError(response.status, message, payload);
  }

  return payload as T;
}

export const apiClient = {
  syncSession(firebaseIdToken: string) {
    return apiRequest<PinStatusResponse>('/api/auth/session', {
      method: 'POST',
      firebaseIdToken,
    });
  },

  setupPin(firebaseIdToken: string, pin: string, confirmPin: string) {
    return apiRequest<{ pinSessionToken: string; user: UserProfile }>('/api/pin/setup', {
      method: 'POST',
      firebaseIdToken,
      body: { pin, confirmPin },
    });
  },

  verifyPin(firebaseIdToken: string, pin: string) {
    return apiRequest<{ pinSessionToken: string; user: UserProfile }>('/api/pin/verify', {
      method: 'POST',
      firebaseIdToken,
      body: { pin },
    });
  },

  getMyRewards(firebaseIdToken: string, pinSessionToken: string) {
    return apiRequest<{ giftCards: GiftCardPublic[]; redemptionHistory: RedemptionRecord[] }>(
      '/api/rewards/mine',
      {
        method: 'GET',
        firebaseIdToken,
        pinSessionToken,
      },
    );
  },

  revealGiftCard(firebaseIdToken: string, pinSessionToken: string, giftCardId: string) {
    return apiRequest<RevealedGiftCard>(`/api/rewards/${encodeURIComponent(giftCardId)}/reveal`, {
      method: 'POST',
      firebaseIdToken,
      pinSessionToken,
    });
  },

  getAdminStatus() {
    return apiRequest<AdminBootstrapStatus>('/api/admin/status');
  },

  claimFirstRunAdmin(passcode: string, email?: string) {
    return apiRequest<{ adminToken: string; email: string }>('/api/admin/claim', {
      method: 'POST',
      body: { passcode, email },
    });
  },

  loginAdminPasscode(passcode: string) {
    return apiRequest<{ adminToken: string; email: string }>('/api/admin/login', {
      method: 'POST',
      body: { passcode },
    });
  },

  getAdminOverview(
    authOpts: { firebaseIdToken?: string | null; adminSessionToken?: string | null },
    searchEmail = '',
  ) {
    const query = searchEmail.trim() ? `?q=${encodeURIComponent(searchEmail.trim())}` : '';
    return apiRequest<{
      adminEmail: string;
      giftCards: GiftCardAdminRecord[];
      users: Array<UserProfile & { assignedCount: number; redeemedCount: number }>;
      redemptionHistory: RedemptionRecord[];
      stats: {
        totalUsers: number;
        totalAssigned: number;
        totalRedeemed: number;
        totalValueUsdApprox: number;
      };
    }>(`/api/admin/overview${query}`, {
      method: 'GET',
      firebaseIdToken: authOpts.firebaseIdToken,
      adminSessionToken: authOpts.adminSessionToken,
    });
  },

  assignGiftCard(
    authOpts: { firebaseIdToken?: string | null; adminSessionToken?: string | null },
    payload: {
      brand: string;
      country: string;
      currency: string;
      amount: number;
      code: string;
      userEmail: string;
      userId?: string;
      imageUrl?: string;
      expiryDate?: string;
    },
  ) {
    return apiRequest<{ giftCard: GiftCardAdminRecord; encryptedCode: string }>('/api/admin/gift-cards', {
      method: 'POST',
      firebaseIdToken: authOpts.firebaseIdToken,
      adminSessionToken: authOpts.adminSessionToken,
      body: payload,
    });
  },

  removeUnclaimedGiftCard(
    authOpts: { firebaseIdToken?: string | null; adminSessionToken?: string | null },
    giftCardId: string,
  ) {
    return apiRequest<{ removed: boolean; giftCardId: string }>(
      `/api/admin/gift-cards/${encodeURIComponent(giftCardId)}`,
      {
        method: 'DELETE',
        firebaseIdToken: authOpts.firebaseIdToken,
        adminSessionToken: authOpts.adminSessionToken,
      },
    );
  },
};
