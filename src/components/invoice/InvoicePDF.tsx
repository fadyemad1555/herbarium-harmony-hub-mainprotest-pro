import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

interface InvoiceItem {
  name: string;
  quantity: number;
  unitPrice: number;
  total: number;
  unit?: string;
}

interface InvoiceData {
  invoiceNumber: string;
  date: string;
  items: InvoiceItem[];
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  type: "sales" | "purchase";
  supplierName?: string;
  customerName?: string;
  customerPhone?: string;
  deliveryAddress?: string;
  deliveryFee?: number;
  paymentMethod?: string;
  courierName?: string;
}

const unitLabels: Record<string, string> = {
  kg: "كيلو",
  gram: "جرام",
  liter: "لتر",
  piece: "قطعة",
};

const paymentMethodLabels: Record<string, string> = {
  cash: "كاش",
  vodafone_cash: "فودافون كاش",
  instapay: "انستا باي",
  visa: "فيزا",
};

// Convert Arabic-Indic digits to Western digits
const toEnglishDigits = (str: string): string => {
  return str.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString());
};

const formatNumber = (num: number): string => {
  return num.toLocaleString("en-US");
};

// In-memory cache for fonts and images to support offline usage
const assetCache: Record<string, string> = {};

const loadFontAsBase64 = async (url: string): Promise<string> => {
  if (assetCache[url]) return assetCache[url];
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Font fetch failed: ${response.status}`);
  const arrayBuffer = await response.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 = btoa(binary);
  if (base64.length < 1000) throw new Error("Font data too small");
  assetCache[url] = base64;
  return base64;
};

const loadArabicFont = async (doc: jsPDF): Promise<string> => {
  try {
    const [regularBase64, boldBase64] = await Promise.all([
      loadFontAsBase64("/fonts/Amiri-Regular.ttf"),
      loadFontAsBase64("/fonts/Amiri-Bold.ttf"),
    ]);
    doc.addFileToVFS("Amiri-Regular.ttf", regularBase64);
    doc.addFont("Amiri-Regular.ttf", "Amiri", "normal");
    doc.addFileToVFS("Amiri-Bold.ttf", boldBase64);
    doc.addFont("Amiri-Bold.ttf", "Amiri", "bold");
    doc.setFont("Amiri", "bold");
    return "Amiri";
  } catch (error) {
    console.error("Failed to load Amiri fonts:", error);
    return "helvetica";
  }
};

const loadImageAsBase64 = async (url: string): Promise<string> => {
  if (assetCache[url]) return assetCache[url];
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Image fetch failed: ${response.status}`);
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      assetCache[url] = result;
      resolve(result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
};

// Pre-cache assets on first load for offline support
const preCacheAssets = async () => {
  try {
    await Promise.all([
      loadFontAsBase64("/fonts/Amiri-Regular.ttf"),
      loadFontAsBase64("/fonts/Amiri-Bold.ttf"),
      loadImageAsBase64("/logo.png"),
    ]);
  } catch (e) {
    console.warn("Pre-cache failed (will retry on next use):", e);
  }
};

// Start pre-caching immediately
preCacheAssets();

// 80mm thermal printer: ~72mm printable width
const RECEIPT_WIDTH = 80;
const RECEIPT_MARGIN = 4;
const PRINTABLE_WIDTH = RECEIPT_WIDTH - 2 * RECEIPT_MARGIN;
const PHONE_NUMBER = "01015653655";

export const generateInvoicePDF = async (invoice: InvoiceData): Promise<jsPDF> => {
  // Calculate receipt height based on content
  const baseHeight = 160;
  const itemsHeight = invoice.items.length * 9;
  // Calculate address lines
  const addressLines = invoice.deliveryAddress ? Math.ceil(invoice.deliveryAddress.length / 25) : 0;
  const extraHeight = (invoice.deliveryFee && invoice.deliveryFee > 0 ? 8 : 0)
    + (invoice.customerName ? 7 : 0)
    + (invoice.customerPhone ? 7 : 0)
    + (addressLines > 0 ? 5 + addressLines * 4 : 0)
    + (invoice.paymentMethod ? 7 : 0)
    + (invoice.supplierName ? 7 : 0)
    + (invoice.courierName ? 7 : 0)
    + 20; // extra space for logo
  const totalHeight = baseHeight + itemsHeight + extraHeight;

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: [RECEIPT_WIDTH, totalHeight],
  });

  let fontName = "helvetica";
  try {
    fontName = await loadArabicFont(doc);
  } catch (error) {
    console.warn("Could not load Arabic font, using default:", error);
  }

  doc.setLanguage("ar");

  const centerX = RECEIPT_WIDTH / 2;
  let yPos = 6;

  // === Logo ===
  try {
    const logoBase64 = await loadImageAsBase64("/logo.png");
    const logoSize = 18;
    doc.addImage(logoBase64, "PNG", centerX - logoSize / 2, yPos, logoSize, logoSize);
    yPos += logoSize + 2;
  } catch (error) {
    console.warn("Could not load logo:", error);
  }

  // === Header ===
  doc.setFontSize(18);
  doc.setTextColor(0, 0, 0);
  doc.text("بالهنا والشفا", centerX, yPos, { align: "center" });
  yPos += 6;

  doc.setFontSize(10);
  doc.text("FAST FOOD", centerX, yPos, { align: "center" });
  yPos += 5;

  doc.setFontSize(10);
  doc.text(PHONE_NUMBER, centerX, yPos, { align: "center" });
  yPos += 6;

  // Dashed separator
  doc.setDrawColor(0, 0, 0);
  doc.setLineDashPattern([1, 1], 0);
  doc.line(RECEIPT_MARGIN, yPos, RECEIPT_WIDTH - RECEIPT_MARGIN, yPos);
  yPos += 5;

  // === Invoice title ===
  doc.setFontSize(14);
  const invoiceTitle = invoice.type === "sales" ? "فاتورة بيع (قطاعي)" : "فاتورة مشتريات";
  doc.text(invoiceTitle, centerX, yPos, { align: "center" });
  yPos += 7;

  // === Invoice details ===
  doc.setFontSize(10);
  const rightX = RECEIPT_WIDTH - RECEIPT_MARGIN;

  doc.text(`رقم الفاتورة: ${toEnglishDigits(invoice.invoiceNumber)}`, rightX, yPos, { align: "right" });
  yPos += 5;
  doc.text(`التاريخ: ${toEnglishDigits(invoice.date)}`, rightX, yPos, { align: "right" });
  yPos += 5;

  if (invoice.supplierName) {
    doc.text(`المورد: ${invoice.supplierName}`, rightX, yPos, { align: "right" });
    yPos += 5;
  }

  if (invoice.customerName) {
    doc.text(`العميل: ${invoice.customerName}`, rightX, yPos, { align: "right" });
    yPos += 5;
  }

  if (invoice.customerPhone) {
    doc.text(`هاتف العميل: ${toEnglishDigits(invoice.customerPhone)}`, rightX, yPos, { align: "right" });
    yPos += 5;
  }

  if (invoice.deliveryAddress) {
    const addressLabel = "عنوان التوصيل:";
    doc.text(addressLabel, rightX, yPos, { align: "right" });
    yPos += 4;
    // Split long address into multiple lines
    const maxWidth = PRINTABLE_WIDTH - 2;
    const splitLines = doc.splitTextToSize(invoice.deliveryAddress, maxWidth);
    for (const line of splitLines) {
      doc.text(line, rightX, yPos, { align: "right" });
      yPos += 4;
    }
    yPos += 1;
  }

  if (invoice.courierName) {
    doc.text(`المندوب: ${invoice.courierName}`, rightX, yPos, { align: "right" });
    yPos += 5;
  }

  // Separator
  doc.setLineDashPattern([], 0);
  doc.line(RECEIPT_MARGIN, yPos, RECEIPT_WIDTH - RECEIPT_MARGIN, yPos);
  yPos += 2;

  // === Items table ===
  const tableData = invoice.items.map((item, index) => [
    formatNumber(item.quantity * item.unitPrice),
    formatNumber(item.unitPrice),
    `${formatNumber(item.quantity)} ${unitLabels[item.unit || "piece"] || ""}`,
    item.name,
    (index + 1).toString(),
  ]);

  autoTable(doc, {
    startY: yPos,
    head: [["الإجمالي", "السعر", "الكمية", "الصنف", "#"]],
    body: tableData,
    theme: "grid",
    headStyles: {
      fillColor: [0, 0, 0],
      textColor: [255, 255, 255],
      fontSize: 9,
      halign: "center",
      font: fontName,
      fontStyle: "bold",
      cellPadding: 2,
    },
    bodyStyles: {
      fontSize: 9,
      halign: "center",
      font: fontName,
      fontStyle: "bold",
      cellPadding: 2,
      textColor: [0, 0, 0],
    },
    styles: {
      font: fontName,
      fontStyle: "bold",
      halign: "right",
      lineColor: [0, 0, 0],
      lineWidth: 0.2,
    },
    margin: { left: RECEIPT_MARGIN, right: RECEIPT_MARGIN },
    tableWidth: PRINTABLE_WIDTH,
  });

  yPos = (doc as any).lastAutoTable.finalY + 4;

  // Separator
  doc.setLineDashPattern([1, 1], 0);
  doc.line(RECEIPT_MARGIN, yPos, RECEIPT_WIDTH - RECEIPT_MARGIN, yPos);
  yPos += 5;

  // === Totals ===
  doc.setFontSize(10);

  doc.text(`المجموع: ${formatNumber(invoice.totalAmount)}`, rightX, yPos, { align: "right" });
  yPos += 6;

  if (invoice.deliveryFee && invoice.deliveryFee > 0) {
    doc.text(`رسوم التوصيل: ${formatNumber(invoice.deliveryFee)}`, rightX, yPos, { align: "right" });
    yPos += 6;
  }

  doc.setFontSize(12);
  const grandTotal = invoice.totalAmount + (invoice.deliveryFee || 0);
  doc.text(`الإجمالي: ${formatNumber(grandTotal)}`, rightX, yPos, { align: "right" });
  yPos += 6;

  doc.setFontSize(10);
  if (invoice.paymentMethod) {
    const methodLabel = paymentMethodLabels[invoice.paymentMethod] || invoice.paymentMethod;
    doc.text(`طريقة الدفع: ${methodLabel}`, rightX, yPos, { align: "right" });
    yPos += 6;
  }

  doc.text(`المدفوع: ${formatNumber(invoice.paidAmount)}`, rightX, yPos, { align: "right" });
  yPos += 6;

  if (invoice.remainingAmount > 0) {
    doc.text(`المتبقي: ${formatNumber(invoice.remainingAmount)}`, rightX, yPos, { align: "right" });
  } else {
    doc.text("مدفوعة بالكامل", rightX, yPos, { align: "right" });
  }
  yPos += 6;

  // Separator
  doc.setLineDashPattern([1, 1], 0);
  doc.line(RECEIPT_MARGIN, yPos, RECEIPT_WIDTH - RECEIPT_MARGIN, yPos);
  yPos += 5;

  // Footer
  doc.setFontSize(10);
  doc.text("شكراً لتعاملكم معنا", centerX, yPos, { align: "center" });
  yPos += 5;
  doc.text("بالهنا والشفا", centerX, yPos, { align: "center" });

  return doc;
};

export const getInvoicePDFUrl = async (invoice: InvoiceData): Promise<string> => {
  const doc = await generateInvoicePDF(invoice);
  const pdfBlob = doc.output("blob");
  return URL.createObjectURL(pdfBlob);
};

export const printInvoicePDF = async (invoice: InvoiceData) => {
  try {
    const doc = await generateInvoicePDF(invoice);
    doc.save(`فاتورة-${invoice.invoiceNumber}.pdf`);
  } catch (error) {
    console.error("Error printing PDF:", error);
  }
};

export const downloadInvoicePDF = async (invoice: InvoiceData) => {
  try {
    const doc = await generateInvoicePDF(invoice);
    doc.save(`فاتورة-${invoice.invoiceNumber}.pdf`);
  } catch (error) {
    console.error("Error downloading PDF:", error);
  }
};

// Generate courier report PDF
export const generateCourierReportPDF = async (
  courierName: string,
  invoices: Array<{
    invoice_number: string;
    total_amount: number;
    delivery_fee: number;
    created_at: string;
    customer_name: string | null;
  }>
) => {
  const baseHeight = 140;
  const itemsHeight = invoices.length * 9;
  const totalHeight = baseHeight + itemsHeight + 30;

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: [RECEIPT_WIDTH, totalHeight],
  });

  let fontName = "helvetica";
  try {
    fontName = await loadArabicFont(doc);
  } catch {}

  doc.setLanguage("ar");
  const centerX = RECEIPT_WIDTH / 2;
  const rightX = RECEIPT_WIDTH - RECEIPT_MARGIN;
  let yPos = 6;

  // Logo
  try {
    const logoBase64 = await loadImageAsBase64("/logo.png");
    const logoSize = 18;
    doc.addImage(logoBase64, "PNG", centerX - logoSize / 2, yPos, logoSize, logoSize);
    yPos += logoSize + 2;
  } catch {}

  doc.setFontSize(16);
  doc.setTextColor(0, 0, 0);
  doc.text("بالهنا والشفا", centerX, yPos, { align: "center" });
  yPos += 6;

  doc.setFontSize(10);
  doc.text(PHONE_NUMBER, centerX, yPos, { align: "center" });
  yPos += 5;

  doc.setDrawColor(0, 0, 0);
  doc.setLineDashPattern([1, 1], 0);
  doc.line(RECEIPT_MARGIN, yPos, RECEIPT_WIDTH - RECEIPT_MARGIN, yPos);
  yPos += 5;

  doc.setFontSize(12);
  doc.text(`تقرير المندوب: ${courierName}`, centerX, yPos, { align: "center" });
  yPos += 6;

  doc.setFontSize(9);
  doc.text(`التاريخ: ${new Date().toLocaleDateString("en-GB")}`, rightX, yPos, { align: "right" });
  yPos += 5;

  doc.setLineDashPattern([], 0);
  doc.line(RECEIPT_MARGIN, yPos, RECEIPT_WIDTH - RECEIPT_MARGIN, yPos);
  yPos += 2;

  // Invoices table
  const tableData = invoices.map((inv, i) => [
    formatNumber(Number(inv.delivery_fee || 0)),
    formatNumber(Number(inv.total_amount)),
    inv.customer_name || "-",
    toEnglishDigits(inv.invoice_number),
    (i + 1).toString(),
  ]);

  autoTable(doc, {
    startY: yPos,
    head: [["التوصيل", "الإجمالي", "العميل", "الفاتورة", "#"]],
    body: tableData,
    theme: "grid",
    headStyles: {
      fillColor: [0, 0, 0],
      textColor: [255, 255, 255],
      fontSize: 8,
      halign: "center",
      font: fontName,
      fontStyle: "bold",
      cellPadding: 1.5,
    },
    bodyStyles: {
      fontSize: 8,
      halign: "center",
      font: fontName,
      fontStyle: "bold",
      cellPadding: 1.5,
      textColor: [0, 0, 0],
    },
    styles: {
      font: fontName,
      fontStyle: "bold",
      lineColor: [0, 0, 0],
      lineWidth: 0.2,
    },
    margin: { left: RECEIPT_MARGIN, right: RECEIPT_MARGIN },
    tableWidth: PRINTABLE_WIDTH,
  });

  yPos = (doc as any).lastAutoTable.finalY + 4;

  doc.setLineDashPattern([1, 1], 0);
  doc.line(RECEIPT_MARGIN, yPos, RECEIPT_WIDTH - RECEIPT_MARGIN, yPos);
  yPos += 5;

  // Totals
  const totalInvoices = invoices.reduce((s, i) => s + Number(i.total_amount), 0);
  const totalFees = invoices.reduce((s, i) => s + Number(i.delivery_fee || 0), 0);

  doc.setFontSize(9);
  doc.text(`عدد الطلبات: ${invoices.length}`, rightX, yPos, { align: "right" });
  yPos += 5;
  doc.text(`إجمالي الفواتير: ${formatNumber(totalInvoices)}`, rightX, yPos, { align: "right" });
  yPos += 5;
  doc.setFontSize(10);
  doc.text(`إجمالي رسوم التوصيل: ${formatNumber(totalFees)}`, rightX, yPos, { align: "right" });
  yPos += 6;

  doc.setLineDashPattern([1, 1], 0);
  doc.line(RECEIPT_MARGIN, yPos, RECEIPT_WIDTH - RECEIPT_MARGIN, yPos);
  yPos += 4;

  doc.setFontSize(9);
  doc.text("بالهنا والشفا", centerX, yPos, { align: "center" });

  return doc;
};

export const printCourierReportPDF = async (
  courierName: string,
  invoices: Array<{
    invoice_number: string;
    total_amount: number;
    delivery_fee: number;
    created_at: string;
    customer_name: string | null;
  }>
) => {
  try {
    const doc = await generateCourierReportPDF(courierName, invoices);
    doc.save(`تقرير-مندوب-${courierName}.pdf`);
  } catch (error) {
    console.error("Error printing courier report:", error);
  }
};

// Comprehensive courier invoice (A4) with full details
export const generateCourierInvoicePDF = async (
  courierName: string,
  courierPhone: string | null,
  invoices: Array<{
    invoice_number: string;
    total_amount: number;
    delivery_fee: number;
    created_at: string;
    customer_name: string | null;
  }>,
  payments: Array<{
    amount: number;
    payment_date: string;
    notes: string | null;
  }>
) => {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

  let fontName = "helvetica";
  try {
    fontName = await loadArabicFont(doc);
  } catch {}

  doc.setLanguage("ar");
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 20;
  let yPos = 20;

  // Logo
  try {
    const logoBase64 = await loadImageAsBase64("/logo.png");
    doc.addImage(logoBase64, "PNG", pageWidth / 2 - 12, yPos, 24, 24);
    yPos += 26;
  } catch {}

  doc.setFontSize(24);
  doc.setTextColor(0, 0, 0);
  doc.text("بالهنا والشفا", pageWidth / 2, yPos, { align: "center" });
  yPos += 10;

  doc.setFontSize(18);
  doc.text(`فاتورة المندوب: ${courierName}`, pageWidth / 2, yPos, { align: "center" });
  yPos += 9;

  doc.setFontSize(12);
  doc.setTextColor(80, 80, 80);
  if (courierPhone) {
    doc.text(`هاتف: ${toEnglishDigits(courierPhone)}`, pageWidth / 2, yPos, { align: "center" });
    yPos += 7;
  }
  doc.text(`تاريخ الإصدار: ${new Date().toLocaleDateString("en-GB")}`, pageWidth - margin, yPos, { align: "right" });
  yPos += 10;

  // Summary
  const totalInvoices = invoices.reduce((s, i) => s + Number(i.total_amount), 0);
  const totalDeliveryFees = invoices.reduce((s, i) => s + Number(i.delivery_fee || 0), 0);
  const totalPayments = payments.reduce((s, p) => s + Number(p.amount), 0);
  const remaining = totalDeliveryFees - totalPayments;

  doc.setFontSize(13);
  doc.setTextColor(0, 0, 0);
  doc.setFillColor(240, 240, 240);
  doc.rect(margin, yPos - 5, pageWidth - 2 * margin, 46, "F");
  doc.text(`عدد الفواتير: ${invoices.length}`, pageWidth - margin - 10, yPos + 4, { align: "right" });
  doc.text(`إجمالي قيمة الفواتير: ${formatNumber(totalInvoices)}`, pageWidth - margin - 10, yPos + 14, { align: "right" });
  doc.text(`إجمالي رسوم التوصيل: ${formatNumber(totalDeliveryFees)}`, pageWidth - margin - 10, yPos + 24, { align: "right" });
  doc.text(`المسدد للمندوب: ${formatNumber(totalPayments)}`, pageWidth - margin - 10, yPos + 34, { align: "right" });
  yPos += 50;

  doc.setFontSize(14);
  doc.text(`المتبقي للمندوب: ${formatNumber(remaining)}`, pageWidth - margin, yPos, { align: "right" });
  yPos += 10;

  // Invoices table
  doc.setFontSize(15);
  doc.text("تفاصيل الفواتير", pageWidth - margin, yPos, { align: "right" });
  yPos += 8;

  const invoiceRows = invoices.map((inv, i) => [
    formatNumber(Number(inv.delivery_fee || 0)),
    formatNumber(Number(inv.total_amount)),
    inv.customer_name || "-",
    toEnglishDigits(new Date(inv.created_at).toLocaleDateString("ar-EG")),
    toEnglishDigits(inv.invoice_number),
    (i + 1).toString(),
  ]);

  autoTable(doc, {
    startY: yPos,
    head: [["رسوم التوصيل", "قيمة الفاتورة", "العميل", "التاريخ", "رقم الفاتورة", "#"]],
    body: invoiceRows,
    theme: "grid",
    headStyles: { fillColor: [0, 0, 0], textColor: [255, 255, 255], fontSize: 12, halign: "center", font: fontName, fontStyle: "bold", cellPadding: 3 },
    bodyStyles: { fontSize: 12, halign: "center", font: fontName, fontStyle: "bold", textColor: [0, 0, 0], cellPadding: 3 },
    styles: { font: fontName, fontStyle: "bold", lineColor: [0, 0, 0] },
    margin: { left: margin, right: margin },
  });

  yPos = (doc as any).lastAutoTable.finalY + 12;

  // Payments table
  if (payments.length > 0) {
    if (yPos > 240) { doc.addPage(); yPos = 20; }
    doc.setFontSize(15);
    doc.setTextColor(0, 0, 0);
    doc.text("الدفعات المسجلة", pageWidth - margin, yPos, { align: "right" });
    yPos += 8;

    const paymentRows = payments.map((p, i) => [
      p.notes || "-",
      formatNumber(Number(p.amount)),
      toEnglishDigits(new Date(p.payment_date).toLocaleDateString("ar-EG")),
      (i + 1).toString(),
    ]);

    autoTable(doc, {
      startY: yPos,
      head: [["ملاحظات", "المبلغ", "التاريخ", "#"]],
      body: paymentRows,
      theme: "grid",
      headStyles: { fillColor: [0, 0, 0], textColor: [255, 255, 255], fontSize: 12, halign: "center", font: fontName, fontStyle: "bold", cellPadding: 3 },
      bodyStyles: { fontSize: 12, halign: "center", font: fontName, fontStyle: "bold", textColor: [0, 0, 0], cellPadding: 3 },
      styles: { font: fontName, fontStyle: "bold", lineColor: [0, 0, 0] },
      margin: { left: margin, right: margin },
    });
  }

  return doc;
};

export const printCourierInvoicePDF = async (
  courierName: string,
  courierPhone: string | null,
  invoices: Array<{
    invoice_number: string;
    total_amount: number;
    delivery_fee: number;
    created_at: string;
    customer_name: string | null;
  }>,
  payments: Array<{
    amount: number;
    payment_date: string;
    notes: string | null;
  }>
) => {
  try {
    const doc = await generateCourierInvoicePDF(courierName, courierPhone, invoices, payments);
    doc.save(`فاتورة-مندوب-${courierName}.pdf`);
  } catch (error) {
    console.error("Error printing courier invoice:", error);
  }
};

// Single delivery order receipt (80mm thermal)
export const generateDeliveryOrderPDF = async (order: {
  id: string;
  from_location: string;
  to_location: string;
  order_cost: number;
  delivery_fee: number;
  status: string;
  notes: string | null;
  created_at: string;
  courier_name?: string | null;
  courier_phone?: string | null;
}) => {
  const baseHeight = 130;
  const notesLines = order.notes ? Math.ceil(order.notes.length / 25) : 0;
  const totalHeight = baseHeight + notesLines * 5 + 30;

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: [RECEIPT_WIDTH, totalHeight],
  });

  let fontName = "helvetica";
  try {
    fontName = await loadArabicFont(doc);
  } catch {}

  doc.setLanguage("ar");
  const centerX = RECEIPT_WIDTH / 2;
  const rightX = RECEIPT_WIDTH - RECEIPT_MARGIN;
  let yPos = 6;

  // Logo
  try {
    const logoBase64 = await loadImageAsBase64("/logo.png");
    const logoSize = 18;
    doc.addImage(logoBase64, "PNG", centerX - logoSize / 2, yPos, logoSize, logoSize);
    yPos += logoSize + 2;
  } catch {}

  doc.setFontSize(16);
  doc.setTextColor(0, 0, 0);
  doc.text("بالهنا والشفا", centerX, yPos, { align: "center" });
  yPos += 6;

  doc.setFontSize(10);
  doc.text(PHONE_NUMBER, centerX, yPos, { align: "center" });
  yPos += 6;

  doc.setDrawColor(0, 0, 0);
  doc.setLineDashPattern([1, 1], 0);
  doc.line(RECEIPT_MARGIN, yPos, RECEIPT_WIDTH - RECEIPT_MARGIN, yPos);
  yPos += 5;

  doc.setFontSize(13);
  doc.text("إيصال طلب توصيل", centerX, yPos, { align: "center" });
  yPos += 7;

  doc.setFontSize(10);
  doc.text(`رقم الطلب: ${toEnglishDigits(order.id.slice(0, 8))}`, rightX, yPos, { align: "right" });
  yPos += 5;
  doc.text(`التاريخ: ${toEnglishDigits(new Date(order.created_at).toLocaleDateString("en-GB"))}`, rightX, yPos, { align: "right" });
  yPos += 5;

  if (order.courier_name) {
    doc.text(`المندوب: ${order.courier_name}`, rightX, yPos, { align: "right" });
    yPos += 5;
  }
  if (order.courier_phone) {
    doc.text(`هاتف: ${toEnglishDigits(order.courier_phone)}`, rightX, yPos, { align: "right" });
    yPos += 5;
  }

  doc.setLineDashPattern([], 0);
  doc.line(RECEIPT_MARGIN, yPos, RECEIPT_WIDTH - RECEIPT_MARGIN, yPos);
  yPos += 4;

  doc.text("من:", rightX, yPos, { align: "right" });
  yPos += 4;
  const fromLines = doc.splitTextToSize(order.from_location, PRINTABLE_WIDTH - 2);
  for (const line of fromLines) {
    doc.text(line, rightX, yPos, { align: "right" });
    yPos += 4;
  }
  yPos += 1;

  doc.text("إلى:", rightX, yPos, { align: "right" });
  yPos += 4;
  const toLines = doc.splitTextToSize(order.to_location, PRINTABLE_WIDTH - 2);
  for (const line of toLines) {
    doc.text(line, rightX, yPos, { align: "right" });
    yPos += 4;
  }
  yPos += 2;

  doc.setLineDashPattern([1, 1], 0);
  doc.line(RECEIPT_MARGIN, yPos, RECEIPT_WIDTH - RECEIPT_MARGIN, yPos);
  yPos += 5;

  doc.setFontSize(11);
  doc.text(`تكلفة الأوردر: ${formatNumber(Number(order.order_cost))}`, rightX, yPos, { align: "right" });
  yPos += 6;
  doc.text(`رسوم التوصيل: ${formatNumber(Number(order.delivery_fee))}`, rightX, yPos, { align: "right" });
  yPos += 6;

  doc.setFontSize(12);
  const total = Number(order.order_cost) + Number(order.delivery_fee);
  doc.text(`الإجمالي: ${formatNumber(total)}`, rightX, yPos, { align: "right" });
  yPos += 7;

  if (order.notes) {
    doc.setFontSize(9);
    doc.text("ملاحظات:", rightX, yPos, { align: "right" });
    yPos += 4;
    const noteLines = doc.splitTextToSize(order.notes, PRINTABLE_WIDTH - 2);
    for (const line of noteLines) {
      doc.text(line, rightX, yPos, { align: "right" });
      yPos += 4;
    }
  }

  yPos += 3;
  doc.setLineDashPattern([1, 1], 0);
  doc.line(RECEIPT_MARGIN, yPos, RECEIPT_WIDTH - RECEIPT_MARGIN, yPos);
  yPos += 5;

  doc.setFontSize(10);
  doc.text("بالهنا والشفا", centerX, yPos, { align: "center" });

  return doc;
};

export const printDeliveryOrderPDF = async (order: Parameters<typeof generateDeliveryOrderPDF>[0]) => {
  try {
    const doc = await generateDeliveryOrderPDF(order);
    doc.save(`طلب-توصيل-${order.id.slice(0, 8)}.pdf`);
  } catch (error) {
    console.error("Error printing delivery order:", error);
  }
};

// Generate supplier report PDF with all invoices
export const generateSupplierReportPDF = async (
  supplierName: string,
  invoices: Array<{
    invoice_number: string;
    total_amount: number;
    paid_amount: number;
    remaining_amount: number;
    created_at: string;
    payment_method?: string | null;
  }>,
  payments: Array<{
    amount: number;
    payment_date: string;
    notes: string | null;
    payment_method?: string;
  }>
) => {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

  let fontName = "helvetica";
  try {
    fontName = await loadArabicFont(doc);
  } catch {}

  doc.setLanguage("ar");
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 20;
  let yPos = 20;

  doc.setFontSize(24);
  doc.setTextColor(0, 0, 0);
  doc.text("بالهنا والشفا", pageWidth / 2, yPos, { align: "center" });
  yPos += 11;

  doc.setFontSize(18);
  doc.text(`كشف حساب المورد: ${supplierName}`, pageWidth / 2, yPos, { align: "center" });
  yPos += 10;

  doc.setFontSize(12);
  doc.setTextColor(80, 80, 80);
  doc.text(`تاريخ التقرير: ${new Date().toLocaleDateString("en-GB")}`, pageWidth - margin, yPos, { align: "right" });
  yPos += 10;

  // Summary
  const totalInvoices = invoices.reduce((s, i) => s + Number(i.total_amount), 0);
  const totalPaid = invoices.reduce((s, i) => s + Number(i.paid_amount), 0);
  const totalPayments = payments.reduce((s, p) => s + Number(p.amount), 0);

  doc.setFontSize(13);
  doc.setTextColor(0, 0, 0);
  doc.setFillColor(240, 240, 240);
  doc.rect(margin, yPos - 5, pageWidth - 2 * margin, 36, "F");
  doc.text(`إجمالي المشتريات: ${formatNumber(totalInvoices)}`, pageWidth - margin - 10, yPos + 4, { align: "right" });
  doc.text(`المدفوع من الفواتير: ${formatNumber(totalPaid)}`, pageWidth - margin - 10, yPos + 14, { align: "right" });
  doc.text(`الدفعات المسجلة: ${formatNumber(totalPayments)}`, pageWidth - margin - 10, yPos + 24, { align: "right" });
  yPos += 42;

  // Invoices table
  doc.setFontSize(15);
  doc.text("الفواتير", pageWidth - margin, yPos, { align: "right" });
  yPos += 8;

  const invoiceRows = invoices.map((inv, i) => [
    Number(inv.remaining_amount) === 0 ? "مدفوعة" : "غير مكتملة",
    formatNumber(Number(inv.remaining_amount)),
    formatNumber(Number(inv.paid_amount)),
    formatNumber(Number(inv.total_amount)),
    toEnglishDigits(new Date(inv.created_at).toLocaleDateString("ar-EG")),
    toEnglishDigits(inv.invoice_number),
    (i + 1).toString(),
  ]);

  autoTable(doc, {
    startY: yPos,
    head: [["الحالة", "المتبقي", "المدفوع", "الإجمالي", "التاريخ", "رقم الفاتورة", "#"]],
    body: invoiceRows,
    theme: "grid",
    headStyles: { fillColor: [0, 0, 0], textColor: [255, 255, 255], fontSize: 12, halign: "center", font: fontName, fontStyle: "bold", cellPadding: 3 },
    bodyStyles: { fontSize: 12, halign: "center", font: fontName, fontStyle: "bold", textColor: [0, 0, 0], cellPadding: 3 },
    styles: { font: fontName, fontStyle: "bold", lineColor: [0, 0, 0] },
    margin: { left: margin, right: margin },
  });

  yPos = (doc as any).lastAutoTable.finalY + 15;

  // Payments table
  if (payments.length > 0) {
    if (yPos > 240) { doc.addPage(); yPos = 20; }
    doc.setFontSize(15);
    doc.setTextColor(0, 0, 0);
    doc.text("الدفعات المسجلة", pageWidth - margin, yPos, { align: "right" });
    yPos += 8;

    const paymentRows = payments.map((p, i) => [
      p.notes || "-",
      formatNumber(Number(p.amount)),
      toEnglishDigits(new Date(p.payment_date).toLocaleDateString("ar-EG")),
      (i + 1).toString(),
    ]);

    autoTable(doc, {
      startY: yPos,
      head: [["ملاحظات", "المبلغ", "التاريخ", "#"]],
      body: paymentRows,
      theme: "grid",
      headStyles: { fillColor: [0, 0, 0], textColor: [255, 255, 255], fontSize: 12, halign: "center", font: fontName, fontStyle: "bold", cellPadding: 3 },
      bodyStyles: { fontSize: 12, halign: "center", font: fontName, fontStyle: "bold", textColor: [0, 0, 0], cellPadding: 3 },
      styles: { font: fontName, fontStyle: "bold", lineColor: [0, 0, 0] },
      margin: { left: margin, right: margin },
    });
  }

  return doc;
};
