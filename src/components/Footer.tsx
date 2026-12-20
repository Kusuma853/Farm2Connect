import { Logo } from './Logo';

interface FooterProps {
  onNavigate: (path: string, presetRole?: 'farmer' | 'retailer' | 'bulk_buyer') => void;
}

export function Footer({ onNavigate }: FooterProps) {
  const year = new Date().getFullYear();

  return (
    <footer className="bg-[#0B261A] text-[#F8FAF5] border-t border-white/10">
      <div className="max-w-7xl mx-auto px-6 lg:px-10 py-16 lg:py-20">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-12 lg:gap-8">
          <div className="lg:col-span-5">
            <a href="#home" className="inline-block">
              <Logo tone="light" />
            </a>
            <p className="mt-5 text-sm text-white/70 leading-relaxed max-w-[38ch]">
              Connecting Indian farmers directly with retailers and fresh food
              buyers through transparent pricing, quality grading, and direct
              negotiation.
            </p>
          </div>

          <div className="lg:col-span-2">
            <h3 className="font-display text-sm font-semibold text-white mb-4">
              Platform
            </h3>
            <ul className="space-y-3 text-sm text-white/68">
              <li>
                <a href="#home" className="hover:text-[#B7E36A] transition-colors">
                  Home
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/marketplace')}
                  className="hover:text-[#B7E36A] transition-colors cursor-pointer"
                >
                  Marketplace
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/assistant')}
                  className="hover:text-[#B7E36A] transition-colors cursor-pointer"
                >
                  AI Assistant
                </button>
              </li>
              <li>
                <a
                  href="#how-it-works"
                  className="hover:text-[#B7E36A] transition-colors"
                >
                  How It Works
                </a>
              </li>
              <li>
                <a href="#about" className="hover:text-[#B7E36A] transition-colors">
                  About
                </a>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-2">
            <h3 className="font-display text-sm font-semibold text-white mb-4">
              Get Started
            </h3>
            <ul className="space-y-3 text-sm text-white/68">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/register', 'farmer')}
                  className="hover:text-[#B7E36A] transition-colors cursor-pointer"
                >
                  Join as Farmer
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/register', 'retailer')}
                  className="hover:text-[#B7E36A] transition-colors cursor-pointer"
                >
                  Join as Retailer
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/register', 'bulk_buyer')}
                  className="hover:text-[#B7E36A] transition-colors cursor-pointer"
                >
                  Join as Bulk Buyer
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('/login')}
                  className="hover:text-[#B7E36A] transition-colors cursor-pointer"
                >
                  Member Login
                </button>
              </li>
              <li>
                <a href="#contact" className="hover:text-[#B7E36A] transition-colors">
                  Contact Desk
                </a>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-3">
            <h3 className="font-display text-sm font-semibold text-white mb-4">
              Active Clusters
            </h3>
            <p className="text-sm text-white/68 leading-relaxed">
              Nashik · Ratnagiri · Lasalgaon · Karnal · Guntur · Erode
            </p>
            <p className="mt-4 text-xs text-white/48">
              Serving regional farmers, FPO collectives, and verified retail
              procurement teams across India.
            </p>
          </div>
        </div>

        <div className="mt-14 pt-7 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-white/55">
          <p>© {year} Farm2Connect. All rights reserved.</p>
          <p>Direct farm-to-market trade platform · Built for Indian agriculture.</p>
        </div>
      </div>
    </footer>
  );
}
