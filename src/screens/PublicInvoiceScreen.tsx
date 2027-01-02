import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { invoices, type PublicInvoiceDto } from '../api/client';
import type { Estimate, Invoice, JobCard } from '../types/models';
import { buildInvoiceHtml } from '../utils/invoicePdf';
import { openHtmlAsPdf } from '../utils/openPdf';

type Props = NativeStackScreenProps<RootStackParamList, 'PublicInvoice'>;

export default function PublicInvoiceScreen({ route }: Props) {
  const { invoiceId } = route.params;
  const [data, setData] = useState<PublicInvoiceDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const openedPdfRef = useRef(false);

  useEffect(() => {
    invoices.getPublic(invoiceId)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load invoice'))
      .finally(() => setLoading(false));
  }, [invoiceId]);

  useEffect(() => {
    if (!data?.estimate || openedPdfRef.current) return;
    openedPdfRef.current = true;

    const inv: Invoice = {
      id: data.id,
      invoiceNumber: data.invoiceNumber,
      jobCardId: data.jobCardId,
      estimateId: data.estimateId,
      billToType: data.billToType ?? 'customer',
      format: data.format as Invoice['format'],
      partsAmount: data.partsAmount,
      labourAmount: data.labourAmount,
      taxAmount: data.taxAmount,
      discountAmount: data.discountAmount,
      totalAmount: data.totalAmount,
      paidAmount: data.paidAmount,
      pdfUrl: data.pdfUrl,
      createdAt: data.createdAt,
    };
    const estimate: Estimate = {
      id: data.estimate.id,
      estimateNumber: data.estimate.estimateNumber,
      jobCardId: data.estimate.jobCardId,
      lines: data.estimate.lines.map((line) => ({
        id: line.id,
        description: line.description,
        type: line.type as 'part' | 'labour',
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        amount: line.amount,
        insurancePayableMode: line.insurancePayableMode,
        insurancePayableValue: line.insurancePayableValue,
      })),
      totalAmount: data.estimate.totalAmount,
      discountAmount: data.estimate.discountAmount,
      status: data.estimate.status as Estimate['status'],
      validUntil: data.estimate.validUntil,
      sentAt: data.estimate.sentAt,
      approvedAt: data.estimate.approvedAt,
      rejectedAt: data.estimate.rejectedAt,
      revisions: [],
      createdAt: data.estimate.createdAt,
      updatedAt: data.estimate.updatedAt,
    };
    const job: JobCard = {
      id: data.job.id,
      jobNumber: data.job.jobNumber,
      customer: data.job.customer,
      vehicle: data.job.vehicle,
      insuranceCompanyId: data.job.insuranceCompanyId,
      insuranceCompany: data.job.insuranceCompany,
      branch: data.job.branch,
      complaints: data.job.complaints,
      odometerReading: data.job.odometerReading,
      photos: data.job.photos,
      stage: data.job.stage as JobCard['stage'],
      intakeMode: data.job.intakeMode,
      scheduledAt: data.job.scheduledAt,
      assignedMechanicId: data.job.assignedMechanicId,
      createdAt: data.job.createdAt,
      updatedAt: data.job.updatedAt,
    };
    const billToOverride = inv.billToType === 'insurance' && job.insuranceCompany
      ? { name: job.insuranceCompany.name, address: null, phone: null, gstin: null }
      : null;
    const html = buildInvoiceHtml(
      inv,
      inv.format ?? 'tax',
      job,
      estimate,
      data.organization,
      true,
      billToOverride,
    );
    void openHtmlAsPdf(html, `Tax invoice ${data.invoiceNumber}`).catch((e) => {
      setError(e instanceof Error ? e.message : 'Failed to open invoice PDF');
    });
  }, [data]);

  if (loading) {
    return <View style={styles.center}><ActivityIndicator size="large" color="#1a3557" /></View>;
  }
  if (error) {
    return <View style={styles.center}><Text style={styles.error}>⚠ {error}</Text></View>;
  }
  if (!data) return null;

  return <View style={styles.center}><ActivityIndicator size="large" color="#1a3557" /></View>;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  error: { color: '#b91c1c', fontSize: 16 },
});
