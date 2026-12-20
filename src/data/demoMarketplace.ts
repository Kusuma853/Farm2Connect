import { ASSETS, CropCategory } from './farmData';
import { CropListingRecord } from '../lib/farmFirestore';

export interface MarketplaceItem {
  id: string;
  source: 'live' | 'demo';
  farmerId: string;
  farmerName: string;
  farmName: string;
  name: string;
  variety: string;
  category: CropCategory;
  grade: 'A' | 'B' | 'C';
  pricePerQuintal: number;
  pricePerKg: number;
  mandiBenchmarkPerKg: number;
  quantityQuintals: number;
  minOrderQuintals: number;
  village: string;
  district: string;
  state: string;
  location: string;
  distanceKm: number;
  harvestDate: string;
  listingDateLabel: string;
  listedAtMs: number;
  moistureOrBrix: string;
  shelfLifeDays: number;
  description: string;
  image?: string;
  botanicalPalette?: {
    bgFrom: string;
    bgTo: string;
    accent: string;
    label: string;
  };
}

export function normalizeGradeLetter(raw: string): 'A' | 'B' | 'C' {
  const upper = raw.toUpperCase();
  if (upper === 'C' || upper.includes('GRADE C')) return 'C';
  if (upper === 'B' || upper.includes('GRADE B')) return 'B';
  return 'A';
}

export function formatShortDate(ms: number): string {
  const diffDays = Math.floor((Date.now() - ms) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return 'Listed today';
  if (diffDays === 1) return 'Listed yesterday';
  if (diffDays < 7) return `Listed ${diffDays}d ago`;
  return new Date(ms).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function mapLiveToMarketplaceItem(
  rec: CropListingRecord
): MarketplaceItem {
  const createdMs =
    rec.createdAt && typeof rec.createdAt.toMillis === 'function'
      ? rec.createdAt.toMillis()
      : Date.now();
  const village =
    rec.village ||
    (rec.location.includes(',') ? rec.location.split(',')[0].trim() : rec.location);
  const district =
    rec.district ||
    (rec.location.includes(',')
      ? rec.location.split(',').slice(1).join(',').trim()
      : rec.state);

  return {
    id: rec.id,
    source: 'live',
    farmerId: rec.farmerId,
    farmerName: rec.farmerName || 'Verified Grower',
    farmName: rec.farmName || `${rec.farmerName} Farms`,
    name: rec.name,
    variety: rec.variety,
    category: rec.category,
    grade: normalizeGradeLetter(rec.grade),
    pricePerQuintal:
      rec.pricePerQuintal > 0
        ? rec.pricePerQuintal
        : Math.round(rec.pricePerKg * 100),
    pricePerKg: rec.pricePerKg,
    mandiBenchmarkPerKg: rec.mandiBenchmarkPerKg || Math.round(rec.pricePerKg * 1.2),
    quantityQuintals:
      rec.quantityQuintals > 0
        ? rec.quantityQuintals
        : Math.round(rec.quantityTons * 10 * 10) / 10,
    minOrderQuintals: Math.max(0.5, Math.round((rec.minOrderKg / 100) * 10) / 10),
    village,
    district,
    state: rec.state,
    location: [village, district].filter(Boolean).join(', '),
    distanceKm: rec.distanceKm || 140,
    harvestDate: rec.harvestDate,
    listingDateLabel: formatShortDate(createdMs),
    listedAtMs: createdMs,
    moistureOrBrix: rec.moistureOrBrix || 'Field-graded quality',
    shelfLifeDays: rec.shelfLifeDays || 14,
    description: rec.description,
    image: rec.image || undefined,
  };
}

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.now();

/**
 * Realistic Indian agricultural sample catalog used strictly for demo preview.
 * Always clearly separated and labeled as "Sample Demo" from live Firestore listings.
 */
export const DEMO_MARKETPLACE_ITEMS: MarketplaceItem[] = [
  {
    id: 'demo-tomatoes-nashik',
    source: 'demo',
    farmerId: 'demo-farmer-prakash',
    farmerName: 'Prakash Deshmukh',
    farmName: 'Sahyadri Ridge Farms',
    name: 'Heirloom Tomatoes',
    variety: 'Abhinav Vine-Ripened',
    category: 'Vegetables',
    grade: 'A',
    pricePerQuintal: 2600,
    pricePerKg: 26,
    mandiBenchmarkPerKg: 34,
    quantityQuintals: 85,
    minOrderQuintals: 2,
    village: 'Dindori',
    district: 'Nashik',
    state: 'Maharashtra',
    location: 'Dindori, Nashik',
    distanceKm: 162,
    harvestDate: 'Harvested today',
    listingDateLabel: formatShortDate(NOW - 0.5 * DAY),
    listedAtMs: NOW - 0.5 * DAY,
    moistureOrBrix: '5.4 Brix sweetness',
    shelfLifeDays: 9,
    description:
      'Firm, glossy red vine-ripened tomatoes grown under precision drip irrigation with residue-free soil nutrition. Pre-sorted and packed in ventilated 25 kg farm crates ready for supermarket dispatch.',
    image: ASSETS.tomatoes,
  },
  {
    id: 'demo-basmati-karnal',
    source: 'demo',
    farmerId: 'demo-farmer-gurpreet',
    farmerName: 'Gurpreet Singh Gill',
    farmName: 'Taraori Heritage Collective',
    name: 'Aged Basmati Rice',
    variety: 'Pusa 1121 Steam',
    category: 'Grains',
    grade: 'A',
    pricePerQuintal: 8200,
    pricePerKg: 82,
    mandiBenchmarkPerKg: 98,
    quantityQuintals: 220,
    minOrderQuintals: 5,
    village: 'Taraori',
    district: 'Karnal',
    state: 'Haryana',
    location: 'Taraori, Karnal',
    distanceKm: 128,
    harvestDate: '12-month aged lot',
    listingDateLabel: formatShortDate(NOW - 1.2 * DAY),
    listedAtMs: NOW - 1.2 * DAY,
    moistureOrBrix: '11.8% moisture',
    shelfLifeDays: 365,
    description:
      'Extra-long 8.3 mm average grain length with natural floral aroma and clean non-sticky elongation after cooking. Moisture tested and sealed in 50 kg food-grade jute sacks.',
    image: ASSETS.basmatiRice,
  },
  {
    id: 'demo-onions-lasalgaon',
    source: 'demo',
    farmerId: 'demo-farmer-santosh',
    farmerName: 'Santosh Patil',
    farmName: 'Godavari Valley Growers',
    name: 'Nashik Red Onions',
    variety: 'Garwa Late Kharif',
    category: 'Vegetables',
    grade: 'A',
    pricePerQuintal: 2100,
    pricePerKg: 21,
    mandiBenchmarkPerKg: 29,
    quantityQuintals: 180,
    minOrderQuintals: 4,
    village: 'Lasalgaon',
    district: 'Nashik',
    state: 'Maharashtra',
    location: 'Lasalgaon, Nashik',
    distanceKm: 184,
    harvestDate: 'Cured 10 days ago',
    listingDateLabel: formatShortDate(NOW - 2 * DAY),
    listedAtMs: NOW - 2 * DAY,
    moistureOrBrix: '55–70 mm bulb size',
    shelfLifeDays: 90,
    description:
      'Deep magenta-purple storage bulbs with tight papery skin and pungent aroma. Shade-cured on slatted wooden racks to maximize transit durability for retail chains.',
    image: ASSETS.redOnions,
  },
  {
    id: 'demo-mangoes-ratnagiri',
    source: 'demo',
    farmerId: 'demo-farmer-meera',
    farmerName: 'Meera Kulkarni',
    farmName: 'Konkan Sun Orchards',
    name: 'Alphonso Mangoes',
    variety: 'GI-Tagged Hapus',
    category: 'Fruits',
    grade: 'A',
    pricePerQuintal: 24500,
    pricePerKg: 245,
    mandiBenchmarkPerKg: 310,
    quantityQuintals: 32,
    minOrderQuintals: 1,
    village: 'Pawas',
    district: 'Ratnagiri',
    state: 'Maharashtra',
    location: 'Pawas, Ratnagiri',
    distanceKm: 240,
    harvestDate: 'Picked 2 days ago',
    listingDateLabel: formatShortDate(NOW - 1 * DAY),
    listedAtMs: NOW - 1 * DAY,
    moistureOrBrix: '18.2 Brix sweetness',
    shelfLifeDays: 11,
    description:
      'Naturally tree-ripened coastal Alphonso mangoes free from calcium carbide. Hand-selected for saffron-gold blush and cushioned in woven straw crates for direct urban dispatch.',
    image: ASSETS.alphonsoMangoes,
  },
  {
    id: 'demo-chillies-guntur',
    source: 'demo',
    farmerId: 'demo-farmer-venkateswara',
    farmerName: 'Venkateswara Rao',
    farmName: 'Krishna Delta Spices FPO',
    name: 'Guntur Teja Chillies',
    variety: 'S17 Sun-Dried Whole',
    category: 'Spices',
    grade: 'A',
    pricePerQuintal: 19200,
    pricePerKg: 192,
    mandiBenchmarkPerKg: 235,
    quantityQuintals: 64,
    minOrderQuintals: 1.5,
    village: 'Tenali',
    district: 'Guntur',
    state: 'Andhra Pradesh',
    location: 'Tenali, Guntur',
    distanceKm: 310,
    harvestDate: 'Sun-cured March lot',
    listingDateLabel: formatShortDate(NOW - 3 * DAY),
    listedAtMs: NOW - 3 * DAY,
    moistureOrBrix: '85,000 SHU heat',
    shelfLifeDays: 240,
    description:
      'Fiery high-oleoresin whole red chillies dried slowly on elevated mesh beds to keep zero soil contact. Deep crimson color ideal for spice blenders and regional grocers.',
    botanicalPalette: {
      bgFrom: '#4B151B',
      bgTo: '#1E2D24',
      accent: '#E95D4E',
      label: 'Guntur S17',
    },
  },
  {
    id: 'demo-turmeric-erode',
    source: 'demo',
    farmerId: 'demo-farmer-kavitha',
    farmerName: 'Kavitha Subramanian',
    farmName: 'Cauvery Naturals Collective',
    name: 'Erode Turmeric Fingers',
    variety: 'Curcumin 5.1% Polished',
    category: 'Spices',
    grade: 'B',
    pricePerQuintal: 13800,
    pricePerKg: 138,
    mandiBenchmarkPerKg: 174,
    quantityQuintals: 115,
    minOrderQuintals: 2.5,
    village: 'Bhavani',
    district: 'Erode',
    state: 'Tamil Nadu',
    location: 'Bhavani, Erode',
    distanceKm: 285,
    harvestDate: 'Polished April batch',
    listingDateLabel: formatShortDate(NOW - 4 * DAY),
    listedAtMs: NOW - 4 * DAY,
    moistureOrBrix: '5.1% curcumin',
    shelfLifeDays: 365,
    description:
      'Lab-tested high-curcumin golden turmeric fingers cultivated without synthetic inputs. Steam-boiled and sun-dried for rich earthy oil retention and vivid golden hue.',
    botanicalPalette: {
      bgFrom: '#6D430C',
      bgTo: '#123D2A',
      accent: '#F0B843',
      label: 'Erode Finger',
    },
  },
  {
    id: 'demo-toor-dal-kalaburagi',
    source: 'demo',
    farmerId: 'demo-farmer-sharan',
    farmerName: 'Sharanabasappa Patil',
    farmName: 'Deccan Pulse Growers FPO',
    name: 'Unpolished Toor Dal',
    variety: 'TS-3R Whole Pigeon Pea',
    category: 'Pulses',
    grade: 'B',
    pricePerQuintal: 9400,
    pricePerKg: 94,
    mandiBenchmarkPerKg: 116,
    quantityQuintals: 140,
    minOrderQuintals: 3,
    village: 'Sedam',
    district: 'Kalaburagi',
    state: 'Karnataka',
    location: 'Sedam, Kalaburagi',
    distanceKm: 215,
    harvestDate: 'Fresh winter harvest',
    listingDateLabel: formatShortDate(NOW - 5 * DAY),
    listedAtMs: NOW - 5 * DAY,
    moistureOrBrix: '10.6% moisture',
    shelfLifeDays: 300,
    description:
      'Clean machine-graded pigeon pea lot ideal for dal mills, restaurants, and bulk grocery packing. Free from oil polish or artificial coloring with high protein yield.',
    botanicalPalette: {
      bgFrom: '#4A3B12',
      bgTo: '#1A2E22',
      accent: '#D9C05B',
      label: 'Kalaburagi Toor',
    },
  },
  {
    id: 'demo-groundnut-junagadh',
    source: 'demo',
    farmerId: 'demo-farmer-mahesh',
    farmerName: 'Maheshbhai Solanki',
    farmName: 'Saurashtra Kisan Collective',
    name: 'Bold Groundnut Pods',
    variety: 'GG-20 Oilseed Lot',
    category: 'Oilseeds',
    grade: 'C',
    pricePerQuintal: 6450,
    pricePerKg: 64.5,
    mandiBenchmarkPerKg: 79,
    quantityQuintals: 195,
    minOrderQuintals: 5,
    village: 'Keshod',
    district: 'Junagadh',
    state: 'Gujarat',
    location: 'Keshod, Junagadh',
    distanceKm: 390,
    harvestDate: 'Kharif cured batch',
    listingDateLabel: formatShortDate(NOW - 6 * DAY),
    listedAtMs: NOW - 6 * DAY,
    moistureOrBrix: '48% oil content',
    shelfLifeDays: 210,
    description:
      'High-oil GG-20 groundnut pods graded specifically for cold-pressed oil mills and wholesale processors. Stored in dry aerated sheds with moisture checked before loading.',
    botanicalPalette: {
      bgFrom: '#4C2E1B',
      bgTo: '#1B2E24',
      accent: '#D69E72',
      label: 'Saurashtra GG-20',
    },
  },
];
