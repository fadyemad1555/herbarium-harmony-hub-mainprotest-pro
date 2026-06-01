import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FileText, Eye, Printer, Trash2, Edit, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { printInvoicePDF, getInvoicePDFUrl } from "@/components/invoice/InvoicePDF";
import { InvoicePreviewDialog } from "@/components/invoice/InvoicePreviewDialog";

interface PurchaseInvoice {
  id: string;
  invoice_number: string;
  total_amount: number;
  paid_amount: number;
  remaining_amount: number;
  notes: string | null;
  created_at: string;
  suppliers: {
    name: string;
  } | null;
}

interface InvoiceItem {
  id: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  products: {
    name: string;
    unit: string;
  } | null;
}

const unitLabels: Record<string, string> = {
  kg: "كيلو",
  gram: "جرام",
  liter: "لتر",
  piece: "قطعة",
};

export default function PurchaseInvoices() {
  const { isAdmin } = useAuth();
  const [invoices, setInvoices] = useState<PurchaseInvoice[]>([]);
  const [filteredInvoices, setFilteredInvoices] = useState<PurchaseInvoice[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedInvoice, setSelectedInvoice] = useState<PurchaseInvoice | null>(null);
  const [invoiceItems, setInvoiceItems] = useState<InvoiceItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [invoiceToDelete, setInvoiceToDelete] = useState<PurchaseInvoice | null>(null);
  
  // Edit form state
  const [editPaidAmount, setEditPaidAmount] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  // PDF Preview state
  const [isPdfPreviewOpen, setIsPdfPreviewOpen] = useState(false);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [pdfInvoiceData, setPdfInvoiceData] = useState<any>(null);

  useEffect(() => {
    fetchInvoices();
  }, []);

  useEffect(() => {
    if (searchTerm) {
      const filtered = invoices.filter(
        (inv) =>
          inv.invoice_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (inv.suppliers?.name && inv.suppliers.name.toLowerCase().includes(searchTerm.toLowerCase()))
      );
      setFilteredInvoices(filtered);
    } else {
      setFilteredInvoices(invoices);
    }
  }, [invoices, searchTerm]);

  const fetchInvoices = async () => {
    try {
      const { data, error } = await supabase
        .from("purchase_invoices")
        .select(`
          *,
          suppliers (name)
        `)
        .order("created_at", { ascending: false });

      if (error) throw error;
      setInvoices(data as PurchaseInvoice[] || []);
    } catch (error) {
      console.error("Error fetching invoices:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const viewInvoice = async (invoice: PurchaseInvoice) => {
    setSelectedInvoice(invoice);
    setIsDialogOpen(true);

    try {
      const { data, error } = await supabase
        .from("purchase_invoice_items")
        .select(`
          id,
          quantity,
          unit_price,
          total_price,
          products (name, unit)
        `)
        .eq("invoice_id", invoice.id);

      if (error) throw error;
      setInvoiceItems(data as InvoiceItem[] || []);
    } catch (error) {
      console.error("Error fetching invoice items:", error);
    }
  };

  const openEditDialog = (invoice: PurchaseInvoice) => {
    setSelectedInvoice(invoice);
    setEditPaidAmount(invoice.paid_amount.toString());
    setEditNotes(invoice.notes || "");
    setIsEditDialogOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!selectedInvoice) return;

    setIsSaving(true);
    try {
      const paidAmount = parseFloat(editPaidAmount) || 0;
      const remainingAmount = Number(selectedInvoice.total_amount) - paidAmount;

      const { error } = await supabase
        .from("purchase_invoices")
        .update({
          paid_amount: paidAmount,
          remaining_amount: remainingAmount > 0 ? remainingAmount : 0,
          notes: editNotes || null,
        })
        .eq("id", selectedInvoice.id);

      if (error) throw error;

      toast.success("تم تحديث الفاتورة بنجاح");
      setIsEditDialogOpen(false);
      fetchInvoices();
    } catch (error) {
      console.error("Error updating invoice:", error);
      toast.error("فشل في تحديث الفاتورة");
    } finally {
      setIsSaving(false);
    }
  };

  const confirmDelete = (invoice: PurchaseInvoice) => {
    setInvoiceToDelete(invoice);
    setIsDeleteDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!invoiceToDelete) return;

    try {
      // First delete invoice items
      const { error: itemsError } = await supabase
        .from("purchase_invoice_items")
        .delete()
        .eq("invoice_id", invoiceToDelete.id);

      if (itemsError) throw itemsError;

      // Then delete the invoice
      const { error } = await supabase
        .from("purchase_invoices")
        .delete()
        .eq("id", invoiceToDelete.id);

      if (error) throw error;

      toast.success("تم حذف الفاتورة بنجاح");
      setIsDeleteDialogOpen(false);
      fetchInvoices();
    } catch (error) {
      console.error("Error deleting invoice:", error);
      toast.error("فشل في حذف الفاتورة");
    }
  };

  const handlePrint = async (invoice: PurchaseInvoice) => {
    try {
      const { data: items, error } = await supabase
        .from("purchase_invoice_items")
        .select(`
          quantity,
          unit_price,
          total_price,
          products (name, unit)
        `)
        .eq("invoice_id", invoice.id);

      if (error) throw error;

      const invoiceData = {
        invoiceNumber: invoice.invoice_number,
        date: new Date(invoice.created_at).toLocaleDateString("en-GB"),
        items: (items || []).map((item: any) => ({
          name: item.products?.name || "غير معروف",
          quantity: item.quantity,
          unitPrice: item.unit_price,
          total: item.total_price,
          unit: item.products?.unit,
        })),
        totalAmount: Number(invoice.total_amount),
        paidAmount: Number(invoice.paid_amount),
        remainingAmount: Number(invoice.remaining_amount),
        type: "purchase" as const,
        supplierName: invoice.suppliers?.name,
      };

      setPdfInvoiceData(invoiceData);
      setPdfPreviewUrl(null);
      setIsPdfPreviewOpen(true);

      const url = await getInvoicePDFUrl(invoiceData);
      setPdfPreviewUrl(url);
    } catch (error) {
      console.error("Error printing invoice:", error);
      toast.error("فشل في طباعة الفاتورة");
    }
  };

  if (!isAdmin) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center h-96">
          <p className="text-muted-foreground">ليس لديك صلاحية الوصول لهذه الصفحة</p>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-foreground">فواتير المشتريات</h1>
            <p className="text-muted-foreground mt-1">
              عرض وإدارة جميع فواتير المشتريات
            </p>
          </div>
          <Button asChild>
            <Link to="/purchases/new">
              <Plus className="h-4 w-4 ml-2" />
              فاتورة جديدة
            </Link>
          </Button>
        </div>

        {/* Search */}
        <Card className="shadow-card">
          <CardContent className="pt-6">
            <div className="relative">
              <Search className="absolute right-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="البحث برقم الفاتورة أو اسم المورد..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pr-10"
              />
            </div>
          </CardContent>
        </Card>

        {/* Invoices Table */}
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              سجل فواتير المشتريات ({filteredInvoices.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="text-center py-8 text-muted-foreground">
                جاري التحميل...
              </div>
            ) : filteredInvoices.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                {invoices.length === 0 ? "لا توجد فواتير بعد" : "لا توجد نتائج للبحث"}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>رقم الفاتورة</TableHead>
                      <TableHead>المورد</TableHead>
                      <TableHead>التاريخ</TableHead>
                      <TableHead>الإجمالي</TableHead>
                      <TableHead>المدفوع</TableHead>
                      <TableHead>المتبقي</TableHead>
                      <TableHead>الحالة</TableHead>
                      <TableHead>الإجراءات</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredInvoices.map((invoice) => (
                      <TableRow key={invoice.id}>
                        <TableCell className="font-mono text-sm">
                          {invoice.invoice_number}
                        </TableCell>
                        <TableCell>{invoice.suppliers?.name || "-"}</TableCell>
                        <TableCell>
                          {new Date(invoice.created_at).toLocaleDateString("en-GB")}
                        </TableCell>
                        <TableCell className="font-medium">
                          {Number(invoice.total_amount).toLocaleString("en-US")}
                        </TableCell>
                        <TableCell>
                          {Number(invoice.paid_amount).toLocaleString("en-US")}
                        </TableCell>
                        <TableCell>
                          {Number(invoice.remaining_amount).toLocaleString("en-US")}
                        </TableCell>
                        <TableCell>
                          {Number(invoice.remaining_amount) === 0 ? (
                            <Badge className="bg-success">مدفوعة</Badge>
                          ) : (
                            <Badge variant="destructive">غير مكتملة</Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => viewInvoice(invoice)}
                              title="عرض"
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handlePrint(invoice)}
                              title="طباعة PDF"
                            >
                              <Printer className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openEditDialog(invoice)}
                              title="تعديل"
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="text-destructive"
                              onClick={() => confirmDelete(invoice)}
                              title="حذف"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Invoice Details Dialog */}
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>
                تفاصيل الفاتورة #{selectedInvoice?.invoice_number}
              </DialogTitle>
            </DialogHeader>
            {selectedInvoice && (
              <div className="space-y-4">
                <div className="text-sm text-muted-foreground space-y-1">
                  <p>التاريخ: {new Date(selectedInvoice.created_at).toLocaleDateString("en-GB")}</p>
                  <p>المورد: {selectedInvoice.suppliers?.name || "-"}</p>
                </div>

                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>المنتج</TableHead>
                      <TableHead>الكمية</TableHead>
                      <TableHead>السعر</TableHead>
                      <TableHead>الإجمالي</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {invoiceItems.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell>{item.products?.name || "غير معروف"}</TableCell>
                        <TableCell>
                          {item.quantity} {unitLabels[item.products?.unit || "piece"]}
                        </TableCell>
                        <TableCell>{Number(item.unit_price).toLocaleString("en-US")}</TableCell>
                        <TableCell>{Number(item.total_price).toLocaleString("en-US")}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>

                <div className="border-t pt-4 space-y-2">
                  <div className="flex justify-between">
                    <span>الإجمالي:</span>
                    <span className="font-bold">
                      {Number(selectedInvoice.total_amount).toLocaleString("en-US")}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>المدفوع:</span>
                    <span className="text-success">
                      {Number(selectedInvoice.paid_amount).toLocaleString("en-US")}
                    </span>
                  </div>
                  {Number(selectedInvoice.remaining_amount) > 0 && (
                    <div className="flex justify-between">
                      <span>المتبقي:</span>
                      <span className="text-destructive">
                        {Number(selectedInvoice.remaining_amount).toLocaleString("en-US")}
                      </span>
                    </div>
                  )}
                </div>

                <Button
                  className="w-full"
                  onClick={() => handlePrint(selectedInvoice)}
                >
                  <Printer className="h-4 w-4 ml-2" />
                  طباعة PDF
                </Button>
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* Edit Dialog */}
        <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>تعديل الفاتورة</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>المبلغ المدفوع</Label>
                <Input
                  type="number"
                  value={editPaidAmount}
                  onChange={(e) => setEditPaidAmount(e.target.value)}
                  placeholder="0.00"
                />
              </div>
              <div className="space-y-2">
                <Label>ملاحظات</Label>
                <Input
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="ملاحظات إضافية..."
                />
              </div>
              <Button
                onClick={handleSaveEdit}
                className="w-full"
                disabled={isSaving}
              >
                {isSaving ? "جاري الحفظ..." : "حفظ التغييرات"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Delete Confirmation Dialog */}
        <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>هل أنت متأكد؟</AlertDialogTitle>
              <AlertDialogDescription>
                سيتم حذف الفاتورة رقم {invoiceToDelete?.invoice_number} نهائياً. هذا الإجراء لا يمكن التراجع عنه.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>إلغاء</AlertDialogCancel>
              <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">
                حذف
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* PDF Preview Dialog */}
        <InvoicePreviewDialog
          open={isPdfPreviewOpen}
          onOpenChange={(open) => {
            setIsPdfPreviewOpen(open);
            if (!open && pdfPreviewUrl) {
              URL.revokeObjectURL(pdfPreviewUrl);
              setPdfPreviewUrl(null);
            }
          }}
          pdfUrl={pdfPreviewUrl}
          invoiceData={pdfInvoiceData}
          title="معاينة فاتورة المشتريات"
        />
      </div>
    </AppLayout>
  );
}
