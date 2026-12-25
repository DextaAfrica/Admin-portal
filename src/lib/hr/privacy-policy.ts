export const NDPA_PRIVACY_POLICY_VERSION = "2026.1-NDPA";
export const POST_EXIT_RETENTION_DAYS = 90; // 3 months statutory retention

export interface OnboardingDocSpec {
  category: string;
  label: string;
  required: boolean;
  purpose: string;
}

export const REQUIRED_ONBOARDING_DOCUMENTS: OnboardingDocSpec[] = [
  {
    category: "IDENTIFICATION",
    label: "Valid Government-Issued ID (NIN / International Passport / Driver's License)",
    required: true,
    purpose: "Statutory identity verification, KYC, and tax/pension enrollment.",
  },
  {
    category: "QUALIFICATIONS",
    label: "Academic & Professional Certificates (Degree / NYSC / Certifications)",
    required: true,
    purpose: "Verification of academic credentials and role competency.",
  },
  {
    category: "BIODATA",
    label: "Completed Staff Biodata & Next-of-Kin Form",
    required: true,
    purpose: "HR personnel file, emergency welfare, and statutory record-keeping.",
  },
  {
    category: "GUARANTOR",
    label: "Signed Guarantor Attestation & Guarantor ID",
    required: true,
    purpose: "Fiduciary and workplace security verification.",
  },
  {
    category: "BANK_PENSION",
    label: "Bank Account, PFA / RSA PIN & Tax ID (TIN) Details",
    required: true,
    purpose: "Monthly salary disbursement, PRA 2014 pension remittance, and NTA 2025 PAYE filing.",
  },
  {
    category: "CONTRACT",
    label: "Countersigned Offer Letter / Employment Contract",
    required: true,
    purpose: "Binding employment terms under the Nigerian Labour Act.",
  },
];

export const EMPLOYEE_DATA_PRIVACY_POLICY = {
  version: NDPA_PRIVACY_POLICY_VERSION,
  title: "Dexta Africa Limited — Employee Data Privacy, Document Vault & Retention Policy",
  effectiveDate: "December 2026",
  sections: [
    {
      heading: "1. Statutory Basis & NDPA 2023 Compliance",
      body: "In accordance with the Nigeria Data Protection Act (NDPA) 2023, the Nigerian Labour Act, the Pension Reform Act (PRA) 2014, and the Nigeria Tax Act 2025, Dexta Africa Limited collects and processes employee onboarding documents strictly for lawful employment administration, payroll disbursement, statutory tax/pension filings, and workplace security.",
    },
    {
      heading: "2. Purpose Limitation & Document Security",
      body: "All uploaded documents are stored in an access-controlled, encrypted Enterprise Document Vault with SHA-256 integrity verification. Access is strictly restricted to authorized Human Resources Officers, Executive Management, and Finance/Accounts personnel on a need-to-know basis, with every view, verification, and download logged in an immutable audit trail.",
    },
    {
      heading: "3. Post-Termination & Exit Retention (3-Month Statutory Window)",
      body: "Upon resignation, termination, or completion of employment, Dexta Africa Limited retains your verified onboarding and employment records for a maximum period of three (3) months (90 calendar days) post-exit. This retention window ensures the Company can respond accurately to lawful inquiries, audits, or verification requests from government and regulatory authorities (including FIRS/LIRS, PENCOM, NSITF, NDPC, and law enforcement agencies). Following expiration of this 3-month statutory window (except where an active legal or regulatory hold applies), non-statutory personal documents are securely purged or anonymized.",
    },
    {
      heading: "4. Employee Rights",
      body: "You have the right to inspect your uploaded vault documents, request correction of inaccurate records, and receive notification whenever HR requires a clearer or updated document re-upload.",
    },
  ],
};
