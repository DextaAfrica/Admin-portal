export interface CertificateFieldConfig {
  id: string;
  key: "participant_name" | "certificate_id" | "issue_date" | "program_title" | "qr_code";
  label: string;
  enabled: boolean;
  /** Percentage coordinates (0..100) relative to template width/height */
  xPercent: number;
  yPercent: number;
  fontSize: number;
  color: string;
  align: "left" | "center" | "right";
  bold?: boolean;
  uppercase?: boolean;
  fontFamily?: "serif" | "sans" | "mono";
  qrSize?: number;
}

export const DEFAULT_CERTIFICATE_FIELDS: CertificateFieldConfig[] = [
  {
    id: "field-name",
    key: "participant_name",
    label: "Participant Name",
    enabled: true,
    xPercent: 50,
    yPercent: 48,
    fontSize: 42,
    color: "#111827",
    align: "center",
    bold: true,
    uppercase: false,
  },
  {
    id: "field-program",
    key: "program_title",
    label: "Program / Cohort Title",
    // Uploaded artwork often already contains the program name. Keep this
    // optional until the operator confirms where a variable title belongs.
    enabled: false,
    xPercent: 50,
    yPercent: 60,
    fontSize: 18,
    color: "#374151",
    align: "center",
    bold: false,
  },
  {
    id: "field-date",
    key: "issue_date",
    label: "Issue Date",
    enabled: false,
    xPercent: 25,
    yPercent: 80,
    fontSize: 14,
    color: "#4B5563",
    align: "center",
    bold: false,
  },
  {
    id: "field-code",
    key: "certificate_id",
    label: "Certificate ID",
    enabled: false,
    xPercent: 75,
    yPercent: 80,
    fontSize: 12,
    color: "#6B7280",
    align: "center",
    bold: true,
  },
  {
    id: "field-qr",
    key: "qr_code",
    label: "QR Verification Badge",
    enabled: false,
    xPercent: 88,
    yPercent: 82,
    fontSize: 12,
    color: "#111827",
    align: "center",
    qrSize: 78,
  },
];
