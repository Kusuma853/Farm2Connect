import { BarChart3, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CropListingRecord, OrderRecord } from '../../lib/farmFirestore';

interface FarmerAnalyticsProps {
  listings: CropListingRecord[];
  orders: OrderRecord[];
}

const CHART_COLORS = [
  '#123D2A',
  '#4CAF50',
  '#8BC34A',
  '#B7E36A',
  '#2E7D32',
  '#689F38',
];

function formatCompactINR(v: number) {
  if (v >= 100000) return `₹${(v / 100000).toFixed(1)}L`;
  if (v >= 1000) return `₹${(v / 1000).toFixed(0)}k`;
  return `₹${Math.round(v)}`;
}

const TOOLTIP_STYLE = {
  borderRadius: '14px',
  border: '1px solid rgba(18,61,42,0.12)',
  backgroundColor: 'rgba(255,255,255,0.96)',
  boxShadow: '0 16px 36px -14px rgba(18,61,42,0.22)',
  fontSize: '12px',
  color: '#123D2A',
};

export function FarmerAnalytics({ listings, orders }: FarmerAnalyticsProps) {
  // Group available quintals by crop category
  const categoryMap = new Map<string, number>();
  listings.forEach((item) => {
    categoryMap.set(
      item.category,
      (categoryMap.get(item.category) ?? 0) + item.quantityQuintals
    );
  });
  const categoryData = Array.from(categoryMap.entries()).map(([name, qty]) => ({
    name,
    quintals: Math.round(qty * 10) / 10,
  }));

  // Revenue trajectory from real orders + projected lot values
  const valueSeries = [
    ...orders.map((ord) => ({
      label: ord.cropName.split(' ')[0].slice(0, 10),
      value: Math.round(ord.totalAmount),
      kind: 'Order',
    })),
    ...listings
      .filter((l) => l.status === 'published')
      .slice(0, 6)
      .map((l) => ({
        label: l.name.split(' ')[0].slice(0, 10),
        value: Math.round(l.quantityQuintals * l.pricePerQuintal),
        kind: 'Listing Value',
      })),
  ].slice(0, 8);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left: Value & Earnings Area Chart */}
      <div className="lg:col-span-7 rounded-3xl bg-white border border-[#123D2A]/10 p-6 shadow-card hover:border-[#4CAF50]/35 transition-colors">
        <div className="flex items-start justify-between gap-3 mb-5">
          <div>
            <p className="text-xs font-semibold text-[#4CAF50]">
              Revenue Snapshot
            </p>
            <h3 className="mt-1 font-display text-lg font-bold text-[#123D2A]">
              Orders & Published Lot Value
            </h3>
          </div>
          <span className="text-[11px] font-mono tabular-nums text-[#466052]">
            INR (₹)
          </span>
        </div>

        {valueSeries.length === 0 ? (
          <div className="h-[224px] flex flex-col items-center justify-center rounded-2xl bg-[#F8FAF5] border border-dashed border-[#123D2A]/15 text-xs text-[#466052] px-6 text-center gap-2.5">
            <span className="w-10 h-10 rounded-xl bg-[#EFF4E9] text-[#4CAF50] flex items-center justify-center">
              <TrendingUp className="w-5 h-5" />
            </span>
            <p className="max-w-[34ch] leading-relaxed">
              Publish your first crop lot or accept a buyer offer to visualize
              your earnings curve.
            </p>
          </div>
        ) : (
          <div className="h-[224px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={valueSeries}
                margin={{ top: 8, right: 12, left: -6, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="farmEarnFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4CAF50" stopOpacity={0.34} />
                    <stop offset="95%" stopColor="#B7E36A" stopOpacity={0.04} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#123D2A14" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#466052', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={formatCompactINR}
                  tick={{ fill: '#466052', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value) => [
                    `₹${Number(value).toLocaleString('en-IN')}`,
                    'Value',
                  ]}
                  contentStyle={TOOLTIP_STYLE}
                />
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke="#123D2A"
                  strokeWidth={2.5}
                  fill="url(#farmEarnFill)"
                  activeDot={{ r: 5, fill: '#4CAF50', stroke: '#FFFFFF', strokeWidth: 2 }}
                  animationDuration={850}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Right: Stock by Category Bar Chart */}
      <div className="lg:col-span-5 rounded-3xl bg-white border border-[#123D2A]/10 p-6 shadow-card hover:border-[#4CAF50]/35 transition-colors">
        <div className="flex items-start justify-between gap-3 mb-5">
          <div>
            <p className="text-xs font-semibold text-[#4CAF50]">
              Inventory Mix
            </p>
            <h3 className="mt-1 font-display text-lg font-bold text-[#123D2A]">
              Stock by Category
            </h3>
          </div>
          <span className="text-[11px] font-mono tabular-nums text-[#466052]">
            Quintals
          </span>
        </div>

        {categoryData.length === 0 ? (
          <div className="h-[224px] flex flex-col items-center justify-center rounded-2xl bg-[#F8FAF5] border border-dashed border-[#123D2A]/15 text-xs text-[#466052] px-6 text-center gap-2.5">
            <span className="w-10 h-10 rounded-xl bg-[#EFF4E9] text-[#4CAF50] flex items-center justify-center">
              <BarChart3 className="w-5 h-5" />
            </span>
            <p className="max-w-[28ch] leading-relaxed">
              Your listed crop categories will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="h-[224px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoryData}
                margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#123D2A14" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#466052', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#466052', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value) => [`${value} qtl`, 'Available']}
                  contentStyle={TOOLTIP_STYLE}
                  cursor={{ fill: 'rgba(183, 227, 106, 0.14)' }}
                />
                <Bar dataKey="quintals" radius={[10, 10, 4, 4]} animationDuration={750}>
                  {categoryData.map((entry, idx) => (
                    <Cell
                      key={entry.name}
                      fill={CHART_COLORS[idx % CHART_COLORS.length]}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
