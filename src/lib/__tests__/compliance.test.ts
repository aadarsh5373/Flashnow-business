import { describe, expect, it } from "vitest";
import { checkRateLimit } from "../rateLimit";
import {
  AADHAAR_REGEX,
  BANK_ACCOUNT_REGEX,
  INDIAN_MOBILE_REGEX,
  isGstStateMatchingStore,
  isPanMatchingGstin,
  maskAadhaar,
  onlyDigits,
  TEN_DIGIT_PHONE_REGEX,
} from "../validation";

describe("Industry-ready Indian Compliance, Validation & Rate Limiting", () => {
  it("enforces strict 10-digit numeric Indian mobile & store phones", () => {
    expect(INDIAN_MOBILE_REGEX.test("9845012345")).toBe(true);
    expect(INDIAN_MOBILE_REGEX.test("5845012345")).toBe(false);
    expect(INDIAN_MOBILE_REGEX.test("98450123456")).toBe(false);
    expect(INDIAN_MOBILE_REGEX.test("98450abc45")).toBe(false);
    expect(TEN_DIGIT_PHONE_REGEX.test("0804123000")).toBe(true);
    expect(TEN_DIGIT_PHONE_REGEX.test("08041230000")).toBe(false);
    expect(onlyDigits("abc+91-98450 12345", 10)).toBe("9198450123");
    expect(onlyDigits("bh", 10)).toBe("");
  });

  it("cross-checks Business PAN matches characters 3–12 of GSTIN", () => {
    expect(isPanMatchingGstin("29AABCK1234F1Z5", "AABCK1234F")).toBe(true);
    expect(isPanMatchingGstin("29AABCK1234F1Z5", "AADCN9012M")).toBe(false);
    expect(isPanMatchingGstin("29AABCK1234F1Z5", "")).toBe(false);
  });

  it("cross-checks store pickup state against GSTIN state code", () => {
    expect(isGstStateMatchingStore("29AABCK1234F1Z5", "Karnataka")).toBe(true);
    expect(isGstStateMatchingStore("29AABCK1234F1Z5", "Maharashtra")).toBe(false);
    expect(isGstStateMatchingStore("27AABCK1234F1Z5", "Maharashtra")).toBe(true);
  });

  it("validates Aadhaar & bank account formats and masks Aadhaar safely", () => {
    expect(AADHAAR_REGEX.test("123456789012")).toBe(true);
    expect(AADHAAR_REGEX.test("12345678901")).toBe(false);
    expect(maskAadhaar("123456789012")).toBe("XXXX-XXXX-9012");
    expect(BANK_ACCOUNT_REGEX.test("50200045891234")).toBe(true);
    expect(BANK_ACCOUNT_REGEX.test("1234abcd")).toBe(false);
  });

  it("rate limits excessive requests within a sliding window", () => {
    const key = `test-rl-${Date.now()}`;
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    const blocked = checkRateLimit(key, 2, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });
});
