import { AnimatePresence, motion } from 'framer-motion';
import {
  Loader2,
  Sprout,
  Store,
  UtensilsCrossed,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { MarketplaceRole } from '../lib/farmFirestore';
import {
  AuthSessionResult,
  useFirebaseAuth,
} from './FirebaseProvider';
import { Logo } from './Logo';
import { EASE_EDITORIAL } from './MotionPrimitives';

interface GoogleOnboardingModalProps {
  defaultRole?: MarketplaceRole;
  onComplete: (result: AuthSessionResult) => void;
}

/**
 * Shown strictly when a user signs in via Google for the first time and
 * does not yet have a Firestore role profile in `/users/{uid}`.
 */
export function AuthModal({
  defaultRole = 'farmer',
  onComplete,
}: GoogleOnboardingModalProps) {
  const { user, needsOnboarding, completeOnboarding } = useFirebaseAuth();

  const [role, setRole] = useState<MarketplaceRole>(defaultRole);
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [village, setVillage] = useState('');
  const [district, setDistrict] = useState('');
  const [stateName, setStateName] = useState('Maharashtra');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setRole(defaultRole);
  }, [defaultRole]);

  useEffect(() => {
    if (user && needsOnboarding) {
      setDisplayName(user.displayName ?? '');
    }
  }, [user, needsOnboarding]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (displayName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await completeOnboarding({
        role,
        displayName: displayName.trim(),
        phone: phone.trim(),
        organizationName: organizationName.trim(),
        village: village.trim(),
        district: district.trim(),
        location: [village.trim(), district.trim()].filter(Boolean).join(', '),
        state: stateName.trim(),
      });
      onComplete(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save your profile.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {needsOnboarding && user && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="onboard-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-[#0B261A]/75 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.26, ease: EASE_EDITORIAL }}
            className="relative z-10 w-full max-w-lg rounded-3xl bg-[#F8FAF5] text-[#123D2A] p-7 sm:p-8 shadow-2xl border border-[#123D2A]/10 max-h-[92vh] overflow-y-auto clean-scroll"
          >
            <Logo tone="dark" />
            <h2
              id="onboard-modal-title"
              className="mt-6 font-display text-2xl font-bold text-[#123D2A]"
            >
              Complete your profile
            </h2>
            <p className="mt-1.5 text-sm text-[#466052]">
              Select your role and add your location so you are routed to the
              right Farm2Connect dashboard.
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2.5">
              {(
                [
                  { id: 'farmer', label: 'Farmer', Icon: Sprout },
                  { id: 'retailer', label: 'Retailer', Icon: Store },
                  {
                    id: 'bulk_buyer',
                    label: 'Bulk Buyer',
                    Icon: UtensilsCrossed,
                  },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = role === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setRole(id)}
                    className={`p-3 rounded-2xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1.5 ${
                      active
                        ? 'bg-[#123D2A] text-white border-[#123D2A]'
                        : 'bg-white text-[#123D2A] border-[#123D2A]/12 hover:border-[#4CAF50]'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 ${
                        active ? 'text-[#B7E36A]' : 'text-[#4CAF50]'
                      }`}
                    />
                    <span className="text-xs font-semibold">{label}</span>
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#466052] mb-1">
                    Full name *
                  </label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#123D2A]/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#466052] mb-1">
                    Mobile number
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98220 00000"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#123D2A]/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#466052] mb-1">
                  {role === 'farmer'
                    ? 'Farm or FPO name'
                    : role === 'bulk_buyer'
                      ? 'Restaurant or company name'
                      : 'Store or business name'}
                </label>
                <input
                  type="text"
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#123D2A]/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <input
                  placeholder="Village"
                  value={village}
                  onChange={(e) => setVillage(e.target.value)}
                  className="px-3 py-2.5 rounded-xl bg-white border border-[#123D2A]/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                />
                <input
                  placeholder="District"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="px-3 py-2.5 rounded-xl bg-white border border-[#123D2A]/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                />
                <input
                  placeholder="State"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="px-3 py-2.5 rounded-xl bg-white border border-[#123D2A]/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
                />
              </div>

              {error && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-full bg-[#123D2A] text-white font-semibold text-sm hover:bg-[#1B4E37] disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Save Profile & Enter Dashboard</span>
              </button>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
