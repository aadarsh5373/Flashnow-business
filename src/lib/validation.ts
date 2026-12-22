import type React from "react";
import { deriveStateFromGstin, isValidGstinFormat, isValidIfsc, isValidPan } from "./gst";

export const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;
export const TEN_DIGIT_PHONE_REGEX = /^\d{10}$/;
export const PINCODE_REGEX = /^\d{6}$/;
export const BANK_ACCOUNT_REGEX = /^\d{9,18}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const AADHAAR_REGEX = /^\d{12}$/;
export const DL_REGEX = /^[A-Z]{2}[0-9]{2}[0-9A-Z]{11}$/;
export const VEHICLE_REG_REGEX = /^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{4}$/;

export { deriveStateFromGstin, isValidGstinFormat, isValidIfsc, isValidPan };

/**
 * India GST compliance rule: characters 3..12 (index 2..12) of a 15-char GSTIN
 * MUST equal the entity's 10-char PAN.
 */
export function isPanMatchingGstin(gstin: string, pan: string): boolean {
  const g = gstin.trim().toUpperCase();
  const p = pan.trim().toUpperCase();
  if (!isValidGstinFormat(g) || !isValidPan(p)) return false;
  return g.slice(2, 12) === p;
}

/**
 * Cross-checks that the pickup store's selected state matches the GSTIN state code.
 */
export function isGstStateMatchingStore(gstin: string, storeStateName: string): boolean {
  if (gstin.trim().length < 2 || !storeStateName.trim()) return true;
  const derived = deriveStateFromGstin(gstin);
  return derived.stateName.toLowerCase() === storeStateName.trim().toLowerCase();
}

export function onlyDigits(val: string, maxLen: number): string {
  return val.replace(/\D/g, "").slice(0, maxLen);
}

export function onlyAlphaNumUpper(val: string, maxLen: number): string {
  return val.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, maxLen);
}

export function maskAadhaar(aadhaar12: string): string {
  const digits = aadhaar12.replace(/\D/g, "");
  return `XXXX-XXXX-${digits.slice(-4)}`;
}

/**
 * Blocks non-numeric keys directly at keydown so phone / pincode / bank inputs
 * visibly reject letters even before onChange runs.
 */
export function allowDigitsOnlyKeyDown(e: React.KeyboardEvent<HTMLInputElement>): void {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const allowed = [
    "Backspace",
    "Delete",
    "Tab",
    "Escape",
    "Enter",
    "ArrowLeft",
    "ArrowRight",
    "ArrowUp",
    "ArrowDown",
    "Home",
    "End",
  ];
  if (allowed.includes(e.key)) return;
  if (!/^\d$/.test(e.key)) {
    e.preventDefault();
  }
}
