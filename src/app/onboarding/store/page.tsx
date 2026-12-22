"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Landmark,
  MapPin,
  RotateCcw,
  Upload,
  UserCheck,
} from "lucide-react";
import { Badge, BrandMark, Button, Card, Input, ToggleSwitch } from "@/components/ui";
import { GST_STATE_CODES } from "@/lib/gst";
import { validateDocumentFile } from "@/lib/storage";
import type { BankAccountType, BrandOwnershipType, StoreDocumentType } from "@/lib/types";
import {
  allowDigitsOnlyKeyDown,
  BANK_ACCOUNT_REGEX,
  deriveStateFromGstin,
  EMAIL_REGEX,
  INDIAN_MOBILE_REGEX,
  isGstStateMatchingStore,
  isPanMatchingGstin,
  isValidGstinFormat,
  isValidIfsc,
  isValidPan,
  onlyAlphaNumUpper,
  onlyDigits,
  PINCODE_REGEX,
  TEN_DIGIT_PHONE_REGEX,
} from "@/lib/validation";

const DRAFT_KEY = "fn_store_onboarding_draft_v2";

const STEPS = [
  { id: 1, title: "Account & Role", icon: UserCheck },
  { id: 2, title: "Company, GST & PAN", icon: Building2 },
  { id: 3, title: "Store & Policy", icon: MapPin },
  { id: 4, title: "Bank & Billing", icon: Landmark },
];

const DOC_SLOTS: Array<{ type: StoreDocumentType; label: string; required?: boolean }> = [
  { type: "GST_CERTIFICATE", label: "GST Certificate", required: true },
  { type: "PAN_CARD", label: "Business PAN Card", required: true },
  { type: "TRADEMARK_OR_NOC", label: "Trademark Cert / Brand NOC", required: true },
  { type: "CANCELLED_CHEQUE", label: "Cancelled Cheque (Current A/C)", required: true },
  { type: "SIGNATORY_ID", label: "Authorized Signatory ID" },
  { type: "STOREFRONT_PHOTO", label: "Storefront / Dispatch Rack Photo" },
];

interface UploadedDocItem {
  type: StoreDocumentType;
  fileName: string;
  mimeType?: string;
  sizeBytes?: number;
}

const INITIAL_FORM = {
  fullName: "",
  email: "",
  phone: "",
  password: "",
  companyRole: "OWNER",
  brandName: "",
  legalName: "",
  gstNumber: "",
  panNumber: "",
  brandOwnership: "BRAND_OWNER" as BrandOwnershipType,
  trademarkOrNocRef: "",
  authorizedSignatoryName: "",
  authorizedSignatoryRole: "Director / Partner",
  category: "Contemporary Apparel",
  fssaiOrLicense: "",
  storeName: "",
  storeCode: "",
  addressLine1: "",
  addressLine2: "",
  landmark: "",
  city: "Bengaluru",
  state: "Karnataka",
  pincode: "560038",
  zoneId: "BLR-CENTRAL",
  latitude: "12.9716",
  longitude: "77.6412",
  contactPhone: "",
  pickupInstructions: "",
  openTime: "10:00",
  closeTime: "21:30",
  avgPrepMinutes: "12",
  tryAndBuyEnabled: true,
  returnWindowDays: "7",
  bankHolderName: "",
  bankName: "",
  bankAccountType: "CURRENT" as BankAccountType,
  bankAccountNumber: "",
  bankIfsc: "",
  billingEmail: "",
};

type FormState = typeof INITIAL_FORM;
type FieldErrors = Partial<Record<keyof FormState, string>>;

function sanitizeDraft(raw: Record<string, unknown>): Partial<FormState> {
  const clean: Partial<FormState> = {};
  for (const key of Object.keys(INITIAL_FORM) as Array<keyof FormState>) {
    if (key === "password") continue;
    const v = raw[key];
    if (v === undefined || v === null) continue;
    if (key === "phone" || key === "contactPhone") {
      clean[key] = onlyDigits(String(v), 10);
    } else if (key === "pincode") {
      clean.pincode = onlyDigits(String(v), 6);
    } else if (key === "bankAccountNumber") {
      clean.bankAccountNumber = onlyDigits(String(v), 18);
    } else if (key === "gstNumber") {
      clean.gstNumber = onlyAlphaNumUpper(String(v), 15);
    } else if (key === "panNumber") {
      clean.panNumber = onlyAlphaNumUpper(String(v), 10);
    } else if (key === "bankIfsc") {
      clean.bankIfsc = onlyAlphaNumUpper(String(v), 11);
    } else if (key === "tryAndBuyEnabled") {
      clean.tryAndBuyEnabled = Boolean(v);
    } else if (typeof v === "string") {
      (clean as Record<string, unknown>)[key] = v;
    }
  }
  return clean;
}

export default function StoreOnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [documents, setDocuments] = useState<UploadedDocItem[]>([]);
  const [docError, setDocError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const errorBannerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      // Remove legacy v1 draft key so old unvalidated drafts cannot leak through
      localStorage.removeItem("fn_store_onboarding_draft");
      const draft = localStorage.getItem(DRAFT_KEY);
      if (draft) {
        const parsed = JSON.parse(draft);
        if (parsed && typeof parsed === "object") {
          setForm((prev) => ({
            ...prev,
            ...sanitizeDraft(parsed as Record<string, unknown>),
            password: "",
          }));
        }
      }
    } catch {
      // ignore corrupted draft
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      const { password: _pw, ...safeDraft } = form;
      localStorage.setItem(DRAFT_KEY, JSON.stringify(safeDraft));
    } catch {
      // ignore storage quota errors
    }
  }, [form, hydrated]);

  function updateField<K extends keyof FormState>(key: K, val: FormState[K]) {
    setForm((prev) => {
      const next = { ...prev, [key]: val };
      if (key === "gstNumber" && typeof val === "string" && val.length >= 2) {
        const derived = deriveStateFromGstin(val);
        next.state = derived.stateName;
      }
      return next;
    });

    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const copy = { ...prev };
        delete copy[key];
        if (Object.keys(copy).length === 0) setError(null);
        return copy;
      });
    }
  }

  function handleDocUpload(type: StoreDocumentType, file: File | undefined) {
    if (!file) return;
    const check = validateDocumentFile(file);
    if (!check.ok || !check.fileName) {
      setDocError(check.error ?? "Invalid file");
      return;
    }
    setDocError(null);
    setDocuments((prev) => [
      ...prev.filter((d) => d.type !== type),
      {
        type,
        fileName: check.fileName!,
        mimeType: check.mimeType,
        sizeBytes: check.sizeBytes,
      },
    ]);
  }

  function resetDraft() {
    try {
      localStorage.removeItem(DRAFT_KEY);
      localStorage.removeItem("fn_store_onboarding_draft");
    } catch {
      // ignore
    }
    setForm(INITIAL_FORM);
    setDocuments([]);
    setFieldErrors({});
    setDocError(null);
    setError(null);
    setStep(1);
  }

  function validateStep(current: number): { message: string | null; errors: FieldErrors } {
    const errs: FieldErrors = {};

    if (current === 1) {
      if (form.fullName.trim().length < 2) errs.fullName = "Enter your full name (min 2 chars)";
      if (!EMAIL_REGEX.test(form.email.trim())) errs.email = "Enter a valid work email address";
      if (!INDIAN_MOBILE_REGEX.test(form.phone)) {
        errs.phone = "Enter an exact 10-digit Indian mobile number (digits only, starts with 6–9)";
      }
      if (form.password.length < 6) errs.password = "Password must be at least 6 characters";
    }

    if (current === 2) {
      if (form.brandName.trim().length < 2) errs.brandName = "Enter your brand name";
      if (form.legalName.trim().length < 2) errs.legalName = "Enter legal entity name";
      if (!isValidGstinFormat(form.gstNumber)) {
        errs.gstNumber = "Enter a valid 15-character GSTIN (e.g. 29AABCK1234F1Z5)";
      }
      if (!form.panNumber.trim()) {
        errs.panNumber = "Business PAN is mandatory (10 characters, e.g. AABCK1234F)";
      } else if (!isValidPan(form.panNumber)) {
        errs.panNumber = "Enter a valid 10-character PAN (e.g. AABCK1234F)";
      } else if (isValidGstinFormat(form.gstNumber) && !isPanMatchingGstin(form.gstNumber, form.panNumber)) {
        errs.panNumber = `PAN must match characters 3–12 of your GSTIN (${form.gstNumber.slice(2, 12)})`;
      }
      if (form.trademarkOrNocRef.trim().length < 3) {
        errs.trademarkOrNocRef =
          form.brandOwnership === "BRAND_OWNER"
            ? "Enter Trademark Certificate / TM Application No."
            : "Enter Brand Authorization / NOC reference";
      }
      if (form.authorizedSignatoryName.trim().length < 2) {
        errs.authorizedSignatoryName = "Enter authorized signatory full name";
      }
    }

    if (current === 3) {
      if (form.storeName.trim().length < 2) errs.storeName = "Enter store display name";
      if (!/^[A-Z0-9-]{3,24}$/.test(form.storeCode)) {
        errs.storeCode = "Enter a unique store code (3–24 chars: A–Z, 0–9, -)";
      }
      if (form.addressLine1.trim().length < 5) errs.addressLine1 = "Enter full street address";
      if (form.city.trim().length < 2) errs.city = "Enter city name";
      if (!isGstStateMatchingStore(form.gstNumber, form.state)) {
        const derived = deriveStateFromGstin(form.gstNumber);
        errs.state = `Pickup store state must match GSTIN state (${derived.stateName})`;
      }
      if (!PINCODE_REGEX.test(form.pincode)) errs.pincode = "Enter an exact 6-digit pincode";
      const lat = Number(form.latitude);
      const lng = Number(form.longitude);
      if (form.latitude.trim() === "" || Number.isNaN(lat) || lat < -90 || lat > 90) {
        errs.latitude = "Enter a valid latitude (−90 to 90)";
      }
      if (form.longitude.trim() === "" || Number.isNaN(lng) || lng < -180 || lng > 180) {
        errs.longitude = "Enter a valid longitude (−180 to 180)";
      }
      if (!TEN_DIGIT_PHONE_REGEX.test(form.contactPhone)) {
        errs.contactPhone = "Enter an exact 10-digit store pickup phone number (digits only)";
      }
      const prep = Number(form.avgPrepMinutes);
      if (!Number.isFinite(prep) || prep < 3 || prep > 90) {
        errs.avgPrepMinutes = "Avg prep time must be between 3 and 90 mins";
      }
    }

    if (current === 4) {
      if (form.bankHolderName.trim().length < 2) {
        errs.bankHolderName = "Enter bank account holder name matching your legal entity";
      }
      if (form.bankName.trim().length < 2) errs.bankName = "Enter bank name";
      if (!BANK_ACCOUNT_REGEX.test(form.bankAccountNumber)) {
        errs.bankAccountNumber = "Enter a valid 9–18 digit bank account number";
      }
      if (!isValidIfsc(form.bankIfsc)) {
        errs.bankIfsc = "Enter a valid 11-character IFSC code (e.g. HDFC0001245)";
      }
      if (!EMAIL_REGEX.test(form.billingEmail.trim())) {
        errs.billingEmail = "Enter a valid billing email address";
      }
    }

    return { message: Object.values(errs)[0] ?? null, errors: errs };
  }

  function focusError() {
    requestAnimationFrame(() => {
      errorBannerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  function handleNext() {
    const { message, errors } = validateStep(step);
    setFieldErrors(errors);
    if (message) {
      setError(message);
      focusError();
      return;
    }
    setError(null);
    setStep((s) => Math.min(4, s + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit() {
    for (const s of [1, 2, 3, 4]) {
      const { message, errors } = validateStep(s);
      if (message) {
        setStep(s);
        setFieldErrors(errors);
        setError(`Step ${s}: ${message}`);
        focusError();
        return;
      }
    }

    setSubmitting(true);
    setError(null);
    setFieldErrors({});
    try {
      const payload = {
        ...form,
        fullName: form.fullName.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        brandName: form.brandName.trim(),
        legalName: form.legalName.trim(),
        gstNumber: form.gstNumber.trim().toUpperCase(),
        panNumber: form.panNumber.trim().toUpperCase(),
        trademarkOrNocRef: form.trademarkOrNocRef.trim(),
        authorizedSignatoryName: form.authorizedSignatoryName.trim(),
        authorizedSignatoryRole: form.authorizedSignatoryRole.trim(),
        fssaiOrLicense: form.fssaiOrLicense.trim() || null,
        storeName: form.storeName.trim(),
        storeCode: form.storeCode.trim().toUpperCase(),
        addressLine1: form.addressLine1.trim(),
        city: form.city.trim(),
        pincode: form.pincode.trim(),
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        contactPhone: form.contactPhone.trim(),
        avgPrepMinutes: Math.round(Number(form.avgPrepMinutes)),
        returnWindowDays: Math.round(Number(form.returnWindowDays)),
        bankHolderName: form.bankHolderName.trim(),
        bankName: form.bankName.trim(),
        bankAccountNumber: form.bankAccountNumber.trim(),
        bankIfsc: form.bankIfsc.trim().toUpperCase(),
        billingEmail: form.billingEmail.trim().toLowerCase(),
        documents,
      };

      const res = await fetch("/api/auth/register-store", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        let detailText = data.error ?? "Submission failed";
        if (data.details && typeof data.details === "object") {
          const msgs = Object.entries(data.details as Record<string, string[]>).flatMap(([k, arr]) =>
            Array.isArray(arr) && arr.length ? [`${k}: ${arr[0]}`] : []
          );
          if (msgs.length > 0) detailText = msgs.join(" · ");
        }
        setError(detailText);
        setSubmitting(false);
        focusError();
        return;
      }
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        // ignore
      }
      router.push(data.redirectTo ?? "/onboarding/pending");
      router.refresh();
    } catch {
      setError("Network error submitting application. Please check your connection and try again.");
      setSubmitting(false);
      focusError();
    }
  }

  const gstState = deriveStateFromGstin(form.gstNumber || "29");
  const latPreview = Number(form.latitude);
  const lngPreview = Number(form.longitude);

  const errClass = (k: keyof FormState) =>
    fieldErrors[k] ? "border-[#F01E44] focus:border-[#F01E44]" : "";

  const FieldErr = ({ k }: { k: keyof FormState }) =>
    fieldErrors[k] ? (
      <p className="text-[11px] font-medium text-[#F01E44]">{fieldErrors[k]}</p>
    ) : null;

  return (
    <div className="min-h-screen bg-[var(--fn-outer)] py-8 px-4">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <BrandMark subtitle="Retail Brand Onboarding" />
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={resetDraft}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--fn-muted)] hover:text-[var(--fn-ink)] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset form
            </button>
            <Link
              href="/onboarding/rider"
              className="text-xs font-semibold text-[#F01E44] hover:underline"
            >
              Rider KYC? →
            </Link>
            <Link
              href="/login"
              className="text-xs font-semibold text-[var(--fn-muted)] hover:text-[var(--fn-ink)]"
            >
              Sign in →
            </Link>
          </div>
        </div>

        {/* Stepper */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {STEPS.map((s) => {
            const Icon = s.icon;
            const active = step === s.id;
            const done = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                disabled={!done && !active}
                onClick={() => {
                  if (done) {
                    setError(null);
                    setFieldErrors({});
                    setStep(s.id);
                  }
                }}
                className={`rounded-2xl border p-3 text-left transition-colors ${
                  active
                    ? "bg-[#161616] text-white border-[#161616]"
                    : done
                      ? "bg-[#F01E44]/10 border-[#F01E44]/40 text-[var(--fn-ink)] cursor-pointer hover:bg-[#F01E44]/15"
                      : "bg-[var(--fn-surface)] border-[var(--fn-border)] text-[var(--fn-muted)] cursor-not-allowed opacity-80"
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-bold">
                  {done ? (
                    <CheckCircle2 className="h-4 w-4 text-[#F01E44]" />
                  ) : (
                    <Icon className="h-4 w-4" />
                  )}
                  <span>Step {s.id}</span>
                </div>
                <div className="text-xs mt-1 font-medium truncate">{s.title}</div>
              </button>
            );
          })}
        </div>

        <Card className="p-6 md:p-8 space-y-6">
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-bold text-[var(--fn-ink)]">Account & Role</h1>
                <p className="text-sm text-[var(--fn-muted)]">
                  Primary administrator credentials for your FlashNow Store Portal.
                </p>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Full Name *</label>
                  <Input
                    className={errClass("fullName")}
                    value={form.fullName}
                    onChange={(e) => updateField("fullName", e.target.value)}
                    placeholder="Riya Malhotra"
                  />
                  <FieldErr k="fullName" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Role in Company *</label>
                  <select
                    value={form.companyRole}
                    onChange={(e) => updateField("companyRole", e.target.value)}
                    className="h-10 w-full rounded-xl border border-[var(--fn-border)] bg-[var(--fn-surface)] px-3 text-sm text-[var(--fn-ink)] focus:border-[#161616] dark:focus:border-[#F01E44] focus:outline-none"
                  >
                    <option value="OWNER">Owner / Founder</option>
                    <option value="STORE_MANAGER">Store Manager</option>
                    <option value="OPERATIONS">Operations Head</option>
                    <option value="DISPATCH_STAFF">Dispatch Coordinator</option>
                    <option value="ACCOUNTS">Accounts / Billing</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Work Email *</label>
                  <Input
                    type="email"
                    className={errClass("email")}
                    value={form.email}
                    onChange={(e) => updateField("email", e.target.value)}
                    placeholder="founder@brand.in"
                  />
                  <FieldErr k="email" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Mobile Number (10 digits only) *</label>
                  <Input
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    className={errClass("phone")}
                    value={form.phone}
                    onKeyDown={allowDigitsOnlyKeyDown}
                    onPaste={(e) => {
                      e.preventDefault();
                      const pasted = e.clipboardData.getData("text");
                      updateField("phone", onlyDigits(pasted, 10));
                    }}
                    onChange={(e) => updateField("phone", onlyDigits(e.target.value, 10))}
                    placeholder="9845000000"
                  />
                  <div className="flex justify-between text-[10px] text-[var(--fn-muted)]">
                    <span>Digits only · starts with 6–9</span>
                    <span>{form.phone.length}/10</span>
                  </div>
                  <FieldErr k="phone" />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-semibold">Create Password (min 6 chars) *</label>
                  <Input
                    type="password"
                    autoComplete="new-password"
                    className={errClass("password")}
                    value={form.password}
                    onChange={(e) => updateField("password", e.target.value)}
                    placeholder="Minimum 6 characters"
                  />
                  <FieldErr k="password" />
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-bold text-[var(--fn-ink)]">Company, Legal & Compliance</h1>
                <p className="text-sm text-[var(--fn-muted)]">
                  Myntra-grade verification: GSTIN, mandatory Business PAN (must match GSTIN), Brand Trademark/NOC, and Authorized Signatory.
                </p>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Brand Name *</label>
                  <Input
                    className={errClass("brandName")}
                    value={form.brandName}
                    onChange={(e) => updateField("brandName", e.target.value)}
                    placeholder="Nori Apparel"
                  />
                  <FieldErr k="brandName" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Legal Entity Name (as on PAN/GST) *</label>
                  <Input
                    className={errClass("legalName")}
                    value={form.legalName}
                    onChange={(e) => updateField("legalName", e.target.value)}
                    placeholder="Nori Minimalist Clothing Pvt Ltd"
                  />
                  <FieldErr k="legalName" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">GSTIN (15 characters) *</label>
                  <Input
                    className={errClass("gstNumber")}
                    value={form.gstNumber}
                    onChange={(e) => updateField("gstNumber", onlyAlphaNumUpper(e.target.value, 15))}
                    placeholder="29AABCK1234F1Z5"
                    maxLength={15}
                  />
                  {form.gstNumber.length >= 2 && (
                    <div className="text-[11px] text-[var(--fn-muted)]">
                      Derived GST State:{" "}
                      <span className="font-semibold text-[var(--fn-ink)]">
                        {gstState.stateCode} — {gstState.stateName}
                      </span>
                    </div>
                  )}
                  <FieldErr k="gstNumber" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Business PAN (Mandatory, 10 chars) *</label>
                  <Input
                    required
                    className={errClass("panNumber")}
                    value={form.panNumber}
                    onChange={(e) => updateField("panNumber", onlyAlphaNumUpper(e.target.value, 10))}
                    placeholder="AABCK1234F"
                    maxLength={10}
                  />
                  <div className="text-[10px] text-[var(--fn-muted)]">
                    Must match characters 3–12 of your GSTIN
                    {isValidGstinFormat(form.gstNumber) && (
                      <span className="font-mono font-semibold text-[var(--fn-ink)]">
                        {" "}({form.gstNumber.slice(2, 12)})
                      </span>
                    )}
                  </div>
                  <FieldErr k="panNumber" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Brand Ownership *</label>
                  <select
                    value={form.brandOwnership}
                    onChange={(e) => updateField("brandOwnership", e.target.value as BrandOwnershipType)}
                    className="h-10 w-full rounded-xl border border-[var(--fn-border)] bg-[var(--fn-surface)] px-3 text-sm text-[var(--fn-ink)]"
                  >
                    <option value="BRAND_OWNER">Brand Owner (Trademark Holder)</option>
                    <option value="AUTHORIZED_RESELLER">Authorized Reseller / Distributor (NOC)</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">
                    {form.brandOwnership === "BRAND_OWNER"
                      ? "Trademark / TM Application No. *"
                      : "Brand Authorization / NOC Ref No. *"}
                  </label>
                  <Input
                    className={errClass("trademarkOrNocRef")}
                    value={form.trademarkOrNocRef}
                    onChange={(e) => updateField("trademarkOrNocRef", e.target.value.toUpperCase())}
                    placeholder={form.brandOwnership === "BRAND_OWNER" ? "TM-4920184" : "NOC-BRAND-2026-01"}
                  />
                  <FieldErr k="trademarkOrNocRef" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Authorized Signatory Name *</label>
                  <Input
                    className={errClass("authorizedSignatoryName")}
                    value={form.authorizedSignatoryName}
                    onChange={(e) => updateField("authorizedSignatoryName", e.target.value)}
                    placeholder="Full name as on board resolution"
                  />
                  <FieldErr k="authorizedSignatoryName" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Signatory Designation *</label>
                  <Input
                    value={form.authorizedSignatoryRole}
                    onChange={(e) => updateField("authorizedSignatoryRole", e.target.value)}
                    placeholder="Director / Managing Partner"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Business Category *</label>
                  <select
                    value={form.category}
                    onChange={(e) => updateField("category", e.target.value)}
                    className="h-10 w-full rounded-xl border border-[var(--fn-border)] bg-[var(--fn-surface)] px-3 text-sm text-[var(--fn-ink)]"
                  >
                    <option>Contemporary Apparel</option>
                    <option>Tailoring & Occasionwear</option>
                    <option>Athleisure & Essentials</option>
                    <option>Footwear & Accessories</option>
                    <option>Luxury & Designer Boutique</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Shop Act / Trade License (Optional)</label>
                  <Input
                    value={form.fssaiOrLicense}
                    onChange={(e) => updateField("fssaiOrLicense", e.target.value)}
                    placeholder="License number if applicable"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-dashed border-[var(--fn-border)] bg-[var(--fn-elevated)]/60 p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <Upload className="h-4 w-4 text-[#F01E44]" />
                  Verification Documents (PDF / PNG / JPG / WEBP, max 5 MB each)
                </div>
                <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                  {DOC_SLOTS.map((slot) => {
                    const uploaded = documents.find((d) => d.type === slot.type);
                    return (
                      <label
                        key={slot.type}
                        className="flex flex-col gap-1 rounded-xl border border-[var(--fn-border)] bg-[var(--fn-surface)] p-2.5 cursor-pointer hover:border-[#161616]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--fn-ink)]">
                            {slot.label} {slot.required && <span className="text-[#F01E44]">*</span>}
                          </span>
                          {uploaded && <Badge variant="success">Attached</Badge>}
                        </div>
                        <input
                          type="file"
                          accept=".pdf,.png,.jpg,.jpeg,.webp"
                          className="text-[11px] text-[var(--fn-muted)]"
                          onChange={(e) => handleDocUpload(slot.type, e.target.files?.[0])}
                        />
                        {uploaded && (
                          <span className="text-[10px] text-[var(--fn-muted)] truncate">
                            {uploaded.fileName}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
                {docError && <p className="text-[11px] font-medium text-[#F01E44]">{docError}</p>}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-bold text-[var(--fn-ink)]">Store, Location & Try & Buy Policy</h1>
                <p className="text-sm text-[var(--fn-muted)]">
                  Pickup state must align with your GSTIN state code. Coordinates power rider geofencing.
                </p>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Store Display Name *</label>
                  <Input
                    className={errClass("storeName")}
                    value={form.storeName}
                    onChange={(e) => updateField("storeName", e.target.value)}
                    placeholder="Nori Apparel — HSR Sector 2"
                  />
                  <FieldErr k="storeName" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Store Code *</label>
                  <Input
                    className={errClass("storeCode")}
                    value={form.storeCode}
                    onChange={(e) =>
                      updateField(
                        "storeCode",
                        e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 24)
                      )
                    }
                    placeholder="NORI-BLR-04"
                  />
                  <FieldErr k="storeCode" />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-semibold">Address Line 1 *</label>
                  <Input
                    className={errClass("addressLine1")}
                    value={form.addressLine1}
                    onChange={(e) => updateField("addressLine1", e.target.value)}
                    placeholder="19th Main Road, 27th Cross, Sector 2"
                  />
                  <FieldErr k="addressLine1" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">City *</label>
                  <Input
                    className={errClass("city")}
                    value={form.city}
                    onChange={(e) => updateField("city", e.target.value)}
                  />
                  <FieldErr k="city" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">State (must match GSTIN) *</label>
                  <select
                    value={form.state}
                    onChange={(e) => updateField("state", e.target.value)}
                    className={`h-10 w-full rounded-xl border border-[var(--fn-border)] bg-[var(--fn-surface)] px-3 text-sm text-[var(--fn-ink)] ${errClass("state")}`}
                  >
                    {Object.values(GST_STATE_CODES).map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                  <FieldErr k="state" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Pincode (6 digits only) *</label>
                  <Input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    className={errClass("pincode")}
                    value={form.pincode}
                    onKeyDown={allowDigitsOnlyKeyDown}
                    onPaste={(e) => {
                      e.preventDefault();
                      updateField("pincode", onlyDigits(e.clipboardData.getData("text"), 6));
                    }}
                    onChange={(e) => updateField("pincode", onlyDigits(e.target.value, 6))}
                    placeholder="560038"
                  />
                  <FieldErr k="pincode" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Store Pickup Phone (10 digits only) *</label>
                  <Input
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    className={errClass("contactPhone")}
                    value={form.contactPhone}
                    onKeyDown={allowDigitsOnlyKeyDown}
                    onPaste={(e) => {
                      e.preventDefault();
                      updateField("contactPhone", onlyDigits(e.clipboardData.getData("text"), 10));
                    }}
                    onChange={(e) => updateField("contactPhone", onlyDigits(e.target.value, 10))}
                    placeholder="9845012345"
                  />
                  <div className="flex justify-between text-[10px] text-[var(--fn-muted)]">
                    <span>Digits only · exact 10 digits</span>
                    <span>{form.contactPhone.length}/10</span>
                  </div>
                  <FieldErr k="contactPhone" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Latitude *</label>
                  <Input
                    type="number"
                    step="0.0001"
                    className={errClass("latitude")}
                    value={form.latitude}
                    onChange={(e) => updateField("latitude", e.target.value)}
                  />
                  <FieldErr k="latitude" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Longitude *</label>
                  <Input
                    type="number"
                    step="0.0001"
                    className={errClass("longitude")}
                    value={form.longitude}
                    onChange={(e) => updateField("longitude", e.target.value)}
                  />
                  <FieldErr k="longitude" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Avg Prep Time (3–90 mins)</label>
                  <Input
                    type="number"
                    min={3}
                    max={90}
                    className={errClass("avgPrepMinutes")}
                    value={form.avgPrepMinutes}
                    onChange={(e) => updateField("avgPrepMinutes", e.target.value)}
                  />
                  <FieldErr k="avgPrepMinutes" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Return Window (Days)</label>
                  <select
                    value={form.returnWindowDays}
                    onChange={(e) => updateField("returnWindowDays", e.target.value)}
                    className="h-10 w-full rounded-xl border border-[var(--fn-border)] bg-[var(--fn-surface)] px-3 text-sm text-[var(--fn-ink)]"
                  >
                    <option value="0">No post-delivery returns (Try & Buy only)</option>
                    <option value="3">3 days</option>
                    <option value="7">7 days (Recommended)</option>
                    <option value="14">14 days</option>
                  </select>
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-semibold">Pickup Gate / Floor Instructions</label>
                  <Input
                    value={form.pickupInstructions}
                    onChange={(e) => updateField("pickupInstructions", e.target.value)}
                    placeholder="Rear dispatch gate B, ask for express rack"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-[var(--fn-border)] bg-[var(--fn-elevated)] p-3.5 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold">Enable Try Before You Buy (15-min doorstep trial)</div>
                  <div className="text-[11px] text-[var(--fn-muted)]">
                    Knot/Zilo-style doorstep trial lets customers keep what fits and return the rest instantly.
                  </div>
                </div>
                <ToggleSwitch
                  checked={form.tryAndBuyEnabled}
                  onChange={(v) => updateField("tryAndBuyEnabled", v)}
                  label="Toggle Try and Buy"
                />
              </div>

              <div className="rounded-xl border border-[var(--fn-border)] bg-[var(--fn-elevated)] p-3 flex items-center justify-between gap-3 text-xs">
                <span className="flex items-center gap-2 text-[var(--fn-muted)]">
                  <MapPin className="h-4 w-4 text-[#F01E44]" />
                  Pin preview:{" "}
                  <strong className="text-[var(--fn-ink)]">
                    {Number.isFinite(latPreview) ? latPreview.toFixed(4) : "—"},{" "}
                    {Number.isFinite(lngPreview) ? lngPreview.toFixed(4) : "—"}
                  </strong>{" "}
                  ({form.zoneId})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    updateField("latitude", "12.9716");
                    updateField("longitude", "77.6412");
                  }}
                  className="font-semibold underline cursor-pointer"
                >
                  Use Indiranagar pin
                </button>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-bold text-[var(--fn-ink)]">Bank & Billing Settlement</h1>
                <p className="text-sm text-[var(--fn-muted)]">
                  Account numbers are stored masked in dashboard views. Name must match your GST/PAN legal entity.
                </p>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Account Holder Name (Legal Entity) *</label>
                  <Input
                    className={errClass("bankHolderName")}
                    value={form.bankHolderName}
                    onChange={(e) => updateField("bankHolderName", e.target.value)}
                    placeholder={form.legalName || "Company Legal Name"}
                  />
                  <FieldErr k="bankHolderName" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Account Type *</label>
                  <select
                    value={form.bankAccountType}
                    onChange={(e) => updateField("bankAccountType", e.target.value as BankAccountType)}
                    className="h-10 w-full rounded-xl border border-[var(--fn-border)] bg-[var(--fn-surface)] px-3 text-sm text-[var(--fn-ink)]"
                  >
                    <option value="CURRENT">Current Account (Recommended — Myntra standard)</option>
                    <option value="LLP">LLP / Partnership Account</option>
                    <option value="SAVINGS">Savings Account (Sole Proprietor only)</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Bank Name *</label>
                  <Input
                    className={errClass("bankName")}
                    value={form.bankName}
                    onChange={(e) => updateField("bankName", e.target.value)}
                    placeholder="HDFC Bank"
                  />
                  <FieldErr k="bankName" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Account Number (9–18 digits) *</label>
                  <Input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={18}
                    className={errClass("bankAccountNumber")}
                    value={form.bankAccountNumber}
                    onKeyDown={allowDigitsOnlyKeyDown}
                    onPaste={(e) => {
                      e.preventDefault();
                      updateField("bankAccountNumber", onlyDigits(e.clipboardData.getData("text"), 18));
                    }}
                    onChange={(e) => updateField("bankAccountNumber", onlyDigits(e.target.value, 18))}
                    placeholder="50200045891234"
                  />
                  <FieldErr k="bankAccountNumber" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">IFSC Code *</label>
                  <Input
                    className={errClass("bankIfsc")}
                    value={form.bankIfsc}
                    onChange={(e) => updateField("bankIfsc", onlyAlphaNumUpper(e.target.value, 11))}
                    placeholder="HDFC0001245"
                    maxLength={11}
                  />
                  <FieldErr k="bankIfsc" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Billing / Invoice Email *</label>
                  <Input
                    type="email"
                    className={errClass("billingEmail")}
                    value={form.billingEmail}
                    onChange={(e) => updateField("billingEmail", e.target.value)}
                    placeholder="accounts@brand.in"
                  />
                  <FieldErr k="billingEmail" />
                </div>
              </div>
              <div className="rounded-xl bg-[#F01E44]/10 border border-[#F01E44]/30 p-3.5 text-xs text-[var(--fn-ink)]">
                Tax Mode Auto-Config: GST State Code{" "}
                <strong>
                  {gstState.stateCode} ({gstState.stateName})
                </strong>{" "}
                · PAN <strong>{form.panNumber || "Pending"}</strong> — intra-state orders split{" "}
                <strong>CGST + SGST</strong>; inter-state orders bill <strong>IGST</strong>.
              </div>
            </div>
          )}

          {error && (
            <div
              ref={errorBannerRef}
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-between pt-4 border-t border-[var(--fn-border)]">
            <Button
              type="button"
              variant="secondary"
              disabled={step === 1}
              onClick={() => {
                setError(null);
                setFieldErrors({});
                setStep((s) => Math.max(1, s - 1));
              }}
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>

            {step < 4 ? (
              <Button type="button" onClick={handleNext}>
                Save draft & continue
                <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button type="button" variant="accent" disabled={submitting} onClick={handleSubmit}>
                {submitting ? "Submitting..." : "Submit for Team Ops Approval"}
                <CheckCircle2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
