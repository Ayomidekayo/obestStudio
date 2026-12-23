import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from "react";
import {
  catalogApi,
  type CategoryInput,
  type CatalogPackage,
  type PackageInput,
  type ServiceCategory,
} from "../lib/catalog.api";
import { uploadStudioImage } from "../lib/media.api";

const money = (kobo: number | null) =>
  kobo === null
    ? "Set a starting price"
    : new Intl.NumberFormat("en-NG", {
        style: "currency",
        currency: "NGN",
        maximumFractionDigits: 0,
      }).format(kobo / 100);
const toNaira = (kobo: number | null) =>
  kobo === null ? "" : String(kobo / 100);

function getPackagePromotion(item: CatalogPackage) {
  const now = new Date();
  const startsAt = item.discountStartsAt
    ? new Date(item.discountStartsAt)
    : null;
  const endsAt = item.discountEndsAt ? new Date(item.discountEndsAt) : null;
  const configured =
    item.discountEnabled &&
    Boolean(item.discountType) &&
    Boolean(item.discountValue);
  const active =
    configured && (!startsAt || startsAt <= now) && (!endsAt || endsAt >= now);
  const scheduled = configured && Boolean(startsAt && startsAt > now);
  const expired = configured && Boolean(endsAt && endsAt < now);
  if (!active || !item.discountValue || !item.discountType) {
    return {
      active: false,
      salePriceKobo: item.priceKobo,
      label: scheduled
        ? "Promotion scheduled"
        : expired
          ? "Promotion ended"
          : null,
    };
  }
  const discountKobo =
    item.discountType === "PERCENTAGE"
      ? Math.floor((item.priceKobo * item.discountValue) / 100)
      : item.discountValue;
  const safeDiscount = Math.min(
    Math.max(0, item.priceKobo - 1),
    Math.max(0, discountKobo),
  );
  const label =
    item.discountType === "PERCENTAGE"
      ? `${item.discountValue}% OFF`
      : `SAVE ${money(safeDiscount)}`;
  return {
    active: safeDiscount > 0,
    salePriceKobo: item.priceKobo - safeDiscount,
    label,
  };
}

function getDraftPromotion(
  priceNaira: string,
  enabled: boolean,
  type: PackageDraft["discountType"],
  value: string,
) {
  const priceKobo = Math.round(Number(priceNaira) * 100);
  const discountValue = Number(value);
  if (
    !enabled ||
    !Number.isFinite(priceKobo) ||
    priceKobo <= 0 ||
    !Number.isFinite(discountValue) ||
    discountValue <= 0
  )
    return null;
  const rawDiscount =
    type === "PERCENTAGE"
      ? Math.floor((priceKobo * discountValue) / 100)
      : Math.round(discountValue * 100);
  const discountKobo = Math.min(
    Math.max(0, priceKobo - 1),
    Math.max(0, rawDiscount),
  );
  if (!discountKobo) return null;
  return {
    original: priceKobo,
    sale: priceKobo - discountKobo,
    label:
      type === "PERCENTAGE"
        ? `${discountValue}% OFF`
        : `SAVE ${money(discountKobo)}`,
  };
}

interface CategoryDraft {
  name: string;
  description: string;
  imageUrl: string;
  startingPriceNaira: string;
  isActive: boolean;
  sortOrder: string;
}
interface PackageDraft {
  serviceCategoryId: string;
  name: string;
  tagline: string;
  shortDescription: string;
  description: string;
  priceNaira: string;
  paymentPolicy: PackageInput["paymentPolicy"];
  depositPercentage: string;
  allowPayLater: boolean;
  includedPhotos: string;
  durationMinutes: string;
  featuresText: string;
  badge: string;
  imageUrl: string;
  isFeatured: boolean;
  isActive: boolean;
  sortOrder: string;
  discountEnabled: boolean;
  discountType: NonNullable<PackageInput["discountType"]>;
  discountValue: string;
  discountStartsAt: string;
  discountEndsAt: string;
}

const blankCategory = (): CategoryDraft => ({
  name: "",
  description: "",
  imageUrl: "",
  startingPriceNaira: "",
  isActive: true,
  sortOrder: "0",
});
const blankPackage = (categoryId = ""): PackageDraft => ({
  serviceCategoryId: categoryId,
  name: "",
  tagline: "",
  shortDescription: "",
  description: "",
  priceNaira: "",
  paymentPolicy: "FLEXIBLE",
  depositPercentage: "30",
  allowPayLater: true,
  includedPhotos: "5",
  durationMinutes: "60",
  featuresText: "",
  badge: "",
  imageUrl: "",
  isFeatured: false,
  isActive: true,
  sortOrder: "0",
  discountEnabled: false,
  discountType: "PERCENTAGE",
  discountValue: "10",
  discountStartsAt: "",
  discountEndsAt: "",
});

function TextField({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  min,
  max,
  step,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  min?: string;
  max?: string;
  step?: string;
}) {
  return (
    <label className="block text-xs font-semibold text-[#526e70]">
      {label}
      <input
        type={type}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="mt-2 w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 text-sm font-normal text-[#315564] outline-none transition placeholder:text-[#a4b1ae] focus:border-[#8cae9d] focus:ring-4 focus:ring-[#e7f0e9]"
      />
    </label>
  );
}

function TextAreaField({
  label,
  value,
  onChange,
  placeholder,
  rows = 3,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
}) {
  return (
    <label className="block text-xs font-semibold text-[#526e70]">
      {label}
      <textarea
        rows={rows}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="mt-2 w-full resize-y rounded-xl border border-[#dfe7df] bg-white px-4 py-3 text-sm font-normal leading-6 text-[#315564] outline-none transition placeholder:text-[#a4b1ae] focus:border-[#8cae9d] focus:ring-4 focus:ring-[#e7f0e9]"
      />
    </label>
  );
}

function Toggle({
  label,
  checked,
  onChange,
  help,
  disabled = false,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  help?: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-[#e6ece5] bg-[#fbfcf9] px-4 py-3">
      <div>
        <p className="text-xs font-semibold text-[#405f64]">{label}</p>
        {help && (
          <p className="mt-1 text-[10px] leading-5 text-[#879895]">{help}</p>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-disabled={disabled}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition disabled:cursor-not-allowed disabled:opacity-60 ${checked ? "bg-[#4e8b70]" : "bg-[#cbd5cf]"}`}
      >
        <span
          className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${checked ? "left-6" : "left-1"}`}
        />
      </button>
    </div>
  );
}

function ImagePicker({
  imageUrl,
  uploading,
  inputRef,
  onChoose,
  onRemove,
  label,
}: {
  imageUrl: string;
  uploading: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  onChoose: (file?: File) => void;
  onRemove: () => void;
  label: string;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-[#cfded2] bg-white p-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="h-32 w-full overflow-hidden rounded-xl bg-[#f2f5ef] sm:w-44">
          {imageUrl ? (
            <img
              src={imageUrl}
              alt={`${label} preview`}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="grid h-full place-items-center text-center text-xs text-[#8da097]">
              <span>
                <span className="block text-2xl">▧</span>Image preview
              </span>
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-[#405f64]">{label}</p>
          <p className="mt-1 text-[11px] leading-5 text-[#879895]">
            Upload a clear JPG, PNG or WEBP image. The image is stored in the
            studio's Cloudinary media library.
          </p>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(event) => onChoose(event.target.files?.[0])}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={uploading}
              className="rounded-full bg-[#315c6e] px-4 py-2.5 text-[11px] font-semibold text-white disabled:opacity-60"
            >
              {uploading
                ? "Uploading…"
                : imageUrl
                  ? "Change image"
                  : "Upload image"}
            </button>
            {imageUrl && (
              <button
                type="button"
                onClick={onRemove}
                className="rounded-full border border-[#eadad2] px-4 py-2.5 text-[11px] font-semibold text-[#a66b58]"
              >
                Remove
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function StaffCatalogPage() {
  const [tab, setTab] = useState<"categories" | "packages">("categories");
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [packages, setPackages] = useState<CatalogPackage[]>([]);
  const [categoryDraft, setCategoryDraft] =
    useState<CategoryDraft>(blankCategory());
  const [packageDraft, setPackageDraft] =
    useState<PackageDraft>(blankPackage());
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(
    null,
  );
  const [editingPackageId, setEditingPackageId] = useState<string | null>(null);
  const [categoryEditorOpen, setCategoryEditorOpen] = useState(false);
  const [packageEditorOpen, setPackageEditorOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const categoryImageRef = useRef<HTMLInputElement>(null);
  const packageImageRef = useRef<HTMLInputElement>(null);

  async function loadAll() {
    setLoading(true);
    setError("");
    try {
      const [categoryResponse, packageResponse] = await Promise.all([
        catalogApi.categories(),
        catalogApi.packages(),
      ]);
      setCategories(categoryResponse.data);
      setPackages(packageResponse.data);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not load services and packages.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  function beginCategoryCreate() {
    setEditingCategoryId(null);
    setCategoryDraft(blankCategory());
    setCategoryEditorOpen(true);
    setError("");
    setNotice("");
  }
  function beginCategoryEdit(category: ServiceCategory) {
    setEditingCategoryId(category.id);
    setCategoryDraft({
      name: category.name,
      description: category.description ?? "",
      imageUrl: category.imageUrl ?? "",
      startingPriceNaira: toNaira(category.startingPriceKobo),
      isActive: category.isActive,
      sortOrder: String(category.sortOrder),
    });
    setCategoryEditorOpen(true);
    setError("");
    setNotice("");
  }
  function beginPackageCreate() {
    setEditingPackageId(null);
    setPackageDraft(
      blankPackage(categories.find((item) => item.isActive)?.id ?? ""),
    );
    setPackageEditorOpen(true);
    setError("");
    setNotice("");
  }
  function beginPackageEdit(item: CatalogPackage) {
    setEditingPackageId(item.id);
    setPackageDraft({
      serviceCategoryId: item.serviceCategoryId ?? "",
      name: item.name,
      tagline: item.tagline,
      shortDescription: item.shortDescription,
      description: item.description,
      priceNaira: toNaira(item.priceKobo),
      paymentPolicy: item.paymentPolicy,
      depositPercentage: String(item.depositPercentage),
      allowPayLater: item.allowPayLater,
      includedPhotos: String(item.includedPhotos),
      durationMinutes:
        item.durationMinutes === null ? "" : String(item.durationMinutes),
      featuresText: item.features.join("\n"),
      badge: item.badge ?? "",
      imageUrl: item.imageUrl,
      isFeatured: item.isFeatured,
      isActive: item.isActive,
      sortOrder: String(item.sortOrder),
      discountEnabled: item.discountEnabled,
      discountType: item.discountType ?? "PERCENTAGE",
      discountValue:
        item.discountValue === null
          ? "10"
          : item.discountType === "FIXED_AMOUNT"
            ? String(item.discountValue / 100)
            : String(item.discountValue),
      discountStartsAt: item.discountStartsAt
        ? item.discountStartsAt.slice(0, 16)
        : "",
      discountEndsAt: item.discountEndsAt
        ? item.discountEndsAt.slice(0, 16)
        : "",
    });
    setPackageEditorOpen(true);
    setError("");
    setNotice("");
  }
async function uploadImage(
  file: File | undefined,
  assetType: "SERVICE_CATEGORY" | "PACKAGE_IMAGE",
) {
  if (!file) return;

  setUploading(true);
  setError("");
  setNotice("");

  try {
    const result = await uploadStudioImage(file, assetType);
    const imageUrl = result.secure_url;

    if (assetType === "SERVICE_CATEGORY") {
      if (editingCategoryId) {
        // Persist only the category image.
        await catalogApi.updateCategoryImage(
          editingCategoryId,
          imageUrl,
        );

        // Update the category card immediately without reloading.
        setCategories((current) =>
          current.map((category) =>
            category.id === editingCategoryId
              ? { ...category, imageUrl }
              : category,
          ),
        );

        setNotice("Category photograph updated successfully.");
      } else {
        setNotice(
          "Image uploaded. It will be saved when you create the category.",
        );
      }

      // Update the form preview.
      setCategoryDraft((current) => ({
        ...current,
        imageUrl,
      }));
    } else {
      if (editingPackageId) {
        // Persist only the package image.
        await catalogApi.updatePackageImage(
          editingPackageId,
          imageUrl,
        );

        // Update the package card immediately without reloading.
        setPackages((current) =>
          current.map((item) =>
            item.id === editingPackageId
              ? { ...item, imageUrl }
              : item,
          ),
        );

        setNotice("Package photograph updated successfully.");
      } else {
        setNotice(
          "Image uploaded. It will be saved when you create the package.",
        );
      }

      // Update the form preview.
      setPackageDraft((current) => ({
        ...current,
        imageUrl,
      }));
    }
  } catch (caught) {
    setError(
      caught instanceof Error
        ? caught.message
        : "Image upload failed.",
    );
  } finally {
    setUploading(false);

    if (categoryImageRef.current) {
      categoryImageRef.current.value = "";
    }

    if (packageImageRef.current) {
      packageImageRef.current.value = "";
    }
  }
}

  async function saveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      if (!categoryDraft.imageUrl)
        throw new Error("Upload a category image before saving.");
      const input: CategoryInput = {
        name: categoryDraft.name.trim(),
        description: categoryDraft.description.trim() || null,
        imageUrl: categoryDraft.imageUrl,
        startingPriceKobo: categoryDraft.startingPriceNaira.trim()
          ? Math.round(Number(categoryDraft.startingPriceNaira) * 100)
          : null,
        isActive: categoryDraft.isActive,
        sortOrder: Number(categoryDraft.sortOrder) || 0,
      };
      if (editingCategoryId)
        await catalogApi.updateCategory(editingCategoryId, input);
      else await catalogApi.createCategory(input);
      setCategoryEditorOpen(false);
      setNotice(editingCategoryId ? "Category updated." : "Category created.");
      await loadAll();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not save the category.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function savePackage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const priceKobo = Math.round(Number(packageDraft.priceNaira) * 100);
      const discountValue = packageDraft.discountEnabled
        ? packageDraft.discountType === "FIXED_AMOUNT"
          ? Math.round(Number(packageDraft.discountValue) * 100)
          : Number(packageDraft.discountValue)
        : null;
      const input: PackageInput = {
        serviceCategoryId: packageDraft.serviceCategoryId,
        name: packageDraft.name.trim(),
        tagline: packageDraft.tagline.trim(),
        shortDescription: packageDraft.shortDescription.trim(),
        description: packageDraft.description.trim(),
        priceKobo,
        paymentPolicy: packageDraft.paymentPolicy,
        depositPercentage:
          packageDraft.paymentPolicy === "FULL_PAYMENT"
            ? 100
            : Number(packageDraft.depositPercentage),
        allowPayLater:
          packageDraft.paymentPolicy === "FULL_PAYMENT"
            ? false
            : packageDraft.allowPayLater,
        includedPhotos: Number(packageDraft.includedPhotos) || 0,
        durationMinutes: packageDraft.durationMinutes.trim()
          ? Number(packageDraft.durationMinutes)
          : null,
        features: packageDraft.featuresText
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean),
        badge: packageDraft.badge.trim() || null,
        imageUrl: packageDraft.imageUrl,
        isFeatured: packageDraft.isFeatured,
        isActive: packageDraft.isActive,
        sortOrder: Number(packageDraft.sortOrder) || 0,
        discountEnabled: packageDraft.discountEnabled,
        discountType: packageDraft.discountEnabled
          ? packageDraft.discountType
          : null,
        discountValue,
        discountStartsAt:
          packageDraft.discountEnabled && packageDraft.discountStartsAt
            ? new Date(packageDraft.discountStartsAt).toISOString()
            : null,
        discountEndsAt:
          packageDraft.discountEnabled && packageDraft.discountEndsAt
            ? new Date(packageDraft.discountEndsAt).toISOString()
            : null,
      };
      if (!packageDraft.imageUrl)
        throw new Error("Upload a package image before saving.");
      if (!Number.isFinite(priceKobo) || priceKobo < 100)
        throw new Error("Enter a valid package price.");
      if (editingPackageId)
        await catalogApi.updatePackage(editingPackageId, input);
      else await catalogApi.createPackage(input);
      setPackageEditorOpen(false);
      setNotice(editingPackageId ? "Package updated." : "Package created.");
      await loadAll();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not save the package.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleCategory(category: ServiceCategory) {
    setError("");
    setNotice("");
    try {
      await catalogApi.setCategoryActive(category.id, !category.isActive);
      setNotice(
        category.isActive
          ? "Category hidden from the public website."
          : "Category is now visible.",
      );
      await loadAll();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not update category.",
      );
    }
  }
  async function togglePackage(item: CatalogPackage) {
    setError("");
    setNotice("");
    try {
      await catalogApi.setPackageActive(item.id, !item.isActive);
      setNotice(
        item.isActive
          ? "Package hidden from the public website."
          : "Package is now available.",
      );
      await loadAll();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not update package.",
      );
    }
  }

  const activeCategories = useMemo(
    () => categories.filter((item) => item.isActive),
    [categories],
  );

  return (
    <main className="min-h-screen bg-[#f7f5ef] px-4 py-8 text-[#315767] sm:px-7 lg:px-10 lg:py-10">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#a17c4e]">
              Website catalogue
            </p>
            <h1 className="mt-3 font-serif text-3xl text-[#254f62] sm:text-4xl">
              Services & packages
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-[#71838a]">
              Manage the service categories visitors explore, the packages they
              can book, pricing, photographs and promotional discounts.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="w-fit rounded-full border border-[#d6dfdc] bg-white px-5 py-3 text-xs font-semibold text-[#315767]"
          >
            Refresh catalogue
          </button>
        </div>
        {error && (
          <div
            role="alert"
            className="mt-6 rounded-xl border border-[#eed8d0] bg-[#fff6f2] px-4 py-3 text-xs text-[#a85f4e]"
          >
            {error}
          </div>
        )}
        {notice && (
          <div
            role="status"
            className="mt-6 rounded-xl border border-[#d8e8dc] bg-[#f1f8f1] px-4 py-3 text-xs text-[#47745c]"
          >
            {notice}
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center gap-2 border-b border-[#e4e9e2] pb-3">
          <button
            type="button"
            onClick={() => {
              setTab("categories");
              setCategoryEditorOpen(false);
              setPackageEditorOpen(false);
            }}
            className={`rounded-full px-5 py-2.5 text-xs font-semibold ${tab === "categories" ? "bg-[#315c6e] text-white" : "bg-white text-[#607b7b]"}`}
          >
            Categories{" "}
            <span className="ml-1 opacity-70">{categories.length}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("packages");
              setCategoryEditorOpen(false);
              setPackageEditorOpen(false);
            }}
            className={`rounded-full px-5 py-2.5 text-xs font-semibold ${tab === "packages" ? "bg-[#315c6e] text-white" : "bg-white text-[#607b7b]"}`}
          >
            Packages <span className="ml-1 opacity-70">{packages.length}</span>
          </button>
          <div className="flex-1" />
          {tab === "categories" ? (
            <button
              type="button"
              onClick={beginCategoryCreate}
              className="rounded-full bg-[#b58b4d] px-5 py-3 text-xs font-semibold text-white"
            >
              + Add category
            </button>
          ) : (
            <button
              type="button"
              onClick={beginPackageCreate}
              disabled={!activeCategories.length}
              className="rounded-full bg-[#b58b4d] px-5 py-3 text-xs font-semibold text-white disabled:opacity-50"
            >
              + Add package
            </button>
          )}
        </div>

        {loading ? (
          <div className="py-20 text-center text-sm text-[#829196]">
            Loading catalogue…
          </div>
        ) : tab === "categories" ? (
          <>
            <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {categories.map((category) => (
                <article
                  key={category.id}
                  className="overflow-hidden rounded-[1.5rem] border border-[#e2e8e1] bg-white"
                >
                  <div className="relative h-48 bg-[#e9eeeb]">
                    {category.imageUrl ? (
                      <img
                        src={category.imageUrl}
                        alt={category.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="grid h-full place-items-center text-sm text-[#8a9a91]">
                        Upload a category image
                      </div>
                    )}
                    <span
                      className={`absolute left-4 top-4 rounded-full px-3 py-1.5 text-[10px] font-bold ${category.isActive ? "bg-[#eff7ee] text-[#4d805e]" : "bg-[#f5f0e8] text-[#967b51]"}`}
                    >
                      {category.isActive ? "VISIBLE" : "HIDDEN"}
                    </span>
                  </div>
                  <div className="p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="font-serif text-xl text-[#254f62]">
                          {category.name}
                        </h2>
                        <p className="mt-1 text-xs leading-5 text-[#809096]">
                          {category.description || "No description added."}
                        </p>
                      </div>
                      <span className="rounded-full bg-[#f4f7f2] px-2.5 py-1 text-[10px] text-[#71877c]">
                        {category._count?.packages ?? 0} packages
                      </span>
                    </div>
                    <p className="mt-4 text-sm font-semibold text-[#315767]">
                      {category.startingPriceKobo !== null
                        ? `From ${money(category.startingPriceKobo)}`
                        : "Starting price follows package pricing"}
                    </p>
                    <div className="mt-5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => beginCategoryEdit(category)}
                        className="rounded-full border border-[#d6dfdc] px-4 py-2.5 text-[11px] font-semibold"
                      >
                        Edit category
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleCategory(category)}
                        className="rounded-full border border-[#e7dfd2] px-4 py-2.5 text-[11px] font-semibold text-[#8c754c]"
                      >
                        {category.isActive ? "Hide category" : "Show category"}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
              {!categories.length && (
                <div className="col-span-full rounded-2xl border border-dashed border-[#d7e2d7] bg-white px-6 py-14 text-center">
                  <h2 className="font-serif text-2xl text-[#315767]">
                    Create your first service category
                  </h2>
                  <p className="mx-auto mt-2 max-w-lg text-sm text-[#849397]">
                    Examples include Portrait Photography, Events &
                    Celebrations, Corporate Photography and Podcast Production.
                  </p>
                  <button
                    type="button"
                    onClick={beginCategoryCreate}
                    className="mt-5 rounded-full bg-[#315c6e] px-5 py-3 text-xs font-semibold text-white"
                  >
                    Add first category
                  </button>
                </div>
              )}
            </div>
            {categoryEditorOpen && (
              <form
                onSubmit={(event) => void saveCategory(event)}
                className="mt-8 rounded-[1.5rem] border border-[#e1e9e1] bg-white p-5 sm:p-7"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#a18150]">
                      Category editor
                    </p>
                    <h2 className="mt-1 font-serif text-2xl text-[#315666]">
                      {editingCategoryId ? "Edit category" : "Create category"}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCategoryEditorOpen(false)}
                    className="rounded-full px-3 py-2 text-xs text-[#718681] hover:bg-[#f5f7f3]"
                  >
                    Close
                  </button>
                </div>
                <div className="mt-6 grid gap-5 md:grid-cols-2">
                  <TextField
                    label="Category name"
                    value={categoryDraft.name}
                    onChange={(value) =>
                      setCategoryDraft((current) => ({
                        ...current,
                        name: value,
                      }))
                    }
                    placeholder="e.g. Portrait Photography"
                  />
                  <TextField
                    label="Starting price in naira (optional)"
                    value={categoryDraft.startingPriceNaira}
                    onChange={(value) =>
                      setCategoryDraft((current) => ({
                        ...current,
                        startingPriceNaira: value,
                      }))
                    }
                    type="number"
                    min="0"
                    step="100"
                    placeholder="Leave blank to calculate from packages"
                  />
                  <div className="md:col-span-2">
                    <TextAreaField
                      label="Category description"
                      value={categoryDraft.description}
                      onChange={(value) =>
                        setCategoryDraft((current) => ({
                          ...current,
                          description: value,
                        }))
                      }
                      placeholder="Explain what customers can book in this category."
                    />
                  </div>
                  <div className="md:col-span-2">
                    <ImagePicker
                      label="Category photograph"
                      imageUrl={categoryDraft.imageUrl}
                      uploading={uploading}
                      inputRef={categoryImageRef}
                      onChoose={(file) =>
                        void uploadImage(file, "SERVICE_CATEGORY")
                      }
                      onRemove={() =>
                        setCategoryDraft((current) => ({
                          ...current,
                          imageUrl: "",
                        }))
                      }
                    />
                  </div>
                  <div className="md:col-span-2 grid gap-4 sm:grid-cols-2">
                    <TextField
                      label="Display order"
                      value={categoryDraft.sortOrder}
                      onChange={(value) =>
                        setCategoryDraft((current) => ({
                          ...current,
                          sortOrder: value,
                        }))
                      }
                      type="number"
                      min="0"
                    />
                    <Toggle
                      label="Show category on website"
                      checked={categoryDraft.isActive}
                      onChange={(value) =>
                        setCategoryDraft((current) => ({
                          ...current,
                          isActive: value,
                        }))
                      }
                    />
                  </div>
                </div>
                <div className="mt-6 flex flex-wrap gap-3">
                  <button
                    type="submit"
                    disabled={
                      saving || uploading || categoryDraft.imageUrl === ""
                    }
                    className="rounded-full bg-[#315c6e] px-6 py-3 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {saving
                      ? "Saving…"
                      : editingCategoryId
                        ? "Save category"
                        : "Create category"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCategoryEditorOpen(false)}
                    className="rounded-full border border-[#d6dfdc] px-6 py-3 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </>
        ) : (
          <>
            <div className="mt-6 overflow-hidden rounded-[1.5rem] border border-[#e2e8e1] bg-white">
              {packages.map((item) => (
                <article
                  key={item.id}
                  className="flex flex-col gap-4 border-b border-[#edf0eb] p-4 last:border-b-0 sm:flex-row sm:items-center sm:p-5"
                >
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    className="h-24 w-full rounded-xl bg-[#eef2ee] object-cover sm:w-32"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-serif text-xl text-[#254f62]">
                        {item.name}
                      </h2>
                      {item.discountEnabled && (
                        <span className="rounded-full bg-[#fff1df] px-2.5 py-1 text-[10px] font-bold text-[#9b6c31]">
                          PROMOTION
                        </span>
                      )}
                      {item.isFeatured && (
                        <span className="rounded-full bg-[#edf4ee] px-2.5 py-1 text-[10px] font-bold text-[#4f7b64]">
                          FEATURED
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-[#8a999b]">
                      {item.serviceCategory?.name ?? item.category} ·{" "}
                      {item.includedPhotos} edited images
                      {item.durationMinutes
                        ? ` · ${item.durationMinutes} minutes`
                        : ""}
                    </p>
                    <div className="mt-2 flex flex-wrap items-baseline gap-2 text-sm">
                      {getPackagePromotion(item).active && (
                        <span className="text-xs text-[#9aa5a0] line-through">
                          {money(item.priceKobo)}
                        </span>
                      )}
                      <strong className="font-semibold text-[#315767]">
                        {money(getPackagePromotion(item).salePriceKobo)}
                      </strong>
                      {getPackagePromotion(item).label && (
                        <span
                          className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${getPackagePromotion(item).active ? "bg-[#fff1df] text-[#9b6c31]" : "bg-[#f4f5f1] text-[#829196]"}`}
                        >
                          {getPackagePromotion(item).label}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => beginPackageEdit(item)}
                      className="rounded-full border border-[#d6dfdc] px-4 py-2.5 text-[11px] font-semibold"
                    >
                      Edit package
                    </button>
                    <button
                      type="button"
                      onClick={() => void togglePackage(item)}
                      className="rounded-full border border-[#e7dfd2] px-4 py-2.5 text-[11px] font-semibold text-[#8c754c]"
                    >
                      {item.isActive ? "Turn off" : "Turn on"}
                    </button>
                  </div>
                </article>
              ))}
              {!packages.length && (
                <div className="px-6 py-14 text-center">
                  <h2 className="font-serif text-2xl text-[#315767]">
                    No packages yet
                  </h2>
                  <p className="mt-2 text-sm text-[#849397]">
                    Create a package under one of your active service
                    categories.
                  </p>
                </div>
              )}
            </div>
            {packageEditorOpen && (
              <form
                onSubmit={(event) => void savePackage(event)}
                className="mt-8 rounded-[1.5rem] border border-[#e1e9e1] bg-white p-5 sm:p-7"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#a18150]">
                      Package editor
                    </p>
                    <h2 className="mt-1 font-serif text-2xl text-[#315666]">
                      {editingPackageId ? "Edit package" : "Create package"}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPackageEditorOpen(false)}
                    className="rounded-full px-3 py-2 text-xs text-[#718681] hover:bg-[#f5f7f3]"
                  >
                    Close
                  </button>
                </div>
                <div className="mt-6 grid gap-5 md:grid-cols-2">
                  <label className="block text-xs font-semibold text-[#526e70]">
                    Service category
                    <select
                      required
                      value={packageDraft.serviceCategoryId}
                      onChange={(event) =>
                        setPackageDraft((current) => ({
                          ...current,
                          serviceCategoryId: event.target.value,
                        }))
                      }
                      className="mt-2 w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 text-sm text-[#315564]"
                    >
                      {activeCategories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <TextField
                    label="Package name"
                    value={packageDraft.name}
                    onChange={(value) =>
                      setPackageDraft((current) => ({
                        ...current,
                        name: value,
                      }))
                    }
                    placeholder="e.g. Signature Portrait Session"
                  />
                  <TextField
                    label="Short tagline"
                    value={packageDraft.tagline}
                    onChange={(value) =>
                      setPackageDraft((current) => ({
                        ...current,
                        tagline: value,
                      }))
                    }
                    placeholder="A little more you."
                  />
                  <TextField
                    label="Package price (₦)"
                    value={packageDraft.priceNaira}
                    onChange={(value) =>
                      setPackageDraft((current) => ({
                        ...current,
                        priceNaira: value,
                      }))
                    }
                    type="number"
                    min="1"
                    step="100"
                    placeholder="35000"
                  />
                  <div className="md:col-span-2">
                    <TextAreaField
                      label="Short description shown on cards"
                      value={packageDraft.shortDescription}
                      onChange={(value) =>
                        setPackageDraft((current) => ({
                          ...current,
                          shortDescription: value,
                        }))
                      }
                      placeholder="Describe the value the customer receives."
                    />
                  </div>
                  <div className="md:col-span-2">
                    <TextAreaField
                      label="Full package description"
                      value={packageDraft.description}
                      onChange={(value) =>
                        setPackageDraft((current) => ({
                          ...current,
                          description: value,
                        }))
                      }
                      placeholder="Explain the session, deliverables and what the customer should expect."
                      rows={4}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <ImagePicker
                      label="Package photograph"
                      imageUrl={packageDraft.imageUrl}
                      uploading={uploading}
                      inputRef={packageImageRef}
                      onChoose={(file) =>
                        void uploadImage(file, "PACKAGE_IMAGE")
                      }
                      onRemove={() =>
                        setPackageDraft((current) => ({
                          ...current,
                          imageUrl: "",
                        }))
                      }
                    />
                  </div>
                  <TextField
                    label="Number of edited photographs"
                    value={packageDraft.includedPhotos}
                    onChange={(value) =>
                      setPackageDraft((current) => ({
                        ...current,
                        includedPhotos: value,
                      }))
                    }
                    type="number"
                    min="0"
                  />
                  <TextField
                    label="Session duration in minutes"
                    value={packageDraft.durationMinutes}
                    onChange={(value) =>
                      setPackageDraft((current) => ({
                        ...current,
                        durationMinutes: value,
                      }))
                    }
                    type="number"
                    min="5"
                  />
                  <label className="block text-xs font-semibold text-[#526e70]">
                    Payment policy
                    <select
                      value={packageDraft.paymentPolicy}
                      onChange={(event) =>
                        setPackageDraft((current) => ({
                          ...current,
                          paymentPolicy: event.target
                            .value as PackageDraft["paymentPolicy"],
                          depositPercentage:
                            event.target.value === "FULL_PAYMENT"
                              ? "100"
                              : current.depositPercentage === "100"
                                ? "30"
                                : current.depositPercentage,
                          allowPayLater:
                            event.target.value === "FULL_PAYMENT"
                              ? false
                              : current.allowPayLater,
                        }))
                      }
                      className="mt-2 w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 text-sm text-[#315564]"
                    >
                      <option value="FLEXIBLE">
                        Flexible — full payment or deposit
                      </option>
                      <option value="DEPOSIT">Deposit preferred</option>
                      <option value="FULL_PAYMENT">
                        Full payment required
                      </option>
                    </select>
                  </label>
                  {packageDraft.paymentPolicy === "FULL_PAYMENT" ? (
                    <div className="rounded-xl bg-[#f7f8f4] px-4 py-3 text-xs text-[#71838a]">
                      <strong className="block text-[#315767]">
                        100% payment required
                      </strong>
                      <span className="mt-1 block">
                        Customers must complete full payment before the booking
                        proceeds.
                      </span>
                    </div>
                  ) : (
                    <TextField
                      label="Deposit percentage"
                      value={packageDraft.depositPercentage}
                      onChange={(value) =>
                        setPackageDraft((current) => ({
                          ...current,
                          depositPercentage: value,
                        }))
                      }
                      type="number"
                      min="1"
                      max="99"
                    />
                  )}
                  <TextField
                    label="Badge (optional)"
                    value={packageDraft.badge}
                    onChange={(value) =>
                      setPackageDraft((current) => ({
                        ...current,
                        badge: value,
                      }))
                    }
                    placeholder="MOST POPULAR"
                  />
                  <div className="md:col-span-2">
                    <TextAreaField
                      label="Package features (one per line)"
                      value={packageDraft.featuresText}
                      onChange={(value) =>
                        setPackageDraft((current) => ({
                          ...current,
                          featuresText: value,
                        }))
                      }
                      placeholder={
                        "60-minute studio session\n8 professionally edited images\nPrivate online selection gallery"
                      }
                      rows={5}
                    />
                  </div>
                  <div className="md:col-span-2 rounded-2xl border border-[#e6ece5] bg-[#fbfcf9] p-4">
                    <Toggle
                      label="Allow customers to pay later"
                      checked={packageDraft.allowPayLater}
                      disabled={packageDraft.paymentPolicy === "FULL_PAYMENT"}
                      onChange={(value) =>
                        setPackageDraft((current) => ({
                          ...current,
                          allowPayLater: value,
                        }))
                      }
                      help={
                        packageDraft.paymentPolicy === "FULL_PAYMENT"
                          ? "Unavailable when full payment is required."
                          : "The studio will confirm availability and send payment instructions after reviewing the request."
                      }
                    />
                  </div>
                  <div className="md:col-span-2 rounded-2xl border border-[#eadfcb] bg-[#fffdf8] p-4">
                    <Toggle
                      label="Run a package discount"
                      checked={packageDraft.discountEnabled}
                      onChange={(value) =>
                        setPackageDraft((current) => ({
                          ...current,
                          discountEnabled: value,
                        }))
                      }
                      help="Turn this off to immediately remove the promotion from the public price."
                    />
                    {packageDraft.discountEnabled && (
                      <div className="mt-4 grid gap-4 sm:grid-cols-2">
                        <label className="block text-xs font-semibold text-[#526e70]">
                          Discount type
                          <select
                            value={packageDraft.discountType}
                            onChange={(event) =>
                              setPackageDraft((current) => ({
                                ...current,
                                discountType: event.target
                                  .value as PackageDraft["discountType"],
                              }))
                            }
                            className="mt-2 w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 text-sm text-[#315564]"
                          >
                            <option value="PERCENTAGE">Percentage (%)</option>
                            <option value="FIXED_AMOUNT">
                              Fixed amount (₦)
                            </option>
                          </select>
                        </label>
                        <TextField
                          label={
                            packageDraft.discountType === "PERCENTAGE"
                              ? "Discount percentage"
                              : "Discount amount (₦)"
                          }
                          value={packageDraft.discountValue}
                          onChange={(value) =>
                            setPackageDraft((current) => ({
                              ...current,
                              discountValue: value,
                            }))
                          }
                          type="number"
                          min="1"
                          step={
                            packageDraft.discountType === "PERCENTAGE"
                              ? "1"
                              : "100"
                          }
                        />
                        <TextField
                          label="Promotion starts (optional)"
                          value={packageDraft.discountStartsAt}
                          onChange={(value) =>
                            setPackageDraft((current) => ({
                              ...current,
                              discountStartsAt: value,
                            }))
                          }
                          type="datetime-local"
                        />
                        <TextField
                          label="Promotion ends (optional)"
                          value={packageDraft.discountEndsAt}
                          onChange={(value) =>
                            setPackageDraft((current) => ({
                              ...current,
                              discountEndsAt: value,
                            }))
                          }
                          type="datetime-local"
                        />
                        {getDraftPromotion(
                          packageDraft.priceNaira,
                          packageDraft.discountEnabled,
                          packageDraft.discountType,
                          packageDraft.discountValue,
                        ) && (
                          <div className="sm:col-span-2 rounded-xl border border-[#dce9dd] bg-[#f4f8f1] p-4">
                            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#66816d]">
                              Public price preview
                            </p>
                            <div className="mt-2 flex flex-wrap items-baseline gap-3">
                              <span className="text-sm text-[#98a39d] line-through">
                                {money(
                                  getDraftPromotion(
                                    packageDraft.priceNaira,
                                    packageDraft.discountEnabled,
                                    packageDraft.discountType,
                                    packageDraft.discountValue,
                                  )!.original,
                                )}
                              </span>
                              <strong className="text-xl text-[#315767]">
                                {money(
                                  getDraftPromotion(
                                    packageDraft.priceNaira,
                                    packageDraft.discountEnabled,
                                    packageDraft.discountType,
                                    packageDraft.discountValue,
                                  )!.sale,
                                )}
                              </strong>
                              <span className="rounded-full bg-[#e3efe2] px-3 py-1 text-[10px] font-bold text-[#47745c]">
                                {
                                  getDraftPromotion(
                                    packageDraft.priceNaira,
                                    packageDraft.discountEnabled,
                                    packageDraft.discountType,
                                    packageDraft.discountValue,
                                  )!.label
                                }
                              </span>
                            </div>
                            <p className="mt-2 text-[11px] text-[#73877a]">
                              Customers will see the original price crossed out
                              and this promotional selling price. No coupon code
                              is required.
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="md:col-span-2 grid gap-4 sm:grid-cols-3">
                    <Toggle
                      label="Show package on website"
                      checked={packageDraft.isActive}
                      onChange={(value) =>
                        setPackageDraft((current) => ({
                          ...current,
                          isActive: value,
                        }))
                      }
                    />
                    <Toggle
                      label="Feature this package"
                      checked={packageDraft.isFeatured}
                      onChange={(value) =>
                        setPackageDraft((current) => ({
                          ...current,
                          isFeatured: value,
                        }))
                      }
                    />
                    <TextField
                      label="Display order"
                      value={packageDraft.sortOrder}
                      onChange={(value) =>
                        setPackageDraft((current) => ({
                          ...current,
                          sortOrder: value,
                        }))
                      }
                      type="number"
                      min="0"
                    />
                  </div>
                </div>
                <div className="mt-6 flex flex-wrap gap-3">
                  <button
                    type="submit"
                    disabled={
                      saving ||
                      uploading ||
                      !packageDraft.imageUrl ||
                      !packageDraft.serviceCategoryId
                    }
                    className="rounded-full bg-[#315c6e] px-6 py-3 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {saving
                      ? "Saving…"
                      : editingPackageId
                        ? "Save package"
                        : "Create package"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPackageEditorOpen(false)}
                    className="rounded-full border border-[#d6dfdc] px-6 py-3 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </main>
  );
}
