export const ASSETS = {
  heroFarmland: '/src/assets/images/hero_indian_farmland_1797682407157.jpg',
  tomatoes: '/src/assets/images/crop_tomatoes_1797682408635.jpg',
  basmatiRice: '/src/assets/images/crop_basmati_rice_1797682408725.jpg',
  redOnions: '/src/assets/images/crop_red_onions_1797682409159.jpg',
  alphonsoMangoes: '/src/assets/images/crop_alphonso_mangoes_1797682407802.jpg',
  farmerPortrait: '/src/assets/images/farmer_portrait_editorial_1797682411405.jpg',
} as const;

export type CropCategory =
  | 'Vegetables'
  | 'Grains'
  | 'Fruits'
  | 'Spices'
  | 'Pulses'
  | 'Oilseeds';
export type QualityGrade =
  | 'A'
  | 'B'
  | 'C'
  | 'Grade A+'
  | 'Grade A'
  | 'Grade B+';

export interface CropListing {
  id: string;
  name: string;
  variety: string;
  category: CropCategory;
  grade: QualityGrade;
  pricePerKg: number;
  mandiBenchmarkPerKg: number;
  unit: string;
  quantityTons: number;
  minOrderKg: number;
  harvestDate: string;
  farmerName: string;
  farmName: string;
  location: string;
  state: string;
  distanceKm: number;
  moistureOrBrix: string;
  image?: string;
  botanicalPalette?: {
    bgFrom: string;
    bgTo: string;
    accent: string;
    label: string;
  };
  shelfLifeDays: number;
  description: string;
}

export const CROP_LISTINGS: CropListing[] = [
  {
    id: 'tomatoes-nashik',
    name: 'Heirloom Tomatoes',
    variety: 'Abhinav Vine-Ripened',
    category: 'Vegetables',
    grade: 'Grade A+',
    pricePerKg: 26,
    mandiBenchmarkPerKg: 34,
    unit: 'kg',
    quantityTons: 8.5,
    minOrderKg: 200,
    harvestDate: 'Harvested today',
    farmerName: 'Prakash Deshmukh',
    farmName: 'Sahyadri Ridge Farms',
    location: 'Dindori, Nashik',
    state: 'Maharashtra',
    distanceKm: 162,
    moistureOrBrix: '5.4 Brix sweetness',
    image: ASSETS.tomatoes,
    shelfLifeDays: 9,
    description:
      'Firm, glossy red vine-ripened tomatoes grown under precision drip irrigation with residue-free soil nutrition. Pre-sorted and packed in ventilated 25 kg farm crates.',
  },
  {
    id: 'basmati-karnal',
    name: 'Aged Basmati Rice',
    variety: 'Pusa 1121 Steam',
    category: 'Grains',
    grade: 'Grade A+',
    pricePerKg: 82,
    mandiBenchmarkPerKg: 98,
    unit: 'kg',
    quantityTons: 22.0,
    minOrderKg: 500,
    harvestDate: '12-month aged lot',
    farmerName: 'Gurpreet Singh Gill',
    farmName: 'Taraori Heritage Collective',
    location: 'Karnal',
    state: 'Haryana',
    distanceKm: 128,
    moistureOrBrix: '11.8% moisture',
    image: ASSETS.basmatiRice,
    shelfLifeDays: 365,
    description:
      'Extra-long 8.3 mm average grain length with natural floral aroma and clean non-sticky elongation after cooking. Moisture tested and sealed in 50 kg food-grade jute sacks.',
  },
  {
    id: 'onions-lasalgaon',
    name: 'Nashik Red Onions',
    variety: 'Garwa Late Kharif',
    category: 'Vegetables',
    grade: 'Grade A',
    pricePerKg: 21,
    mandiBenchmarkPerKg: 29,
    unit: 'kg',
    quantityTons: 18.0,
    minOrderKg: 400,
    harvestDate: 'Cured 10 days ago',
    farmerName: 'Santosh Patil',
    farmName: 'Godavari Valley Growers',
    location: 'Lasalgaon, Nashik',
    state: 'Maharashtra',
    distanceKm: 184,
    moistureOrBrix: '55–70 mm bulb size',
    image: ASSETS.redOnions,
    shelfLifeDays: 90,
    description:
      'Deep magenta-purple storage bulbs with tight papery skin and pungent aroma. Shade-cured on slatted wooden racks to maximize transit durability for supermarket chains.',
  },
  {
    id: 'mangoes-ratnagiri',
    name: 'Alphonso Mangoes',
    variety: 'GI-Tagged Hapus',
    category: 'Fruits',
    grade: 'Grade A+',
    pricePerKg: 245,
    mandiBenchmarkPerKg: 310,
    unit: 'kg',
    quantityTons: 3.2,
    minOrderKg: 100,
    harvestDate: 'Picked 2 days ago',
    farmerName: 'Meera Kulkarni',
    farmName: 'Konkan Sun Orchards',
    location: 'Ratnagiri',
    state: 'Maharashtra',
    distanceKm: 240,
    moistureOrBrix: '18.2 Brix sweetness',
    image: ASSETS.alphonsoMangoes,
    shelfLifeDays: 11,
    description:
      'Naturally tree-ripened coastal Alphonso mangoes free from calcium carbide. Hand-selected for saffron-gold blush and cushioned in woven straw crates for direct urban dispatch.',
  },
  {
    id: 'chillies-guntur',
    name: 'Guntur Teja Chillies',
    variety: 'S17 Sun-Dried Whole',
    category: 'Spices',
    grade: 'Grade A+',
    pricePerKg: 192,
    mandiBenchmarkPerKg: 235,
    unit: 'kg',
    quantityTons: 6.4,
    minOrderKg: 150,
    harvestDate: 'Sun-cured March lot',
    farmerName: 'Venkateswara Rao',
    farmName: 'Krishna Delta Spices FPO',
    location: 'Guntur',
    state: 'Andhra Pradesh',
    distanceKm: 310,
    moistureOrBrix: '85,000 SHU heat',
    botanicalPalette: {
      bgFrom: '#4B151B',
      bgTo: '#1E2D24',
      accent: '#E95D4E',
      label: 'Guntur S17',
    },
    shelfLifeDays: 240,
    description:
      'Fiery high-oleoresin whole red chillies dried slowly on elevated mesh beds to keep zero soil contact. Deep crimson color ideal for spice blenders and regional grocers.',
  },
  {
    id: 'turmeric-erode',
    name: 'Erode Organic Turmeric',
    variety: 'Finger Curcumin 5.1%',
    category: 'Spices',
    grade: 'Grade A',
    pricePerKg: 138,
    mandiBenchmarkPerKg: 174,
    unit: 'kg',
    quantityTons: 11.5,
    minOrderKg: 250,
    harvestDate: 'Polished April batch',
    farmerName: 'Kavitha Subramanian',
    farmName: 'Cauvery Naturals Collective',
    location: 'Erode',
    state: 'Tamil Nadu',
    distanceKm: 285,
    moistureOrBrix: '5.1% curcumin',
    botanicalPalette: {
      bgFrom: '#6D430C',
      bgTo: '#123D2A',
      accent: '#F0B843',
      label: 'Erode Finger',
    },
    shelfLifeDays: 365,
    description:
      'Lab-tested high-curcumin golden turmeric fingers cultivated without synthetic inputs. Steam-boiled and sun-dried for rich earthy oil retention and vivid golden hue.',
  },
];

export const HERO_FLOATING_CROPS = [
  {
    id: 'tomatoes-nashik',
    name: 'Tomatoes',
    origin: 'Nashik, MH',
    price: '₹26/kg',
    delta: '-23% vs mandi',
    grade: 'A+',
    image: ASSETS.tomatoes,
  },
  {
    id: 'basmati-karnal',
    name: 'Basmati Rice',
    origin: 'Karnal, HR',
    price: '₹82/kg',
    delta: '11.8% moist.',
    grade: 'A+',
    image: ASSETS.basmatiRice,
  },
  {
    id: 'onions-lasalgaon',
    name: 'Red Onions',
    origin: 'Lasalgaon, MH',
    price: '₹21/kg',
    delta: '18t ready',
    grade: 'A',
    image: ASSETS.redOnions,
  },
  {
    id: 'mangoes-ratnagiri',
    name: 'Mangoes',
    origin: 'Ratnagiri, MH',
    price: '₹245/kg',
    delta: 'GI Hapus',
    grade: 'A+',
    image: ASSETS.alphonsoMangoes,
  },
];

export interface StatItem {
  value: number;
  suffix: string;
  prefix?: string;
  label: string;
  detail: string;
}

export const PLATFORM_STATS: StatItem[] = [
  {
    value: 14800,
    suffix: '+',
    label: 'Farmers Connected',
    detail: 'Across 6 agrarian belts',
  },
  {
    value: 3420,
    suffix: '+',
    label: 'Retailers Connected',
    detail: 'Grocers, hotels & chains',
  },
  {
    value: 28600,
    suffix: '+',
    label: 'Crop Listings',
    detail: 'Fresh seasonal lots annually',
  },
  {
    value: 184,
    prefix: '₹',
    suffix: ' Cr',
    label: 'Transactions',
    detail: 'Direct farm-to-market volume',
  },
];

export const PRICE_INSIGHT_SCENARIOS = {
  tomatoes: {
    crop: 'Heirloom Tomatoes',
    region: 'Nashik Cluster',
    farmDirect: 26,
    mandiAvg: 34,
    farmerGainPct: '+44%',
    buyerSavePct: '-23%',
    trend: [21, 22.5, 24, 23, 25.5, 26, 27.2],
    mandiTrend: [29, 30.5, 32, 31.8, 33.5, 34, 35.8],
    note: 'Demand from Pune and Mumbai retailers peaks 48 hours ahead of weekend stocking. Direct pickup before Friday improves net realization.',
  },
  basmati: {
    crop: 'Pusa 1121 Basmati',
    region: 'Karnal Belt',
    farmDirect: 82,
    mandiAvg: 98,
    farmerGainPct: '+31%',
    buyerSavePct: '-16%',
    trend: [76, 77.5, 79, 80, 81, 82, 83.4],
    mandiTrend: [92, 93, 95.5, 96, 97, 98, 99.5],
    note: 'Twelve-month aged lots below 12% moisture carry a consistent quality premium across regional HORECA and specialty retail buyers.',
  },
  onions: {
    crop: 'Nashik Red Onions',
    region: 'Lasalgaon Mandi',
    farmDirect: 21,
    mandiAvg: 29,
    farmerGainPct: '+38%',
    buyerSavePct: '-27%',
    trend: [18, 19, 18.8, 19.6, 20.4, 21, 21.8],
    mandiTrend: [25, 26.5, 26, 27.2, 28, 29, 30.2],
    note: 'Properly cured 55–70 mm Garwa bulbs hold steady across 90-day transit windows, helping buyers lock bulk rates directly at the farm gate.',
  },
  mangoes: {
    crop: 'Alphonso Mangoes',
    region: 'Ratnagiri Coast',
    farmDirect: 245,
    mandiAvg: 310,
    farmerGainPct: '+49%',
    buyerSavePct: '-21%',
    trend: [275, 268, 260, 254, 249, 245, 242],
    mandiTrend: [345, 338, 329, 321, 316, 310, 306],
    note: 'Peak orchard arrivals widen wholesale commissions at city auctions. Direct farm dispatch cuts 2 days of transit and protects delicate skin integrity.',
  },
} as const;

export type InsightKey = keyof typeof PRICE_INSIGHT_SCENARIOS;

export const TESTIMONIALS = [
  {
    quote:
      'Before Farm2Connect, three brokers stood between my Nashik tomato field and the city buyer. Now I negotiate directly with two Pune supermarket chains and receive ₹9 more on every kilogram.',
    name: 'Prakash Deshmukh',
    role: 'Progressive Tomato Grower',
    organization: 'Sahyadri Ridge Farms, Nashik',
    outcome: '+36% higher farm-gate income in 4 months',
  },
  {
    quote:
      'Traceable harvest dates and direct grade photos cut our morning spoilage from 14% to under 4%. Our procurement team finishes sourcing fresh produce in 40 minutes instead of three hours at the wholesale yard.',
    name: 'Ananya Nair',
    role: 'Head of Fresh Procurement',
    organization: 'GreenBasket Supermarkets, Bengaluru',
    outcome: '10% lower spoilage across 18 stores',
  },
  {
    quote:
      'Our 140-member FPO used to wait weeks for auction settlements after harvest. Direct buyer negotiations let us lock transparent prices before trucks leave the village collection center.',
    name: 'Harpreet Singh Sandhu',
    role: 'Director',
    organization: 'Doaba Grain Producers FPO, Punjab',
    outcome: '22 tons Basmati sold directly in 1 week',
  },
];

export const FAQ_ITEMS = [
  {
    q: 'How does Farm2Connect eliminate middlemen without losing reliability?',
    a: 'Every farmer and retailer is verified before joining the marketplace. Instead of handing crops through commission agents, wholesalers, and sub-brokers, buyers browse graded harvest lots directly, negotiate transparent rates with the grower, and confirm pickup schedules together.',
  },
  {
    q: 'How are crop quality grades verified before negotiation?',
    a: 'Growers attach real-time harvest photos, bulb or grain size measurements, moisture or Brix readings, and packing details directly to each listing. Buyers can also filter exclusively for Grade A+ or Grade A lots before sending an offer.',
  },
  {
    q: 'Can small-scale farmers list modest harvest quantities?',
    a: 'Yes. Farmers can list individual lots starting from a few hundred kilograms or pool produce together through a local Farmer Producer Organization (FPO) to meet larger retail supermarket orders.',
  },
  {
    q: 'How does direct negotiation work on the platform?',
    a: 'Buyers select a crop lot, adjust their required quantity, and propose a per-kilogram price alongside their preferred pickup window. Farmers can accept, counter, or suggest an alternative dispatch date in a single transparent thread.',
  },
  {
    q: 'Is regional language support planned for farmers across India?',
    a: 'Yes. Farm2Connect is designed for simplicity first, with clean visual harvest cards and upcoming support for Marathi, Hindi, Telugu, Tamil, Kannada, and Punjabi so farmers can list produce comfortably on any smartphone.',
  },
  {
    q: 'Do I need to pay anything to preview and explore the marketplace today?',
    a: 'No. This preview lets you explore live demo crop listings, compare farm-direct vs. traditional mandi pricing, and test the direct negotiation workflow completely free while our production backend rolls out.',
  },
];
