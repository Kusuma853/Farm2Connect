import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Sprout,
  Store,
  User as UserIcon,
  UtensilsCrossed,
} from 'lucide-react';
import { FormEvent, ReactNode, useMemo, useState } from 'react';
import { ASSETS } from '../data/farmData';
import { MarketplaceRole } from '../lib/farmFirestore';
import {
  AuthSessionResult,
  useFirebaseAuth,
} from './FirebaseProvider';
import { Logo } from './Logo';
import { EASE_EDITORIAL } from './MotionPrimitives';
import { ToastTone } from './ToastBanner';

const INDIAN_STATES = [
  'Andhra Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Tamil Nadu',
  'Telangana',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
];

function mapFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';
  const message =
    error instanceof Error ? error.message : 'Authentication failed.';

  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password should be at least 6 characters long.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please double-check and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error detected. Check your connection and try again.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in window was closed before completing.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not yet enabled in Firebase Console. Open Authentication → Sign-in method in your Firebase project to turn on Email/Password, or use Continue with Google for now.';
    default:
      if (message.includes('operation-not-allowed')) {
        return 'Email/Password sign-in is not yet enabled in Firebase Console. Turn on Email/Password under Authentication → Sign-in method, or use Continue with Google.';
      }
      if (message.includes('popup-closed-by-user')) {
        return 'Google sign-in window was closed before completing.';
      }
      return message;
  }
}

function getPasswordStrength(pw: string): {
  score: number;
  label: string;
  color: string;
} {
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 10) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score += 1;

  if (!pw) return { score: 0, label: '', color: 'bg-[#123D2A]/12' };
  if (score <= 1) return { score: 1, label: 'Weak', color: 'bg-red-500' };
  if (score === 2) return { score: 2, label: 'Fair', color: 'bg-amber-500' };
  if (score === 3) return { score: 3, label: 'Good', color: 'bg-[#4CAF50]' };
  return { score: 4, label: 'Strong', color: 'bg-[#123D2A]' };
}

function GoogleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M21.8 12.23c0-.72-.06-1.41-.18-2.07H12v3.92h5.5a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.49Z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.76 0 5.07-.91 6.76-2.48l-3.3-2.56c-.91.61-2.08.98-3.46.98-2.66 0-4.91-1.8-5.71-4.21H2.88v2.64A10 10 0 0 0 12 22Z"
      />
      <path
        fill="#FBBC05"
        d="M6.29 13.73a6 6 0 0 1 0-3.46V7.63H2.88a10 10 0 0 0 0 8.74l3.41-2.64Z"
      />
      <path
        fill="#EA4335"
        d="M12 6.06c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.07 2.99 14.76 2 12 2A10 10 0 0 0 2.88 7.63l3.41 2.64C7.09 7.86 9.34 6.06 12 6.06Z"
      />
    </svg>
  );
}

interface AuthShellProps {
  title: string;
  subtitle: string;
  onNavigate: (path: string) => void;
  children: ReactNode;
  wide?: boolean;
}

function AuthShell({
  title,
  subtitle,
  onNavigate,
  children,
  wide = false,
}: AuthShellProps) {
  return (
    <div className="min-h-screen bg-[#F8FAF5] text-[#123D2A] grid lg:grid-cols-12">
      {/* Left editorial showcase panel */}
      <aside className="hidden lg:flex lg:col-span-5 relative overflow-hidden bg-[#123D2A] text-[#F8FAF5] flex-col justify-between p-10 xl:p-12">
        <img
          src={ASSETS.heroFarmland}
          alt="Aerial view of lush green Indian farmland"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#0B261A]/82 via-[#123D2A]/70 to-[#0B261A]/95"
        />
        <div
          aria-hidden="true"
          className="ambient-drift pointer-events-none absolute -bottom-24 -left-24 w-80 h-80 rounded-full bg-[#B7E36A]/18 blur-[110px]"
        />

        <div className="relative z-10 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B7E36A] rounded-lg"
          >
            <Logo tone="light" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/85 hover:text-[#B7E36A] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </button>
        </div>

        <div className="relative z-10 my-auto py-12">
          <p className="text-xs font-semibold text-[#B7E36A] mb-3">
            Direct Farm Trade
          </p>
          <h2 className="font-display text-3xl xl:text-4xl font-bold leading-[1.1] tracking-tight text-white">
            From Farm to Market. Without the Middleman.
          </h2>
          <p className="mt-4 text-sm text-white/78 leading-relaxed max-w-[38ch]">
            Connect directly with verified growers, retail stores, and bulk
            hospitality buyers across India using live harvest lots and fair
            negotiation.
          </p>

          <div className="mt-9 space-y-4 border-t border-white/15 pt-7">
            {[
              {
                title: 'Verified Trade Profiles',
                desc: 'Role-secured dashboards for farmers, retailers, and bulk kitchens.',
              },
              {
                title: 'Direct Offer Negotiation',
                desc: 'Lock prices, pickup windows, and order quantities transparently.',
              },
              {
                title: 'Permanent Cloud Records',
                desc: 'Every harvest lot, conversation, and order synced in real time.',
              },
            ].map((item) => (
              <div key={item.title} className="flex items-start gap-3">
                <CheckCircle2 className="w-4 h-4 text-[#B7E36A] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-white">{item.title}</p>
                  <p className="text-xs text-white/68 mt-0.5">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-xs text-white/60">
          <ShieldCheck className="w-4 h-4 text-[#B7E36A]" />
          <span>Protected by Firebase Authentication & Role Security Rules</span>
        </div>
      </aside>

      {/* Right form canvas */}
      <main className="lg:col-span-7 flex flex-col justify-between px-5 sm:px-10 py-8 sm:py-10">
        {/* Mobile header */}
        <div className="flex items-center justify-between lg:hidden mb-6">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="cursor-pointer"
          >
            <Logo tone="dark" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#123D2A] hover:text-[#4CAF50] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Home</span>
          </button>
        </div>

        <div
          className={`w-full mx-auto my-auto ${wide ? 'max-w-2xl' : 'max-w-md'}`}
        >
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, ease: EASE_EDITORIAL }}
          >
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#123D2A]">
              {title}
            </h1>
            <p className="mt-2.5 text-sm text-[#466052] leading-relaxed">
              {subtitle}
            </p>
            <div className="mt-7">{children}</div>
          </motion.div>
        </div>

        <p className="mt-8 text-center lg:text-left text-xs text-[#466052]/75">
          © {new Date().getFullYear()} Farm2Connect · Built for Indian Agriculture
        </p>
      </main>
    </div>
  );
}

interface AuthPageProps {
  onNavigate: (path: string) => void;
  onAuthSuccess: (result: AuthSessionResult, notice: string) => void;
  onToast: (tone: ToastTone, title: string, description?: string) => void;
}

// ---------------------------------------------------------------------------
// 1. LOGIN PAGE
// ---------------------------------------------------------------------------
export function LoginPage({
  onNavigate,
  onAuthSuccess,
  onToast,
}: AuthPageProps) {
  const { signInWithEmail, signInWithGoogle } = useFirebaseAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setBusy(true);
    try {
      const result = await signInWithEmail(email, password);
      onAuthSuccess(result, 'Signed in successfully.');
    } catch (err) {
      const friendly = mapFirebaseAuthError(err);
      setError(friendly);
      onToast('error', 'Sign-in failed', friendly);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setGoogleBusy(true);
    try {
      const result = await signInWithGoogle();
      if (result.profile) {
        onAuthSuccess(result, 'Signed in with Google.');
      }
    } catch (err) {
      const friendly = mapFirebaseAuthError(err);
      setError(friendly);
      onToast('error', 'Google sign-in failed', friendly);
    } finally {
      setGoogleBusy(false);
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to access your Farmer, Retailer, or Admin dashboard and manage active harvest trades."
      onNavigate={onNavigate}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label
            htmlFor="login-email"
            className="block text-xs font-semibold text-[#123D2A] mb-1.5"
          >
            Email address
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-[#466052]/70 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full pl-11 pr-4 py-3 rounded-xl bg-white border border-[#123D2A]/16 text-sm text-[#123D2A] placeholder:text-[#466052]/50 focus:outline-none focus:ring-2 focus:ring-[#4CAF50] transition-shadow"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="login-password"
              className="text-xs font-semibold text-[#123D2A]"
            >
              Password
            </label>
            <button
              type="button"
              onClick={() => onNavigate('/forgot-password')}
              className="text-xs font-semibold text-[#4CAF50] hover:text-[#123D2A] transition-colors cursor-pointer"
            >
              Forgot password?
            </button>
          </div>
          <div className="relative">
            <Lock className="w-4 h-4 text-[#466052]/70 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full pl-11 pr-11 py-3 rounded-xl bg-white border border-[#123D2A]/16 text-sm text-[#123D2A] placeholder:text-[#466052]/50 focus:outline-none focus:ring-2 focus:ring-[#4CAF50] transition-shadow"
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-[#466052] hover:text-[#123D2A] cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-medium text-red-800 leading-relaxed"
          >
            {error}
          </div>
        )}

        <motion.button
          type="submit"
          whileTap={{ scale: 0.98 }}
          disabled={busy || googleBusy}
          className="w-full py-3.5 rounded-full bg-[#123D2A] text-[#F8FAF5] text-sm font-semibold hover:bg-[#1B4E37] disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center justify-center gap-2 shadow-[0_14px_30px_-14px_rgba(18,61,42,0.55)]"
        >
          {busy ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-[#B7E36A]" />
              <span>Signing in...</span>
            </>
          ) : (
            <>
              <span>Sign In</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </motion.button>
      </form>

      <div className="my-6 flex items-center gap-3">
        <div className="h-px flex-1 bg-[#123D2A]/12" />
        <span className="text-[11px] font-medium uppercase tracking-wider text-[#466052]/75">
          or continue with
        </span>
        <div className="h-px flex-1 bg-[#123D2A]/12" />
      </div>

      <button
        type="button"
        disabled={busy || googleBusy}
        onClick={handleGoogle}
        className="w-full py-3 rounded-full bg-white border border-[#123D2A]/16 text-sm font-semibold text-[#123D2A] hover:bg-[#EFF4E9] disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center justify-center gap-2.5"
      >
        {googleBusy ? (
          <Loader2 className="w-4 h-4 animate-spin text-[#4CAF50]" />
        ) : (
          <GoogleIcon />
        )}
        <span>{googleBusy ? 'Connecting...' : 'Continue with Google'}</span>
      </button>

      <p className="mt-7 text-center text-sm text-[#466052]">
        New to Farm2Connect?{' '}
        <button
          type="button"
          onClick={() => onNavigate('/register')}
          className="font-semibold text-[#123D2A] underline underline-offset-4 hover:text-[#4CAF50] cursor-pointer"
        >
          Create an account
        </button>
      </p>
    </AuthShell>
  );
}

// ---------------------------------------------------------------------------
// 2. REGISTRATION PAGE
// ---------------------------------------------------------------------------
const ROLE_CARDS: {
  id: MarketplaceRole;
  title: string;
  desc: string;
  orgPlaceholder: string;
  orgLabel: string;
  Icon: typeof Sprout;
}[] = [
  {
    id: 'farmer',
    title: 'Farmer',
    desc: 'List harvests, receive direct offers, and keep 100% of fair value.',
    orgLabel: 'Farm or FPO name (optional)',
    orgPlaceholder: 'e.g. Sahyadri Ridge Farms',
    Icon: Sprout,
  },
  {
    id: 'retailer',
    title: 'Retailer',
    desc: 'Source fresh graded produce straight from verified growers.',
    orgLabel: 'Store or business name (optional)',
    orgPlaceholder: 'e.g. FreshBasket Retail',
    Icon: Store,
  },
  {
    id: 'bulk_buyer',
    title: 'Restaurant / Bulk Buyer',
    desc: 'Lock consistent bulk lots for kitchens, hotels, and catering.',
    orgLabel: 'Restaurant or company name (optional)',
    orgPlaceholder: 'e.g. Spice Route Kitchens',
    Icon: UtensilsCrossed,
  },
];

interface RegisterPageProps extends AuthPageProps {
  defaultRole?: MarketplaceRole;
}

export function RegisterPage({
  defaultRole = 'farmer',
  onNavigate,
  onAuthSuccess,
  onToast,
}: RegisterPageProps) {
  const { signUpWithEmail, signInWithGoogle } = useFirebaseAuth();
  const [role, setRole] = useState<MarketplaceRole>(defaultRole);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [village, setVillage] = useState('');
  const [district, setDistrict] = useState('');
  const [stateName, setStateName] = useState('Maharashtra');
  const [organizationName, setOrganizationName] = useState('');
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const strength = useMemo(() => getPasswordStrength(password), [password]);
  const selectedRoleCard =
    ROLE_CARDS.find((r) => r.id === role) ?? ROLE_CARDS[0];

  const validate = () => {
    const next: Record<string, string> = {};
    if (fullName.trim().length < 2) {
      next.fullName = 'Enter your full name (at least 2 characters).';
    }
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 13) {
      next.phone = 'Enter a valid 10-digit mobile number.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = 'Enter a valid email address.';
    }
    if (password.length < 6) {
      next.password = 'Password must be at least 6 characters.';
    }
    if (village.trim().length < 2) {
      next.village = 'Enter your village or locality.';
    }
    if (district.trim().length < 2) {
      next.district = 'Enter your district.';
    }
    if (!stateName.trim()) {
      next.state = 'Select your state.';
    }
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!validate()) return;

    setBusy(true);
    try {
      const result = await signUpWithEmail({
        fullName: fullName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        password,
        village: village.trim(),
        district: district.trim(),
        state: stateName.trim(),
        role,
        organizationName: organizationName.trim(),
      });
      onAuthSuccess(
        result,
        'Account created! A verification email has been sent to your inbox.'
      );
    } catch (err) {
      const friendly = mapFirebaseAuthError(err);
      setError(friendly);
      onToast('error', 'Registration failed', friendly);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setGoogleBusy(true);
    try {
      const result = await signInWithGoogle();
      if (result.profile) {
        onAuthSuccess(result, 'Signed in with Google.');
      }
    } catch (err) {
      const friendly = mapFirebaseAuthError(err);
      setError(friendly);
      onToast('error', 'Google sign-in failed', friendly);
    } finally {
      setGoogleBusy(false);
    }
  };

  return (
    <AuthShell
      title="Create your account"
      subtitle="Join India's direct farm-to-market network. Choose your role and complete your profile to get started."
      onNavigate={onNavigate}
      wide
    >
      {/* Animated Role Selection Cards */}
      <div className="mb-6">
        <p className="text-xs font-semibold text-[#123D2A] mb-2.5">
          Select your role
        </p>
        <div
          className="grid grid-cols-1 sm:grid-cols-3 gap-3"
          role="radiogroup"
          aria-label="Account role"
        >
          {ROLE_CARDS.map((card) => {
            const active = role === card.id;
            const Icon = card.Icon;
            return (
              <motion.button
                key={card.id}
                type="button"
                role="radio"
                aria-checked={active}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                transition={{ duration: 0.2, ease: EASE_EDITORIAL }}
                onClick={() => setRole(card.id)}
                className={`relative rounded-2xl p-4 text-left border transition-colors cursor-pointer overflow-hidden ${
                  active
                    ? 'border-[#123D2A] text-[#F8FAF5] shadow-[0_14px_30px_-16px_rgba(18,61,42,0.55)]'
                    : 'bg-white border-[#123D2A]/14 text-[#123D2A] hover:border-[#4CAF50]'
                }`}
              >
                {active && (
                  <motion.div
                    layoutId="register-role-bg"
                    transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                    className="absolute inset-0 bg-[#123D2A]"
                  />
                )}
                <div className="relative z-10">
                  <div className="flex items-center justify-between mb-3">
                    <motion.div
                      animate={active ? { rotate: [0, -8, 6, 0], scale: 1.08 } : { scale: 1 }}
                      transition={{ duration: 0.45 }}
                      className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                        active ? 'bg-[#B7E36A] text-[#123D2A]' : 'bg-[#EFF4E9] text-[#123D2A]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </motion.div>
                    {active && (
                      <CheckCircle2 className="w-4 h-4 text-[#B7E36A]" />
                    )}
                  </div>
                  <p className="font-display text-sm font-bold leading-tight">
                    {card.title}
                  </p>
                  <p
                    className={`mt-1 text-[11px] leading-relaxed ${
                      active ? 'text-white/76' : 'text-[#466052]'
                    }`}
                  >
                    {card.desc}
                  </p>
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {/* Row 1: Full Name & Mobile */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="reg-name"
              className="block text-xs font-semibold text-[#123D2A] mb-1.5"
            >
              Full name *
            </label>
            <div className="relative">
              <UserIcon className="w-4 h-4 text-[#466052]/70 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="reg-name"
                type="text"
                autoComplete="name"
                required
                maxLength={80}
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (fieldErrors.fullName)
                    setFieldErrors((p) => ({ ...p, fullName: '' }));
                }}
                placeholder="Rajesh Patil"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white border border-[#123D2A]/16 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
              />
            </div>
            {fieldErrors.fullName && (
              <p className="mt-1 text-[11px] font-medium text-red-700">
                {fieldErrors.fullName}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="reg-phone"
              className="block text-xs font-semibold text-[#123D2A] mb-1.5"
            >
              Mobile number *
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-[#466052]/70 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="reg-phone"
                type="tel"
                autoComplete="tel"
                required
                maxLength={20}
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (fieldErrors.phone)
                    setFieldErrors((p) => ({ ...p, phone: '' }));
                }}
                placeholder="+91 98220 12345"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white border border-[#123D2A]/16 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
              />
            </div>
            {fieldErrors.phone && (
              <p className="mt-1 text-[11px] font-medium text-red-700">
                {fieldErrors.phone}
              </p>
            )}
          </div>
        </div>

        {/* Row 2: Email & Password */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="reg-email"
              className="block text-xs font-semibold text-[#123D2A] mb-1.5"
            >
              Email address *
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#466052]/70 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="reg-email"
                type="email"
                autoComplete="email"
                required
                maxLength={160}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email)
                    setFieldErrors((p) => ({ ...p, email: '' }));
                }}
                placeholder="you@example.com"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white border border-[#123D2A]/16 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
              />
            </div>
            {fieldErrors.email && (
              <p className="mt-1 text-[11px] font-medium text-red-700">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="reg-password"
              className="block text-xs font-semibold text-[#123D2A] mb-1.5"
            >
              Password *
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#466052]/70 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password)
                    setFieldErrors((p) => ({ ...p, password: '' }));
                }}
                placeholder="Minimum 6 characters"
                className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-white border border-[#123D2A]/16 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#466052] hover:text-[#123D2A] cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            {password && (
              <div className="mt-1.5 flex items-center gap-2">
                <div className="flex-1 grid grid-cols-4 gap-1 h-1">
                  {[1, 2, 3, 4].map((seg) => (
                    <span
                      key={seg}
                      className={`rounded-full transition-colors ${
                        seg <= strength.score
                          ? strength.color
                          : 'bg-[#123D2A]/10'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-[10px] font-semibold text-[#466052] min-w-[38px] text-right">
                  {strength.label}
                </span>
              </div>
            )}
            {fieldErrors.password && (
              <p className="mt-1 text-[11px] font-medium text-red-700">
                {fieldErrors.password}
              </p>
            )}
          </div>
        </div>

        {/* Row 3: Village, District, State */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="reg-village"
              className="block text-xs font-semibold text-[#123D2A] mb-1.5"
            >
              Village / Area *
            </label>
            <div className="relative">
              <MapPin className="w-4 h-4 text-[#466052]/70 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="reg-village"
                type="text"
                required
                maxLength={80}
                value={village}
                onChange={(e) => {
                  setVillage(e.target.value);
                  if (fieldErrors.village)
                    setFieldErrors((p) => ({ ...p, village: '' }));
                }}
                placeholder="Pimpalgaon"
                className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-white border border-[#123D2A]/16 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
              />
            </div>
            {fieldErrors.village && (
              <p className="mt-1 text-[11px] font-medium text-red-700">
                {fieldErrors.village}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="reg-district"
              className="block text-xs font-semibold text-[#123D2A] mb-1.5"
            >
              District *
            </label>
            <input
              id="reg-district"
              type="text"
              required
              maxLength={80}
              value={district}
              onChange={(e) => {
                setDistrict(e.target.value);
                if (fieldErrors.district)
                  setFieldErrors((p) => ({ ...p, district: '' }));
              }}
              placeholder="Nashik"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#123D2A]/16 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
            />
            {fieldErrors.district && (
              <p className="mt-1 text-[11px] font-medium text-red-700">
                {fieldErrors.district}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="reg-state"
              className="block text-xs font-semibold text-[#123D2A] mb-1.5"
            >
              State *
            </label>
            <select
              id="reg-state"
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#123D2A]/16 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
            >
              {INDIAN_STATES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            {fieldErrors.state && (
              <p className="mt-1 text-[11px] font-medium text-red-700">
                {fieldErrors.state}
              </p>
            )}
          </div>
        </div>

        {/* Optional org/farm name */}
        <div>
          <label
            htmlFor="reg-org"
            className="block text-xs font-semibold text-[#123D2A] mb-1.5"
          >
            {selectedRoleCard.orgLabel}
          </label>
          <input
            id="reg-org"
            type="text"
            maxLength={100}
            value={organizationName}
            onChange={(e) => setOrganizationName(e.target.value)}
            placeholder={selectedRoleCard.orgPlaceholder}
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#123D2A]/16 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
          />
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-medium text-red-800 leading-relaxed"
          >
            {error}
          </div>
        )}

        <motion.button
          type="submit"
          whileTap={{ scale: 0.98 }}
          disabled={busy || googleBusy}
          className="w-full py-3.5 rounded-full bg-[#123D2A] text-[#F8FAF5] text-sm font-semibold hover:bg-[#1B4E37] disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center justify-center gap-2 shadow-[0_14px_30px_-14px_rgba(18,61,42,0.55)]"
        >
          {busy ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-[#B7E36A]" />
              <span>Creating your account...</span>
            </>
          ) : (
            <>
              <span>Create {selectedRoleCard.title} Account</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </motion.button>
      </form>

      <div className="my-5 flex items-center gap-3">
        <div className="h-px flex-1 bg-[#123D2A]/12" />
        <span className="text-[11px] font-medium uppercase tracking-wider text-[#466052]/75">
          or register faster
        </span>
        <div className="h-px flex-1 bg-[#123D2A]/12" />
      </div>

      <button
        type="button"
        disabled={busy || googleBusy}
        onClick={handleGoogle}
        className="w-full py-3 rounded-full bg-white border border-[#123D2A]/16 text-sm font-semibold text-[#123D2A] hover:bg-[#EFF4E9] disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center justify-center gap-2.5"
      >
        {googleBusy ? (
          <Loader2 className="w-4 h-4 animate-spin text-[#4CAF50]" />
        ) : (
          <GoogleIcon />
        )}
        <span>{googleBusy ? 'Connecting...' : 'Continue with Google'}</span>
      </button>

      <p className="mt-6 text-center text-sm text-[#466052]">
        Already registered?{' '}
        <button
          type="button"
          onClick={() => onNavigate('/login')}
          className="font-semibold text-[#123D2A] underline underline-offset-4 hover:text-[#4CAF50] cursor-pointer"
        >
          Sign in
        </button>
      </p>
    </AuthShell>
  );
}

// ---------------------------------------------------------------------------
// 3. FORGOT PASSWORD PAGE
// ---------------------------------------------------------------------------
interface ForgotPasswordPageProps {
  onNavigate: (path: string) => void;
  onToast: (tone: ToastTone, title: string, description?: string) => void;
}

export function ForgotPasswordPage({
  onNavigate,
  onToast,
}: ForgotPasswordPageProps) {
  const { resetPassword } = useFirebaseAuth();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }

    setBusy(true);
    try {
      await resetPassword(email);
      setSent(true);
      onToast(
        'success',
        'Reset link sent',
        'Check your inbox for instructions to choose a new password.'
      );
    } catch (err) {
      const friendly = mapFirebaseAuthError(err);
      setError(friendly);
      onToast('error', 'Could not send reset email', friendly);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter the email address registered with Farm2Connect and we will send a secure password reset link."
      onNavigate={onNavigate}
    >
      {sent ? (
        <div className="rounded-2xl bg-white border border-[#4CAF50]/30 p-6">
          <CheckCircle2 className="w-9 h-9 text-[#4CAF50] mb-3" />
          <h2 className="font-display text-lg font-bold text-[#123D2A]">
            Check your inbox
          </h2>
          <p className="mt-2 text-sm text-[#466052] leading-relaxed">
            If an account exists for <strong className="text-[#123D2A]">{email}</strong>,
            a password reset link has been sent. Please also check your spam folder.
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="w-full py-3 rounded-full bg-[#123D2A] text-white text-sm font-semibold hover:bg-[#1B4E37] transition-colors cursor-pointer"
            >
              Return to Sign In
            </button>
            <button
              type="button"
              onClick={() => setSent(false)}
              className="w-full py-2.5 rounded-full border border-[#123D2A]/16 text-sm font-medium text-[#123D2A] hover:bg-[#EFF4E9] transition-colors cursor-pointer"
            >
              Send to a different email
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="reset-email"
              className="block text-xs font-semibold text-[#123D2A] mb-1.5"
            >
              Email address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#466052]/70 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="reset-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full pl-11 pr-4 py-3 rounded-xl bg-white border border-[#123D2A]/16 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
              />
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-medium text-red-800 leading-relaxed"
            >
              {error}
            </div>
          )}

          <motion.button
            type="submit"
            whileTap={{ scale: 0.98 }}
            disabled={busy}
            className="w-full py-3.5 rounded-full bg-[#123D2A] text-[#F8FAF5] text-sm font-semibold hover:bg-[#1B4E37] disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
          >
            {busy ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-[#B7E36A]" />
                <span>Sending reset link...</span>
              </>
            ) : (
              <span>Send Password Reset Link</span>
            )}
          </motion.button>

          <p className="pt-3 text-center text-sm text-[#466052]">
            Remembered your password?{' '}
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="font-semibold text-[#123D2A] underline underline-offset-4 hover:text-[#4CAF50] cursor-pointer"
            >
              Back to Sign In
            </button>
          </p>
        </form>
      )}
    </AuthShell>
  );
}
