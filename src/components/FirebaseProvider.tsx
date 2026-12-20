import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  Component,
  createContext,
  ErrorInfo,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  activateStarterSubscription,
  checkAdminDoc,
  createSelfNotification,
  createUserProfile,
  getRoleLabel,
  getUserProfile,
  MarketplaceRole,
  UserProfile,
} from '../lib/farmFirestore';
import { auth, BOOTSTRAP_ADMIN_EMAIL, googleProvider } from '../lib/firebase';

export interface AuthSessionResult {
  user: User;
  profile: UserProfile | null;
  isAdmin: boolean;
}

export interface EmailSignUpInput {
  fullName: string;
  phone: string;
  email: string;
  password: string;
  village: string;
  district: string;
  state: string;
  role: MarketplaceRole;
  organizationName?: string;
}

interface FirebaseContextValue {
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  needsOnboarding: boolean;
  loadingProfile: boolean;
  signInWithGoogle: () => Promise<AuthSessionResult>;
  signInWithEmail: (
    email: string,
    password: string
  ) => Promise<AuthSessionResult>;
  signUpWithEmail: (input: EmailSignUpInput) => Promise<AuthSessionResult>;
  resetPassword: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  completeOnboarding: (details: {
    role: MarketplaceRole;
    displayName: string;
    phone?: string;
    organizationName?: string;
    village?: string;
    district?: string;
    location?: string;
    state?: string;
  }) => Promise<AuthSessionResult>;
  refreshProfile: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export function getDashboardPathForSession(
  profile: UserProfile | null,
  isAdmin: boolean
): string {
  if (isAdmin) return '/dashboard/admin';
  if (profile?.role === 'farmer') return '/dashboard/farmer';
  return '/dashboard/retailer';
}

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(false);

  const loadProfileForUser = useCallback(
    async (
      firebaseUser: User | null
    ): Promise<{ profile: UserProfile | null; isAdmin: boolean }> => {
      if (!firebaseUser) {
        setProfile(null);
        setIsAdmin(false);
        setLoadingProfile(false);
        return { profile: null, isAdmin: false };
      }

      setLoadingProfile(true);
      try {
        const [docProfile, hasAdminDoc] = await Promise.all([
          getUserProfile(firebaseUser.uid),
          checkAdminDoc(firebaseUser.uid),
        ]);
        const bootstrapMatch =
          firebaseUser.emailVerified &&
          firebaseUser.email === BOOTSTRAP_ADMIN_EMAIL;
        const resolvedAdmin = Boolean(bootstrapMatch || hasAdminDoc);
        setProfile(docProfile);
        setIsAdmin(resolvedAdmin);
        return { profile: docProfile, isAdmin: resolvedAdmin };
      } catch {
        setProfile(null);
        setIsAdmin(false);
        return { profile: null, isAdmin: false };
      } finally {
        setLoadingProfile(false);
      }
    },
    []
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      void loadProfileForUser(firebaseUser);
    });
    return unsubscribe;
  }, [loadProfileForUser]);

  const signInWithGoogle = useCallback(async (): Promise<AuthSessionResult> => {
    const result = await signInWithPopup(auth, googleProvider);
    setUser(result.user);
    const loaded = await loadProfileForUser(result.user);
    return { user: result.user, ...loaded };
  }, [loadProfileForUser]);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthSessionResult> => {
      const result = await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );
      setUser(result.user);
      const loaded = await loadProfileForUser(result.user);
      return { user: result.user, ...loaded };
    },
    [loadProfileForUser]
  );

  const signUpWithEmail = useCallback(
    async (input: EmailSignUpInput): Promise<AuthSessionResult> => {
      const result = await createUserWithEmailAndPassword(
        auth,
        input.email.trim(),
        input.password
      );
      const firebaseUser = result.user;
      setUser(firebaseUser);

      // Set Firebase Auth display name
      await updateProfile(firebaseUser, {
        displayName: input.fullName.trim(),
      }).catch(() => undefined);

      // Create Firestore profile immediately
      await createUserProfile({
        uid: firebaseUser.uid,
        displayName: input.fullName.trim(),
        email: input.email.trim(),
        role: input.role,
        phone: input.phone.trim(),
        organizationName: input.organizationName?.trim() || '',
        village: input.village.trim(),
        district: input.district.trim(),
        location: [input.village.trim(), input.district.trim()]
          .filter(Boolean)
          .join(', '),
        state: input.state.trim(),
        photoURL: firebaseUser.photoURL ?? '',
      });

      // Best-effort onboarding records + verification email
      await Promise.allSettled([
        sendEmailVerification(firebaseUser),
        activateStarterSubscription(firebaseUser.uid, 'monthly'),
        createSelfNotification(
          firebaseUser.uid,
          'Welcome to Farm2Connect',
          `Your ${getRoleLabel(input.role)} account is ready. Please verify your email address from your inbox to unlock full verification benefits.`,
          'system'
        ),
      ]);

      const loaded = await loadProfileForUser(firebaseUser);
      return { user: firebaseUser, ...loaded };
    },
    [loadProfileForUser]
  );

  const resetPassword = useCallback(async (email: string): Promise<void> => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const resendVerificationEmail = useCallback(async (): Promise<void> => {
    const current = auth.currentUser;
    if (!current) {
      throw new Error('Please sign in first to request a verification email.');
    }
    await sendEmailVerification(current);
  }, []);

  const completeOnboarding = useCallback(
    async (details: {
      role: MarketplaceRole;
      displayName: string;
      phone?: string;
      organizationName?: string;
      village?: string;
      district?: string;
      location?: string;
      state?: string;
    }): Promise<AuthSessionResult> => {
      const current = auth.currentUser;
      if (!current || !current.email) {
        throw new Error('Please sign in first.');
      }
      await createUserProfile({
        uid: current.uid,
        displayName: details.displayName || current.displayName || 'Member',
        email: current.email,
        role: details.role,
        phone: details.phone,
        organizationName: details.organizationName,
        village: details.village,
        district: details.district,
        location: details.location,
        state: details.state,
        photoURL: current.photoURL ?? '',
      });
      await Promise.allSettled([
        activateStarterSubscription(current.uid, 'monthly'),
        createSelfNotification(
          current.uid,
          'Welcome to Farm2Connect',
          `Your ${getRoleLabel(details.role)} workspace is active. You can now manage your profile and trade directly.`,
          'system'
        ),
      ]);
      const loaded = await loadProfileForUser(current);
      return { user: current, ...loaded };
    },
    [loadProfileForUser]
  );

  const refreshProfile = useCallback(async () => {
    if (auth.currentUser) {
      await auth.currentUser.reload().catch(() => undefined);
      setUser(auth.currentUser);
    }
    await loadProfileForUser(auth.currentUser);
  }, [loadProfileForUser]);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
    setIsAdmin(false);
    setUser(null);
  }, []);

  const needsOnboarding = Boolean(
    authReady && user && !loadingProfile && !profile
  );

  return (
    <FirebaseContext.Provider
      value={{
        authReady,
        user,
        profile,
        isAdmin,
        needsOnboarding,
        loadingProfile,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        resetPassword,
        resendVerificationEmail,
        completeOnboarding,
        refreshProfile,
        signOutUser,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebaseAuth() {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebaseAuth must be used inside FirebaseProvider');
  }
  return ctx;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<
  { children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Farm2Connect ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8FAF5] text-[#123D2A] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl bg-white border border-[#123D2A]/12 p-8 text-center shadow-xl">
            <h1 className="font-display text-2xl font-bold">
              Something went wrong
            </h1>
            <p className="mt-3 text-sm text-[#466052] leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 px-6 py-2.5 rounded-full bg-[#123D2A] text-white text-sm font-semibold hover:bg-[#1B4E37] transition-colors cursor-pointer"
            >
              Reload Farm2Connect
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
