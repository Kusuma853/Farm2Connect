import { Clock, ExternalLink } from 'lucide-react';

interface CedaAttributionProps {
  compact?: boolean;
  language?: 'en' | 'te';
}

/**
 * Dignified attribution component honoring CEDA (Ashoka University) &
 * Agmarknet / DMI terms of use, including periodic-update disclaimer and
 * no-endorsement statement.
 */
export function CedaAttribution({
  compact = false,
  language = 'en',
}: CedaAttributionProps) {
  const isTe = language === 'te';

  return (
    <div
      className={`rounded-2xl border border-[#123D2A]/12 bg-[#F8FAF5] ${
        compact ? 'px-3.5 py-2.5' : 'px-4 py-3.5 sm:px-5'
      } flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        {/* Clean geometric CEDA Ashoka University wordmark emblem (inline SVG) */}
        <div
          className="shrink-0 w-10 h-10 rounded-xl bg-[#0B2D48] text-white flex flex-col items-center justify-center leading-none border border-[#0B2D48]/15 shadow-xs"
          aria-label="CEDA Ashoka University"
        >
          <svg
            viewBox="0 0 36 36"
            className="w-8 h-8"
            role="img"
            aria-hidden="true"
          >
            <circle
              cx="18"
              cy="18"
              r="15"
              fill="none"
              stroke="#E8B931"
              strokeWidth="1.5"
              strokeOpacity="0.85"
            />
            <path
              d="M11 23 L15.5 14 L20 18.5 L25 11"
              fill="none"
              stroke="#6ED097"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <text
              x="18"
              y="29.5"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="6.6"
              fontWeight="700"
              fontFamily="system-ui, sans-serif"
              letterSpacing="0.8"
            >
              CEDA
            </text>
          </svg>
        </div>

        <div className="min-w-0 space-y-0.5">
          <p className="text-[11px] font-semibold text-[#123D2A] leading-snug">
            {isTe
              ? 'మూలం: సెంటర్ ఫర్ ఎకనామిక్ డేటా & అనాలిసిస్ (CEDA), అశోకా విశ్వవిద్యాలయం'
              : 'Data Source: Centre for Economic Data & Analysis (CEDA), Ashoka University'}
          </p>
          <p className="text-[10px] text-[#466052] leading-snug">
            {isTe
              ? 'ప్రాథమిక ప్రభుత్వ మూలం: Agmarknet (DMI, భారత ప్రభుత్వ వ్యవసాయ మంత్రిత్వ శాఖ). Farm2Connect స్వతంత్ర వేదిక; CEDA లేదా అశోకా విశ్వవిద్యాలయ ఆమోదాన్ని సూచించదు.'
              : 'Primary source: Agmarknet (DMI, Ministry of Agriculture & Farmers Welfare, Govt. of India). Independent integration; no endorsement implied.'}
          </p>
          <p className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-800 pt-0.5">
            <Clock className="w-3 h-3 shrink-0" />
            <span>
              {isTe
                ? 'కాలానుగుణంగా అప్‌డేట్ చేయబడుతుంది — తప్పనిసరిగా రియల్-టైమ్ ధరలు కావు.'
                : 'Updated periodically — not necessarily real-time market prices.'}
            </span>
          </p>
        </div>
      </div>

      {!compact && (
        <div className="flex items-center gap-2 shrink-0 sm:flex-col sm:items-end">
          <a
            href="https://ceda.ashoka.edu.in/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#123D2A] hover:text-[#4CAF50] transition-colors"
          >
            <span>ceda.ashoka.edu.in</span>
            <ExternalLink className="w-3 h-3" />
          </a>
          <a
            href="https://api.ceda.ashoka.edu.in/documentation/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[10px] text-[#466052] hover:text-[#123D2A] transition-colors"
          >
            <span>API Docs</span>
            <ExternalLink className="w-2.5 h-2.5" />
          </a>
        </div>
      )}
    </div>
  );
}
