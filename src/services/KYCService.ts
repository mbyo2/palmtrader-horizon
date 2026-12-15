
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface KYCDocument {
  id: string;
  document_type: "passport" | "drivers_license" | "national_id" | "proof_of_address" | "bank_statement" | "utility_bill";
  file_path: string;
  file_name: string;
  verification_status: "pending" | "approved" | "rejected" | "under_review";
  rejection_reason?: string;
}

export interface KYCVerification {
  id: string;
  user_id: string;
  verification_level: "none" | "basic" | "enhanced" | "premium";
  identity_verified: boolean;
  address_verified: boolean;
  phone_verified: boolean;
  email_verified: boolean;
  risk_score: number;
  aml_status: "pending" | "clear" | "flagged" | "blocked";
  sanctions_check: boolean;
  pep_check: boolean;
}

export interface DocumentUploadResult {
  success: boolean;
  documentId?: string;
  error?: string;
}

export class KYCService {
  // Upload KYC document
  static async uploadDocument(
    userId: string,
    file: File,
    documentType: KYCDocument["document_type"]
  ): Promise<DocumentUploadResult> {
    try {
      // Validate file
      if (!this.validateDocument(file, documentType)) {
        return { success: false, error: "Invalid document format or size" };
      }

      // Upload file to storage
      const fileName = `${userId}/${documentType}/${Date.now()}_${file.name}`;
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from("kyc-documents")
        .upload(fileName, file);

      if (uploadError) throw uploadError;

      // Create document record
      const { data: document, error: docError } = await supabase
        .from("kyc_documents")
        .insert({
          user_id: userId,
          document_type: documentType,
          file_path: uploadData.path,
          file_name: file.name,
          file_size: file.size,
          mime_type: file.type
        })
        .select("id")
        .single();

      if (docError) throw docError;

      // House KYC is human-reviewed: the document stays pending until a
      // reviewer decides. No automated/random approval here.

      return { success: true, documentId: document.id };
    } catch (error) {
      console.error("Document upload error:", error);
      return {
        success: false,
        error: error instanceof Error ? error.message : "Document upload failed"
      };
    }
  }

  private static validateDocument(file: File, documentType: string): boolean {
    // Check file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) return false;

    // Check file type
    const allowedTypes = ["image/jpeg", "image/png", "image/jpg", "application/pdf"];
    return allowedTypes.includes(file.type);
  }




  // Get user's KYC status
  static async getKYCStatus(userId: string): Promise<KYCVerification | null> {
    try {
      const { data, error } = await supabase
        .from("kyc_verifications")
        .select("*")
        .eq("user_id", userId)
        .single();

      if (error && error.code !== "PGRST116") throw error; // PGRST116 = no rows returned
      return data as KYCVerification | null;
    } catch (error) {
      console.error("Error fetching KYC status:", error);
      return null;
    }
  }

  // Get user's KYC documents
  static async getKYCDocuments(userId: string): Promise<KYCDocument[]> {
    try {
      const { data, error } = await supabase
        .from("kyc_documents")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return (data || []) as KYCDocument[];
    } catch (error) {
      console.error("Error fetching KYC documents:", error);
      return [];
    }
  }

  // Verify phone number
  static async verifyPhoneNumber(userId: string, phoneNumber: string): Promise<{ success: boolean; error?: string }> {
    // No SMS provider is connected: never mark a phone verified
    // without a real code check.
    void userId; void phoneNumber;
    return { success: false, error: "Phone verification is not available yet" };
  }

  // Generate tax documents
  static async generateTaxDocument(userId: string, taxYear: number, documentType: string) {
    try {
      // Get user's trading data for the tax year
      const { data: trades } = await supabase
        .from("trades")
        .select("*")
        .eq("user_id", userId)
        .gte("created_at", `${taxYear}-01-01`)
        .lt("created_at", `${taxYear + 1}-01-01`);

      // Generate tax document (simplified)
      const taxData = this.calculateTaxData(trades || []);
      
      // Create tax document record
      const { data: taxDoc, error } = await supabase
        .from("tax_documents")
        .insert({
          user_id: userId,
          tax_year: taxYear,
          document_type: documentType,
          status: "generated",
          generated_at: new Date().toISOString()
        })
        .select("id")
        .single();

      if (error) throw error;

      return { success: true, documentId: taxDoc.id, taxData };
    } catch (error) {
      console.error("Tax document generation error:", error);
      return { success: false, error: "Failed to generate tax document" };
    }
  }

  private static calculateTaxData(trades: any[]) {
    // Simplified tax calculation
    let totalGains = 0;
    let totalLosses = 0;
    let dividends = 0;

    trades.forEach(trade => {
      if (trade.type === "sell") {
        const gain = (trade.price - trade.average_price) * trade.shares;
        if (gain > 0) totalGains += gain;
        else totalLosses += Math.abs(gain);
      }
    });

    return {
      total_gains: totalGains,
      total_losses: totalLosses,
      net_gains: totalGains - totalLosses,
      dividends,
      trades_count: trades.length
    };
  }
}
