"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Bike, CheckCircle2, Landmark, ShieldCheck, UserCheck } from "lucide-react";
import { Badge, BrandMark, Button, Card, Input } from "@/components/ui";
import { validateDocumentFile } from "@/lib/storage";
import type { RiderDocument, VehicleType } from "@/lib/types";
import {
  AADHAAR_REGEX,
  allowDigitsOnlyKeyDown,
  BANK_ACCOUNT_REGEX,
  EMAIL_REGEX,
  INDIAN_MOBILE_REGEX,
  isValidIfsc,
  isValidPan,
  onlyAlphaNumUpper,
  onlyDigits,
} from "@/lib/validation";

const STEPS = [
  { id: 1, title: "Identity & Emergency", icon: UserCheck },
  { id: 2, title: "KYC (PAN & Aadhaar)", icon: ShieldCheck },
  { id: 3, title: "Vehicle & License", icon: Bike },
  { id: 4, title: "Payout Bank", icon: Landmark },
];

const RIDER_DOCS: Array<{ type: RiderDocument["type"]; label: string; required?: boolean }> = [
  { type: "AADHAAR_FRONT", label: "Aadhaar Front", required: true },
  { type: "AADHAAR_BACK", label: "Aadhaar Back", required: true },
  { type: "PAN_CARD", label: "PAN Card", required: true },
  { type: "DRIVING_LICENSE", label: "Driving License (DL)", required: true },
  { type: "VEHICLE_RC", label: "Vehicle RC", required: true },
  { type: "INSURANCE", label: "Insurance Policy", required: true },
  { type: "BANK_PROOF", label: "Cancelled Cheque / Passbook", required: true },
  { type: "SELFIE", label: "Live Selfie Photo", required: true },
];

export default function RiderOnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [docError, setDocError] = useState<string | null>(null);
  const [documents, setDocuments] = useState<Array<{ type: RiderDocument["type"]; fileName: string }>>([]);

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    dob: "1998-05-15",
    emergencyContactName: "",
    emergencyContactPhone: "",
    panNumber: "",
    aadhaarNumber: "",
    vehicleType: "EV_BIKE" as VehicleType,
    vehicleRegNo: "",
    drivingLicenseNo: "",
    insurancePolicyNo: "",
    zoneId: "BLR-CENTRAL",
    bankHolderName: "",
    bankName: "",
    bankAccountNumber: "",
    bankIfsc: "",
  });

  function set<K extends keyof typeof form>(key: K, val: (typeof form)[K]) {
    setForm((p) => ({ ...p, [key]: val }));
    setError(null);
  }

  function validate(current: number): string | null {
    if (current === 1) {
      if (form.fullName.trim().length < 2) return "Enter your full name as on Aadhaar/PAN";
      if (!EMAIL_REGEX.test(form.email.trim())) return "Enter a valid email address";
      if (!INDIAN_MOBILE_REGEX.test(form.phone)) return "Enter an exact 10-digit Indian mobile number";
      if (form.password.length < 6) return "Password must be at least 6 characters";
      if (form.emergencyContactName.trim().length < 2) return "Enter emergency contact name";
      if (!INDIAN_MOBILE_REGEX.test(form.emergencyContactPhone)) {
        return "Enter an exact 10-digit emergency contact number";
      }
      const age = (Date.now() - new Date(form.dob).getTime()) / (365.25 * 86_400_000);
      if (Number.isNaN(age) || age < 18) return "Rider must be at least 18 years old";
    }
    if (current === 2) {
      if (!isValidPan(form.panNumber)) return "Mandatory: enter a valid 10-character PAN";
      if (!AADHAAR_REGEX.test(form.aadhaarNumber)) return "Mandatory: enter a valid 12-digit Aadhaar number";
    }
    if (current === 3) {
      if (form.drivingLicenseNo.trim().length < 8) return "Enter a valid Driving License number";
      if (form.vehicleRegNo.trim().length < 6) return "Enter a valid Vehicle RC number";
      if (form.insurancePolicyNo.trim().length < 4) return "Enter your valid insurance policy number";
    }
    if (current === 4) {
      if (form.bankHolderName.trim().length < 2) return "Enter account holder name matching PAN";
      if (form.bankName.trim().length < 2) return "Enter bank name";
      if (!BANK_ACCOUNT_REGEX.test(form.bankAccountNumber)) return "Enter a valid 9–18 digit bank account number";
      if (!isValidIfsc(form.bankIfsc)) return "Enter a valid 11-character IFSC code";
    }
    return null;
  }

  async function submit() {
    for (const s of [1, 2, 3, 4]) {
      const err = validate(s);
      if (err) {
        setStep(s);
        setError(`Step ${s}: ${err}`);
        return;
      }
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/register-rider", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, documents }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Rider registration failed");
        setSubmitting(false);
        return;
      }
      router.push(data.redirectTo ?? "/rider");
      router.refresh();
    } catch {
      setError("Network error submitting rider KYC");
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--fn-outer)] py-8 px-4">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <BrandMark subtitle="Delivery Partner KYC Onboarding" />
          <div className="flex items-center gap-4 text-xs font-semibold">
            <Link href="/onboarding/store" className="text-[var(--fn-muted)] hover:text-[var(--fn-ink)]">
              Store Onboarding →
            </Link>
            <Link href="/login" className="text-[var(--fn-muted)] hover:text-[var(--fn-ink)]">
              Sign in →
            </Link>
          </div>
        </div>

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
                onClick={() => done && setStep(s.id)}
                className={`rounded-2xl border p-3 text-left transition-colors ${
                  active
                    ? "bg-[#161616] text-white border-[#161616]"
                    : done
                      ? "bg-[#F01E44]/10 border-[#F01E44]/40 text-[var(--fn-ink)] cursor-pointer"
                      : "bg-[var(--fn-surface)] border-[var(--fn-border)] text-[var(--fn-muted)]"
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-bold">
                  {done ? <CheckCircle2 className="h-4 w-4 text-[#F01E44]" /> : <Icon className="h-4 w-4" />}
                  Step {s.id}
                </div>
                <div className="text-xs mt-1 font-medium truncate">{s.title}</div>
              </button>
            );
          })}
        </div>

        <Card className="p-6 md:p-8 space-y-5">
          {step === 1 && (
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <h1 className="text-xl font-bold">Personal & Emergency Contact</h1>
                <p className="text-xs text-[var(--fn-muted)]">
                  Must match your Aadhaar, PAN, and Bank account identically to pass BGV.
                </p>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Full Name *</label>
                <Input value={form.fullName} onChange={(e) => set("fullName", e.target.value)} placeholder="Arjun Nair" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Date of Birth (18+) *</label>
                <Input type="date" value={form.dob} onChange={(e) => set("dob", e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Email *</label>
                <Input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} placeholder="rider@email.com" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Mobile Number (10 digits) *</label>
                <Input
                  type="tel"
                  inputMode="numeric"
                  onKeyDown={allowDigitsOnlyKeyDown}
                  value={form.phone}
                  onChange={(e) => set("phone", onlyDigits(e.target.value, 10))}
                  placeholder="9900112201"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Emergency Contact Name *</label>
                <Input value={form.emergencyContactName} onChange={(e) => set("emergencyContactName", e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Emergency Phone (10 digits) *</label>
                <Input
                  type="tel"
                  inputMode="numeric"
                  onKeyDown={allowDigitsOnlyKeyDown}
                  value={form.emergencyContactPhone}
                  onChange={(e) => set("emergencyContactPhone", onlyDigits(e.target.value, 10))}
                  placeholder="9845000001"
                />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-semibold">Create Password (min 6 chars) *</label>
                <Input
                  type="password"
                  autoComplete="new-password"
                  value={form.password}
                  onChange={(e) => set("password", e.target.value)}
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-bold">Identity KYC (PAN & Aadhaar)</h1>
                <p className="text-xs text-[var(--fn-muted)]">
                  Aadhaar is masked immediately (`XXXX-XXXX-1234`) and never stored in plain text.
                </p>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold">PAN Number (Mandatory, 10 chars) *</label>
                  <Input
                    maxLength={10}
                    value={form.panNumber}
                    onChange={(e) => set("panNumber", onlyAlphaNumUpper(e.target.value, 10))}
                    placeholder="ABCDE1234F"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold">Aadhaar Number (12 digits) *</label>
                  <Input
                    inputMode="numeric"
                    maxLength={12}
                    onKeyDown={allowDigitsOnlyKeyDown}
                    value={form.aadhaarNumber}
                    onChange={(e) => set("aadhaarNumber", onlyDigits(e.target.value, 12))}
                    placeholder="123456789012"
                  />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-2.5 text-xs pt-2">
                {RIDER_DOCS.map((slot) => {
                  const uploaded = documents.find((d) => d.type === slot.type);
                  return (
                    <label
                      key={slot.type}
                      className="flex flex-col gap-1 rounded-xl border border-[var(--fn-border)] bg-[var(--fn-elevated)]/50 p-2.5 cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{slot.label} *</span>
                        {uploaded && <Badge variant="success">Attached</Badge>}
                      </div>
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.webp"
                        className="text-[11px] text-[var(--fn-muted)]"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const chk = validateDocumentFile(file);
                          if (!chk.ok || !chk.fileName) {
                            setDocError(chk.error ?? "Invalid file");
                            return;
                          }
                          setDocError(null);
                          setDocuments((prev) => [
                            ...prev.filter((d) => d.type !== slot.type),
                            { type: slot.type, fileName: chk.fileName! },
                          ]);
                        }}
                      />
                    </label>
                  );
                })}
              </div>
              {docError && <p className="text-xs text-[#F01E44] font-medium">{docError}</p>}
            </div>
          )}

          {step === 3 && (
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <h1 className="text-xl font-bold">Vehicle & Driving Compliance</h1>
                <p className="text-xs text-[var(--fn-muted)]">
                  Required by FlashNow fleet safety & Swiggy/Zomato/Blinkit BGV standards.
                </p>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Vehicle Type *</label>
                <select
                  value={form.vehicleType}
                  onChange={(e) => set("vehicleType", e.target.value as VehicleType)}
                  className="h-10 w-full rounded-xl border border-[var(--fn-border)] bg-[var(--fn-surface)] px-3 text-sm"
                >
                  <option value="EV_BIKE">EV Bike (10 kg cap)</option>
                  <option value="SCOOTER">Scooter (12 kg cap)</option>
                  <option value="CARGO_BIKE">Cargo Bike (25 kg cap)</option>
                  <option value="VAN">Van (80 kg cap)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Preferred Zone *</label>
                <select
                  value={form.zoneId}
                  onChange={(e) => set("zoneId", e.target.value)}
                  className="h-10 w-full rounded-xl border border-[var(--fn-border)] bg-[var(--fn-surface)] px-3 text-sm"
                >
                  <option value="BLR-CENTRAL">BLR-CENTRAL (Indiranagar / Koramangala)</option>
                  <option value="BLR-SOUTH">BLR-SOUTH (HSR / BTM / Jayanagar)</option>
                  <option value="BLR-EAST">BLR-EAST (Whitefield / Marathahalli)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Driving License (DL) No. *</label>
                <Input
                  value={form.drivingLicenseNo}
                  onChange={(e) => set("drivingLicenseNo", onlyAlphaNumUpper(e.target.value, 16))}
                  placeholder="KA0320200012345"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Vehicle Registration (RC) No. *</label>
                <Input
                  value={form.vehicleRegNo}
                  onChange={(e) => set("vehicleRegNo", onlyAlphaNumUpper(e.target.value, 12))}
                  placeholder="KA01MJ4821"
                />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-semibold">Insurance Policy No. *</label>
                <Input
                  value={form.insurancePolicyNo}
                  onChange={(e) => set("insurancePolicyNo", e.target.value.toUpperCase())}
                  placeholder="POL-2026-99182"
                />
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <h1 className="text-xl font-bold">Payout Bank Account</h1>
                <p className="text-xs text-[var(--fn-muted)]">
                  Account holder name must match your PAN for weekly payouts & TDS compliance. You cannot go online until Team Ops verifies your KYC.
                </p>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Account Holder Name *</label>
                <Input value={form.bankHolderName} onChange={(e) => set("bankHolderName", e.target.value)} />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Bank Name *</label>
                <Input value={form.bankName} onChange={(e) => set("bankName", e.target.value)} placeholder="SBI / HDFC Bank" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Account Number (9–18 digits) *</label>
                <Input
                  inputMode="numeric"
                  maxLength={18}
                  onKeyDown={allowDigitsOnlyKeyDown}
                  value={form.bankAccountNumber}
                  onChange={(e) => set("bankAccountNumber", onlyDigits(e.target.value, 18))}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">IFSC Code *</label>
                <Input
                  maxLength={11}
                  value={form.bankIfsc}
                  onChange={(e) => set("bankIfsc", onlyAlphaNumUpper(e.target.value, 11))}
                  placeholder="HDFC0001245"
                />
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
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
                setStep((s) => Math.max(1, s - 1));
              }}
            >
              <ArrowLeft className="h-4 w-4" /> Back
            </Button>
            {step < 4 ? (
              <Button
                type="button"
                onClick={() => {
                  const err = validate(step);
                  if (err) {
                    setError(err);
                    return;
                  }
                  setError(null);
                  setStep((s) => s + 1);
                }}
              >
                Continue <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button type="button" variant="accent" disabled={submitting} onClick={submit}>
                {submitting ? "Submitting..." : "Submit Rider KYC"}
                <CheckCircle2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
