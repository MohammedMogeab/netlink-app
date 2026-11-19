/**
 * Every cache key in one place, so invalidation is greppable.
 *
 * Keys are hierarchical: invalidating `keys.cards.all` drops the list, the
 * active card and every per-card usage entry in one call, which is exactly what
 * a completed purchase needs to do.
 */
export const keys = {
  config: ['config'] as const,

  me: {
    all: ['me'] as const,
    profile: ['me', 'profile'] as const,
    devices: ['me', 'devices'] as const,
    notifications: ['me', 'notifications'] as const,
    unreadCount: ['me', 'notifications', 'unread'] as const,
    transactions: (type?: string) => ['me', 'transactions', type ?? 'all'] as const,
    transaction: (id: string) => ['me', 'transactions', 'detail', id] as const,
  },

  catalogue: {
    all: ['catalogue'] as const,
    packages: (role?: string) => ['catalogue', 'packages', role ?? 'customer'] as const,
    package: (id: string) => ['catalogue', 'packages', 'detail', id] as const,
    codeAvailability: (code: string) => ['catalogue', 'code', code] as const,

    // Keyed on both sliders, so moving either re-prices and moving back to a
    // position already seen is answered from cache rather than the network.
    quotePreview: (dataMb: number, days: number) =>
      ['catalogue', 'quote-preview', dataMb, days] as const,
    paymentMethods: ['catalogue', 'payment-methods'] as const,
  },

  orders: {
    all: ['orders'] as const,
    list: ['orders', 'list'] as const,
    detail: (id: string) => ['orders', 'detail', id] as const,
  },

  cards: {
    all: ['cards'] as const,
    list: (status?: string) => ['cards', 'list', status ?? 'all'] as const,
    detail: (id: string) => ['cards', 'detail', id] as const,
    usage: (id: string) => ['cards', 'usage', id] as const,
    active: ['cards', 'active'] as const,
  },

  network: {
    session: ['network', 'session'] as const,
  },

  supplier: {
    all: ['supplier'] as const,
    summary: ['supplier', 'summary'] as const,
    wallet: ['supplier', 'wallet'] as const,
    inventory: ['supplier', 'inventory'] as const,
    distributions: (status?: string) => ['supplier', 'distributions', status ?? 'all'] as const,
    distribution: (id: string) => ['supplier', 'distributions', 'detail', id] as const,
    customers: (search?: string) => ['supplier', 'customers', search ?? ''] as const,
    report: (from: string, to: string) => ['supplier', 'report', from, to] as const,
  },

  support: {
    faqs: ['support', 'faqs'] as const,
    tickets: ['support', 'tickets'] as const,
  },
} as const;
