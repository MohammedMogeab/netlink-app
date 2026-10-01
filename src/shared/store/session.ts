import { create } from 'zustand';
import type { Role, User } from '../../types';

interface SessionState {
  user: User | null;
  /** Chosen on the role-select screen before registration completes. */
  pendingRole: Role;
  hasSeenOnboarding: boolean;
  /**
   * False until the stored token has been checked on launch. The navigator
   * must hold on the splash while this is false, or it will flash Sign In at a
   * user who is in fact signed in.
   */
  hydrated: boolean;
  signIn: (user: User) => void;
  signOut: () => void;
  setPendingRole: (role: Role) => void;
  completeOnboarding: () => void;
  setHydrated: (hydrated: boolean) => void;
}

export const useSession = create<SessionState>((set) => ({
  user: null,
  pendingRole: 'customer',
  hasSeenOnboarding: false,
  hydrated: false,
  signIn: (user) => set({ user }),
  signOut: () => set({ user: null }),
  setPendingRole: (pendingRole) => set({ pendingRole }),
  completeOnboarding: () => set({ hasSeenOnboarding: true }),
  setHydrated: (hydrated) => set({ hydrated }),
}));
