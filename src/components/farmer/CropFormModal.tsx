import { AnimatePresence, motion } from 'framer-motion';
import {
  Calendar,
  CheckCircle2,
  ImagePlus,
  IndianRupee,
  Link2,
  Loader2,
  MapPin,
  Scale,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { ChangeEvent, DragEvent, FormEvent, useEffect, useRef, useState } from 'react';
import { ASSETS, CropCategory, QualityGrade } from '../../data/farmData';
import {
  CropListingInput,
  CropListingRecord,
  ListingStatus,
} from '../../lib/farmFirestore';
import { uploadCropImage } from '../../lib/imageUpload';
import { EASE_EDITORIAL } from '../MotionPrimitives';

export const CROP_CATEGORIES: CropCategory[] = [
  'Vegetables',
  'Fruits',
  'Grains',
  'Spices',
  'Pulses',
  'Oilseeds',
];

const GRADE_OPTIONS: { value: QualityGrade; label: string; desc: string }[] = [
  { value: 'A', label: 'Grade A', desc: 'Uniform premium, export-ready' },
  { value: 'B', label: 'Grade B', desc: 'Standard fresh market quality' },
  { value: 'C', label: 'Grade C', desc: 'Economy / processing grade' },
];

const SAMPLE_PHOTOS = [
  { label: 'Tomatoes', url: ASSETS.tomatoes },
  { label: 'Basmati Rice', url: ASSETS.basmatiRice },
  { label: 'Red Onions', url: ASSETS.redOnions },
  { label: 'Mangoes', url: ASSETS.alphonsoMangoes },
];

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

function normalizeGradeToABC(grade?: QualityGrade): 'A' | 'B' | 'C' {
  if (!grade) return 'A';
  if (grade === 'C') return 'C';
  if (grade === 'B' || grade === 'Grade B+') return 'B';
  return 'A';
}

function getTodayIso(): string {
  const now = new Date();
  return now.toISOString().slice(0, 10);
}

interface CropFormFieldsProps {
  farmerId: string;
  defaultVillage?: string;
  defaultDistrict?: string;
  defaultState?: string;
  initialListing?: CropListingRecord | null;
  submitLabel?: string;
  onCancel?: () => void;
  onSave: (input: CropListingInput, existingId?: string) => Promise<void>;
}

export function CropFormFields({
  farmerId,
  defaultVillage = '',
  defaultDistrict = '',
  defaultState = 'Maharashtra',
  initialListing = null,
  submitLabel,
  onCancel,
  onSave,
}: CropFormFieldsProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(initialListing?.name ?? '');
  const [variety, setVariety] = useState(initialListing?.variety ?? '');
  const [category, setCategory] = useState<CropCategory>(
    initialListing?.category ?? 'Vegetables'
  );
  const [grade, setGrade] = useState<'A' | 'B' | 'C'>(
    normalizeGradeToABC(initialListing?.grade)
  );
  const [quantityQuintals, setQuantityQuintals] = useState<string>(
    initialListing ? String(initialListing.quantityQuintals) : '25'
  );
  const [pricePerQuintal, setPricePerQuintal] = useState<string>(
    initialListing ? String(initialListing.pricePerQuintal) : '2600'
  );
  const [village, setVillage] = useState(
    initialListing?.village || defaultVillage || ''
  );
  const [district, setDistrict] = useState(
    initialListing?.district ||
      initialListing?.location ||
      defaultDistrict ||
      ''
  );
  const [stateName, setStateName] = useState(
    initialListing?.state || defaultState || 'Maharashtra'
  );
  const [harvestDate, setHarvestDate] = useState(
    initialListing?.harvestDate && /^\d{4}-\d{2}-\d{2}$/.test(initialListing.harvestDate)
      ? initialListing.harvestDate
      : getTodayIso()
  );
  const [description, setDescription] = useState(
    initialListing?.description ?? ''
  );
  const [image, setImage] = useState(initialListing?.image ?? '');
  const [status, setStatus] = useState<ListingStatus>(
    initialListing?.status ?? 'published'
  );

  const [showUrlInput, setShowUrlInput] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (initialListing) {
      setName(initialListing.name);
      setVariety(initialListing.variety);
      setCategory(initialListing.category);
      setGrade(normalizeGradeToABC(initialListing.grade));
      setQuantityQuintals(String(initialListing.quantityQuintals));
      setPricePerQuintal(String(initialListing.pricePerQuintal));
      setVillage(initialListing.village || defaultVillage || '');
      setDistrict(
        initialListing.district ||
          initialListing.location ||
          defaultDistrict ||
          ''
      );
      setStateName(initialListing.state || defaultState || 'Maharashtra');
      setHarvestDate(
        /^\d{4}-\d{2}-\d{2}$/.test(initialListing.harvestDate)
          ? initialListing.harvestDate
          : getTodayIso()
      );
      setDescription(initialListing.description);
      setImage(initialListing.image ?? '');
      setStatus(initialListing.status);
    }
  }, [initialListing, defaultVillage, defaultDistrict, defaultState]);

  const parsedQty = Number(quantityQuintals);
  const parsedPrice = Number(pricePerQuintal);
  const validQty = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 0;
  const validPrice =
    Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : 0;
  const estimatedLotValue = validQty * validPrice;
  const pricePerKgDisplay = validPrice > 0 ? (validPrice / 100).toFixed(2) : '0';

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setUploadError('');
    setUploading(true);
    setUploadProgress(5);
    try {
      const url = await uploadCropImage({
        farmerId,
        file,
        onProgress: setUploadProgress,
      });
      setImage(url);
      setUploadProgress(100);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Unable to upload image.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    void handleFile(e.target.files?.[0]);
    if (e.target) e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    void handleFile(e.dataTransfer.files?.[0]);
  };

  const validate = () => {
    const next: Record<string, string> = {};
    if (name.trim().length < 2) {
      next.name = 'Enter a crop name (minimum 2 characters).';
    }
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      next.quantityQuintals = 'Enter a valid quantity in quintals greater than 0.';
    } else if (parsedQty > 100000) {
      next.quantityQuintals = 'Quantity must be 100,000 quintals or less.';
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      next.pricePerQuintal = 'Enter a valid price per quintal in INR.';
    } else if (parsedPrice > 10000000) {
      next.pricePerQuintal = 'Price per quintal appears too high.';
    }
    if (village.trim().length < 2) {
      next.village = 'Enter your village or locality.';
    }
    if (district.trim().length < 2) {
      next.district = 'Enter your district name.';
    }
    if (!harvestDate.trim()) {
      next.harvestDate = 'Select a harvest date.';
    }
    if (description.trim().length < 10) {
      next.description =
        'Add at least 10 characters describing quality, moisture, or packing.';
    }
    if (image.trim() && !image.trim().startsWith('https://') && !image.trim().startsWith('/src/assets/')) {
      next.image = 'Image URL must start with https:// or be an uploaded photo.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    const qtyTons = Math.max(0.01, Math.round((parsedQty / 10) * 1000) / 1000);
    const kgPrice = Math.max(1, Math.round((parsedPrice / 100) * 100) / 100);
    const locationStr = [village.trim(), district.trim()]
      .filter(Boolean)
      .join(', ');

    setSaving(true);
    try {
      await onSave(
        {
          name: name.trim(),
          variety: variety.trim() || `${name.trim()} Fresh`,
          category,
          grade,
          pricePerKg: kgPrice,
          pricePerQuintal: parsedPrice,
          mandiBenchmarkPerKg: Math.round(kgPrice * 1.22),
          quantityTons: qtyTons,
          quantityQuintals: parsedQty,
          minOrderKg: Math.max(50, Math.min(500, Math.round(parsedQty * 10))),
          harvestDate: harvestDate.trim(),
          village: village.trim(),
          district: district.trim(),
          location: locationStr,
          state: stateName.trim(),
          distanceKm: initialListing?.distanceKm ?? 120,
          moistureOrBrix:
            initialListing?.moistureOrBrix || `Grade ${grade} field-sorted`,
          shelfLifeDays: initialListing?.shelfLifeDays ?? 14,
          description: description.trim(),
          image: image.trim(),
          status,
        },
        initialListing?.id
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      {/* Row 1: Crop Name, Variety, Category */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="md:col-span-1">
          <label
            htmlFor="crop-name"
            className="block text-xs font-semibold text-[#123D2A] mb-1.5"
          >
            Crop name *
          </label>
          <input
            id="crop-name"
            type="text"
            maxLength={80}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (errors.name) setErrors((p) => ({ ...p, name: '' }));
            }}
            placeholder="e.g. Nashik Red Onions"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
          />
          {errors.name && (
            <p className="mt-1 text-[11px] font-medium text-red-700">
              {errors.name}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="crop-variety"
            className="block text-xs font-semibold text-[#123D2A] mb-1.5"
          >
            Variety (optional)
          </label>
          <input
            id="crop-variety"
            type="text"
            maxLength={80}
            value={variety}
            onChange={(e) => setVariety(e.target.value)}
            placeholder="e.g. Garwa Late Kharif"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
          />
        </div>

        <div>
          <label
            htmlFor="crop-category"
            className="block text-xs font-semibold text-[#123D2A] mb-1.5"
          >
            Crop category *
          </label>
          <select
            id="crop-category"
            value={category}
            onChange={(e) => setCategory(e.target.value as CropCategory)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
          >
            {CROP_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Quality Grade A / B / C selector */}
      <div>
        <p className="text-xs font-semibold text-[#123D2A] mb-2">
          Quality grade *
        </p>
        <div
          className="grid grid-cols-1 sm:grid-cols-3 gap-3"
          role="radiogroup"
          aria-label="Quality grade"
        >
          {GRADE_OPTIONS.map((opt) => {
            const active = grade === opt.value;
            return (
              <motion.button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={active}
                whileTap={{ scale: 0.98 }}
                onClick={() => setGrade(opt.value as 'A' | 'B' | 'C')}
                className={`relative rounded-2xl p-3.5 border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#123D2A] text-[#F8FAF5] border-[#123D2A]'
                    : 'bg-[#F8FAF5] text-[#123D2A] border-[#123D2A]/14 hover:border-[#4CAF50]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm font-bold">
                    {opt.label}
                  </span>
                  {active && (
                    <CheckCircle2 className="w-4 h-4 text-[#B7E36A]" />
                  )}
                </div>
                <p
                  className={`mt-1 text-[11px] ${
                    active ? 'text-white/75' : 'text-[#466052]'
                  }`}
                >
                  {opt.desc}
                </p>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Quantity in Quintals & Price per Quintal (INR) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor="crop-qty"
            className="block text-xs font-semibold text-[#123D2A] mb-1.5"
          >
            Quantity (in quintals) *
          </label>
          <div className="relative">
            <Scale className="w-4 h-4 text-[#466052]/70 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="crop-qty"
              type="number"
              min="0.1"
              step="0.1"
              value={quantityQuintals}
              onChange={(e) => {
                setQuantityQuintals(e.target.value);
                if (errors.quantityQuintals)
                  setErrors((p) => ({ ...p, quantityQuintals: '' }));
              }}
              placeholder="e.g. 25"
              className="w-full pl-10 pr-20 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50] tabular-nums"
            />
            <span className="text-[11px] font-mono text-[#466052] absolute right-3.5 top-1/2 -translate-y-1/2">
              quintals
            </span>
          </div>
          <p className="mt-1 text-[11px] text-[#466052]">
            {validQty > 0
              ? `= ${(validQty * 100).toLocaleString('en-IN')} kg (${(validQty / 10).toFixed(2)} metric tons)`
              : '1 quintal = 100 kg'}
          </p>
          {errors.quantityQuintals && (
            <p className="mt-1 text-[11px] font-medium text-red-700">
              {errors.quantityQuintals}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="crop-price"
            className="block text-xs font-semibold text-[#123D2A] mb-1.5"
          >
            Price per quintal (INR) *
          </label>
          <div className="relative">
            <IndianRupee className="w-4 h-4 text-[#466052]/70 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="crop-price"
              type="number"
              min="1"
              step="1"
              value={pricePerQuintal}
              onChange={(e) => {
                setPricePerQuintal(e.target.value);
                if (errors.pricePerQuintal)
                  setErrors((p) => ({ ...p, pricePerQuintal: '' }));
              }}
              placeholder="e.g. 2600"
              className="w-full pl-10 pr-24 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50] tabular-nums"
            />
            <span className="text-[11px] font-mono text-[#466052] absolute right-3.5 top-1/2 -translate-y-1/2">
              ₹ / quintal
            </span>
          </div>
          <p className="mt-1 text-[11px] text-[#466052] tabular-nums">
            {validPrice > 0
              ? `= ₹${pricePerKgDisplay}/kg · Total lot value: ₹${Math.round(estimatedLotValue).toLocaleString('en-IN')}`
              : 'Price automatically converts to ₹/kg for buyers'}
          </p>
          {errors.pricePerQuintal && (
            <p className="mt-1 text-[11px] font-medium text-red-700">
              {errors.pricePerQuintal}
            </p>
          )}
        </div>
      </div>

      {/* Location: Village, District, State, Harvest Date */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div>
          <label
            htmlFor="crop-village"
            className="block text-xs font-semibold text-[#123D2A] mb-1.5"
          >
            Village *
          </label>
          <div className="relative">
            <MapPin className="w-4 h-4 text-[#466052]/70 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="crop-village"
              type="text"
              maxLength={80}
              value={village}
              onChange={(e) => {
                setVillage(e.target.value);
                if (errors.village) setErrors((p) => ({ ...p, village: '' }));
              }}
              placeholder="Pimpalgaon"
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
            />
          </div>
          {errors.village && (
            <p className="mt-1 text-[11px] font-medium text-red-700">
              {errors.village}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="crop-district"
            className="block text-xs font-semibold text-[#123D2A] mb-1.5"
          >
            District *
          </label>
          <input
            id="crop-district"
            type="text"
            maxLength={80}
            value={district}
            onChange={(e) => {
              setDistrict(e.target.value);
              if (errors.district) setErrors((p) => ({ ...p, district: '' }));
            }}
            placeholder="Nashik"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
          />
          {errors.district && (
            <p className="mt-1 text-[11px] font-medium text-red-700">
              {errors.district}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="crop-state"
            className="block text-xs font-semibold text-[#123D2A] mb-1.5"
          >
            State
          </label>
          <select
            id="crop-state"
            value={stateName}
            onChange={(e) => setStateName(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
          >
            {INDIAN_STATES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="crop-date"
            className="block text-xs font-semibold text-[#123D2A] mb-1.5"
          >
            Harvest date *
          </label>
          <div className="relative">
            <Calendar className="w-4 h-4 text-[#466052]/70 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="crop-date"
              type="date"
              value={harvestDate}
              onChange={(e) => {
                setHarvestDate(e.target.value);
                if (errors.harvestDate)
                  setErrors((p) => ({ ...p, harvestDate: '' }));
              }}
              className="w-full pl-9 pr-2.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
            />
          </div>
          {errors.harvestDate && (
            <p className="mt-1 text-[11px] font-medium text-red-700">
              {errors.harvestDate}
            </p>
          )}
        </div>
      </div>

      {/* Crop Photograph Upload (Firebase Storage) */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="text-xs font-semibold text-[#123D2A]">
            Crop photograph
          </label>
          <button
            type="button"
            onClick={() => setShowUrlInput((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#4CAF50] hover:text-[#123D2A] cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>{showUrlInput ? 'Hide URL field' : 'Paste image URL'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => !uploading && fileInputRef.current?.click()}
            className={`md:col-span-7 rounded-2xl border-2 border-dashed p-5 text-center transition-colors cursor-pointer ${
              dragging
                ? 'border-[#4CAF50] bg-[#EFF4E9]'
                : 'border-[#123D2A]/20 bg-[#F8FAF5] hover:border-[#4CAF50]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
            {uploading ? (
              <div className="py-2">
                <Loader2 className="w-7 h-7 animate-spin text-[#4CAF50] mx-auto" />
                <p className="mt-2 text-xs font-semibold text-[#123D2A]">
                  Uploading to Firebase Storage... {uploadProgress}%
                </p>
                <div className="mt-2.5 h-1.5 w-full max-w-[220px] mx-auto rounded-full bg-[#123D2A]/10 overflow-hidden">
                  <div
                    className="h-full bg-[#4CAF50] transition-all duration-200"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="py-1">
                <UploadCloud className="w-7 h-7 text-[#4CAF50] mx-auto" />
                <p className="mt-2 text-sm font-semibold text-[#123D2A]">
                  Click to upload or drag a crop photo here
                </p>
                <p className="mt-1 text-[11px] text-[#466052]">
                  JPG, PNG, or WebP up to 8 MB · Auto-compressed for fast upload
                </p>
              </div>
            )}
          </div>

          <div className="md:col-span-5">
            {image ? (
              <div className="relative rounded-2xl overflow-hidden border border-[#123D2A]/12 aspect-[16/10] bg-[#EFF4E9]">
                <img
                  src={image}
                  alt="Crop preview"
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setImage('')}
                  aria-label="Remove crop image"
                  className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-[#0B261A]/75 text-white hover:bg-red-700 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border border-[#123D2A]/10 bg-[#EFF4E9]/60 aspect-[16/10] flex flex-col items-center justify-center text-[#466052] p-4">
                <ImagePlus className="w-6 h-6 opacity-60" />
                <p className="mt-1.5 text-[11px] font-medium text-center">
                  Photo preview will appear here
                </p>
              </div>
            )}
          </div>
        </div>

        {showUrlInput && (
          <input
            type="url"
            value={image}
            onChange={(e) => {
              setImage(e.target.value);
              if (errors.image) setErrors((p) => ({ ...p, image: '' }));
            }}
            placeholder="https://..."
            className="mt-3 w-full px-3.5 py-2 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-xs focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
          />
        )}

        {/* Quick Farm2Connect verified visual presets */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium text-[#466052]">
            Or use a sample photo:
          </span>
          {SAMPLE_PHOTOS.map((sample) => (
            <button
              key={sample.label}
              type="button"
              onClick={() => {
                setImage(sample.url);
                setUploadError('');
                if (errors.image) setErrors((p) => ({ ...p, image: '' }));
              }}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                image === sample.url
                  ? 'bg-[#123D2A] text-white border-[#123D2A]'
                  : 'bg-white text-[#123D2A] border-[#123D2A]/14 hover:border-[#4CAF50]'
              }`}
            >
              {sample.label}
            </button>
          ))}
        </div>

        {uploadError && (
          <p
            role="alert"
            className="mt-2.5 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2 text-[11px] font-medium text-amber-900 leading-relaxed"
          >
            {uploadError}
          </p>
        )}
        {errors.image && (
          <p className="mt-1 text-[11px] font-medium text-red-700">
            {errors.image}
          </p>
        )}
      </div>

      {/* Description */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label
            htmlFor="crop-desc"
            className="text-xs font-semibold text-[#123D2A]"
          >
            Description *
          </label>
          <span className="text-[11px] font-mono text-[#466052]">
            {description.length}/1000
          </span>
        </div>
        <textarea
          id="crop-desc"
          rows={3}
          maxLength={1000}
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
            if (errors.description)
              setErrors((p) => ({ ...p, description: '' }));
          }}
          placeholder="Describe freshness, sorting, moisture level, packing type (crates/sacks), and preferred pickup timing..."
          className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
        />
        {errors.description && (
          <p className="mt-1 text-[11px] font-medium text-red-700">
            {errors.description}
          </p>
        )}
      </div>

      {/* Status selector + Submit */}
      <div className="pt-3 border-t border-[#123D2A]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <label
            htmlFor="crop-status"
            className="text-xs font-semibold text-[#466052]"
          >
            Listing status:
          </label>
          <select
            id="crop-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as ListingStatus)}
            className="px-3 py-2 rounded-xl bg-[#F8FAF5] border border-[#123D2A]/15 text-xs font-semibold text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50]"
          >
            <option value="published">Published (live for buyers)</option>
            <option value="draft">Draft (hidden until ready)</option>
            <option value="paused">Paused</option>
            <option value="sold">Sold Out</option>
          </select>
        </div>

        <div className="flex items-center gap-3">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-5 py-2.5 rounded-full border border-[#123D2A]/18 text-sm font-semibold text-[#123D2A] hover:bg-[#EFF4E9] transition-colors cursor-pointer"
            >
              Cancel
            </button>
          )}
          <motion.button
            type="submit"
            whileTap={{ scale: 0.97 }}
            disabled={saving || uploading}
            className="px-6 py-2.5 rounded-full bg-[#123D2A] text-[#F8FAF5] text-sm font-semibold hover:bg-[#1B4E37] disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center gap-2 shadow-[0_12px_28px_-14px_rgba(18,61,42,0.55)]"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin text-[#B7E36A]" />}
            <span>
              {submitLabel ||
                (initialListing ? 'Save Listing Changes' : 'Save Crop Listing')}
            </span>
          </motion.button>
        </div>
      </div>
    </form>
  );
}

interface CropFormModalProps {
  open: boolean;
  farmerId: string;
  defaultVillage?: string;
  defaultDistrict?: string;
  defaultState?: string;
  listing: CropListingRecord | null;
  onClose: () => void;
  onSave: (input: CropListingInput, existingId?: string) => Promise<void>;
}

export function CropFormModal({
  open,
  farmerId,
  defaultVillage,
  defaultDistrict,
  defaultState,
  listing,
  onClose,
  onSave,
}: CropFormModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="crop-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#0B261A]/70 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.97 }}
            transition={{ duration: 0.26, ease: EASE_EDITORIAL }}
            className="relative z-10 w-full max-w-3xl rounded-3xl bg-white text-[#123D2A] p-6 sm:p-8 shadow-2xl border border-[#123D2A]/10 max-h-[92vh] overflow-y-auto clean-scroll"
          >
            <div className="flex items-center justify-between gap-4 pb-5 mb-6 border-b border-[#123D2A]/10">
              <div>
                <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#4CAF50]">
                  {listing ? 'Edit Harvest Lot' : 'New Harvest Lot'}
                </p>
                <h2
                  id="crop-modal-title"
                  className="font-display text-2xl font-bold text-[#123D2A]"
                >
                  {listing ? `Update ${listing.name}` : 'Add New Crop'}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="w-9 h-9 rounded-full hover:bg-[#EFF4E9] flex items-center justify-center text-[#466052] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <CropFormFields
              farmerId={farmerId}
              defaultVillage={defaultVillage}
              defaultDistrict={defaultDistrict}
              defaultState={defaultState}
              initialListing={listing}
              onCancel={onClose}
              onSave={async (input, existingId) => {
                await onSave(input, existingId);
                onClose();
              }}
            />
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
