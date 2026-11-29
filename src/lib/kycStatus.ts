/**
 * Single source of truth for KYC display.
 *
 * The authoritative value is `public.account_details.kyc_status`
 * (enum: not_started | pending | approved | rejected), exposed to the
 * client via `useAuth().accountDetails.kyc_status`. Every surface must
 * render it through these helpers — never the raw enum value, and never
 * a secondary source (kyc_applications, trading-account flags, the old
 * kyc_verifications service).
 */
export type KycStatusValue = "not_started" | "pending" | "approved" | "rejected";

export const KYC_LABELS: Record<KycStatusValue, string> = {
  not_started: "Not started",
  pending: "In review",
  approved: "Verified",
  rejected: "Rejected",
};

export function normalizeKycStatus(status?: string | null): KycStatusValue {
  return status === "pending" || status === "approved" || status === "rejected"
    ? status
    : "not_started";
}

export function kycLabel(status?: string | null): string {
  return KYC_LABELS[normalizeKycStatus(status)];
}

/** Call-to-action for each status; `null` when there is nothing to do (verified). */
export function kycCta(status?: string | null): { label: string; href: string } | null {
  switch (normalizeKycStatus(status)) {
    case "not_started":
      return { label: "Start verification", href: "/kyc" };
    case "pending":
      return { label: "View status", href: "/kyc" };
    case "rejected":
      return { label: "Try again", href: "/kyc" };
    case "approved":
      return null;
  }
}

export function kycBadgeClass(status?: string | null): string {
  switch (normalizeKycStatus(status)) {
    case "approved":
      return "bg-green-100 text-green-800";
    case "pending":
      return "bg-yellow-100 text-yellow-800";
    case "rejected":
      return "bg-red-100 text-red-800";
    default:
      return "bg-gray-100 text-gray-800";
  }
}
