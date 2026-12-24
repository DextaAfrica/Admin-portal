"use client";

import React from "react";
import { Modal } from "@/components/ui/Modal";
import { Printer, ShieldCheck } from "lucide-react";

export interface PayslipItemData {
  id: string;
  employeeName: string;
  department: string;
  employmentCategory?: string;
  basicSalary: number;
  housingAllowance?: number;
  transportAllowance?: number;
  feedingAllowance?: number;
  clothingAllowance?: number;
  otherAllowance?: number;
  allowances: number;
  bonuses: number;
  salaryAdjustment?: number;
  grossPay: number;
  employeePension: number;
  employerPension: number;
  payeTax: number;
  nsitf: number;
  nhfDeduction?: number;
  whtDeduction?: number;
  rentReliefAnnual?: number;
  leaveDeduction?: number;
  loanDeduction?: number;
  unpaidDays?: number;
  otherDeductions: number;
  totalDeductions: number;
  netPay: number;
  pfaName?: string | null;
  pensionPin?: string | null;
  taxId?: string | null;
  bankName?: string | null;
  bankAccountNumber?: string | null;
}

interface PayslipPrintableModalProps {
  open: boolean;
  onClose: () => void;
  period: string;
  runTitle: string;
  status: string;
  item: PayslipItemData | null;
}

function fmtNaira(n: number | undefined): string {
  return `₦${Number(n || 0).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function PayslipPrintableModal({
  open,
  onClose,
  period,
  runTitle,
  status,
  item,
}: PayslipPrintableModalProps) {
  if (!item) return null;

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={`Monthly Payslip — ${item.employeeName}`}
      description={`${runTitle} (${period}) • Status: ${status}`}
      maxWidth="3xl"
      footer={
        <div className="flex items-center justify-end gap-3 w-full">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-bold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 inline-flex items-center gap-2 shadow-sm"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save as PDF
          </button>
        </div>
      }
    >
      <div className="bg-white text-zinc-900 rounded-2xl border border-zinc-200 p-6 sm:p-8 space-y-6 print:border-0 print:p-0">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-red-600 pb-4">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-red-600">
              DEXTA AFRICA LIMITED
            </p>
            <h3 className="text-xl font-extrabold tracking-tight text-zinc-900 mt-0.5">
              OFFICIAL MONTHLY PAYSLIP
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              {runTitle} • Period: <span className="font-bold text-zinc-800">{period}</span>
            </p>
          </div>
          <div className="text-left sm:text-right">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
              <ShieldCheck className="w-3.5 h-3.5" />
              NTA 2025 Compliant
            </span>
            <p className="text-[11px] text-zinc-500 mt-1.5">
              Category: <span className="font-bold text-zinc-800">{item.employmentCategory || "STAFF"}</span>
            </p>
          </div>
        </div>

        {/* Employee & Bank Metadata */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-zinc-50 rounded-xl p-4 border border-zinc-200 text-xs">
          <div className="space-y-1.5">
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500">Employee Name:</span>
              <span className="font-bold text-zinc-900">{item.employeeName}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500">Department:</span>
              <span className="font-semibold text-zinc-800">{item.department}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500">Tax ID (TIN):</span>
              <span className="font-mono text-zinc-800">{item.taxId || "Pending"}</span>
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500">Bank & Account:</span>
              <span className="font-semibold text-zinc-900">
                {item.bankName ? `${item.bankName} • ${item.bankAccountNumber || "—"}` : "Not Provided"}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500">PFA / RSA PIN:</span>
              <span className="font-mono text-zinc-800">
                {item.pfaName || "—"} {item.pensionPin ? `(${item.pensionPin})` : ""}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500">Annual Rent Relief:</span>
              <span className="font-semibold text-zinc-800">{fmtNaira(item.rentReliefAnnual)}/yr</span>
            </div>
          </div>
        </div>

        {/* Earnings vs Deductions */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Earnings */}
          <div className="rounded-xl border border-zinc-200 overflow-hidden">
            <div className="bg-zinc-900 text-white px-4 py-2.5 text-[11px] font-extrabold uppercase tracking-wider">
              Earnings Breakdown
            </div>
            <div className="p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-600">Basic Salary</span>
                <span className="font-mono font-semibold">{fmtNaira(item.basicSalary)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-600">Housing Allowance</span>
                <span className="font-mono font-semibold">{fmtNaira(item.housingAllowance)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-600">Transport Allowance</span>
                <span className="font-mono font-semibold">{fmtNaira(item.transportAllowance)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-600">Feeding Allowance</span>
                <span className="font-mono font-semibold">{fmtNaira(item.feedingAllowance)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-600">Clothing Allowance</span>
                <span className="font-mono font-semibold">{fmtNaira(item.clothingAllowance)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-600">Other Allowance</span>
                <span className="font-mono font-semibold">{fmtNaira(item.otherAllowance)}</span>
              </div>
              {Number(item.bonuses || 0) > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Performance Bonus</span>
                  <span className="font-mono font-semibold">{fmtNaira(item.bonuses)}</span>
                </div>
              )}
              {Number(item.salaryAdjustment || 0) !== 0 && (
                <div className="flex justify-between text-blue-700">
                  <span>Salary Adjustment</span>
                  <span className="font-mono font-semibold">{fmtNaira(item.salaryAdjustment)}</span>
                </div>
              )}
              <div className="border-t border-zinc-200 pt-2 mt-2 flex justify-between font-extrabold text-zinc-900 text-sm">
                <span>Total Gross Pay</span>
                <span className="font-mono">{fmtNaira(item.grossPay)}</span>
              </div>
            </div>
          </div>

          {/* Deductions */}
          <div className="rounded-xl border border-zinc-200 overflow-hidden">
            <div className="bg-red-600 text-white px-4 py-2.5 text-[11px] font-extrabold uppercase tracking-wider">
              Statutory & Other Deductions
            </div>
            <div className="p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-600">PAYE Income Tax (NTA 2025)</span>
                <span className="font-mono font-semibold">{fmtNaira(item.payeTax)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-600">Employee Pension (8%)</span>
                <span className="font-mono font-semibold">{fmtNaira(item.employeePension)}</span>
              </div>
              {Number(item.nhfDeduction || 0) > 0 && (
                <div className="flex justify-between">
                  <span className="text-zinc-600">NHF (2.5% of Basic)</span>
                  <span className="font-mono font-semibold">{fmtNaira(item.nhfDeduction)}</span>
                </div>
              )}
              {Number(item.whtDeduction || 0) > 0 && (
                <div className="flex justify-between">
                  <span className="text-zinc-600">Withholding Tax (5% WHT)</span>
                  <span className="font-mono font-semibold">{fmtNaira(item.whtDeduction)}</span>
                </div>
              )}
              {Number(item.leaveDeduction || 0) > 0 && (
                <div className="flex justify-between text-amber-700">
                  <span>Unpaid / Excess Leave ({item.unpaidDays || 0} days)</span>
                  <span className="font-mono font-semibold">{fmtNaira(item.leaveDeduction)}</span>
                </div>
              )}
              {Number(item.loanDeduction || 0) > 0 && (
                <div className="flex justify-between">
                  <span className="text-zinc-600">Loan / Salary Advance</span>
                  <span className="font-mono font-semibold">{fmtNaira(item.loanDeduction)}</span>
                </div>
              )}
              {Number(item.otherDeductions || 0) > 0 && (
                <div className="flex justify-between">
                  <span className="text-zinc-600">Other Deductions</span>
                  <span className="font-mono font-semibold">{fmtNaira(item.otherDeductions)}</span>
                </div>
              )}
              <div className="border-t border-zinc-200 pt-2 mt-2 flex justify-between font-extrabold text-red-700 text-sm">
                <span>Total Deductions</span>
                <span className="font-mono">{fmtNaira(item.totalDeductions)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Net Pay & Employer Contributions */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 rounded-xl bg-zinc-900 text-white p-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">
              Net Pay Credited to Bank
            </p>
            <p className="text-2xl font-extrabold font-mono text-white mt-0.5">
              {fmtNaira(item.netPay)}
            </p>
          </div>
          <div className="text-left sm:text-right text-xs text-zinc-300 space-y-1">
            <p>
              Employer Pension (10%):{" "}
              <span className="font-mono font-bold text-white">{fmtNaira(item.employerPension)}</span>
            </p>
            <p>
              Employer NSITF (1%):{" "}
              <span className="font-mono font-bold text-white">{fmtNaira(item.nsitf)}</span>
            </p>
          </div>
        </div>

        <p className="text-[10px] text-zinc-400 text-center pt-1">
          This is an official computer-generated payslip issued by Dexta Africa Limited Human Resources & Finance.
        </p>
      </div>
    </Modal>
  );
}
