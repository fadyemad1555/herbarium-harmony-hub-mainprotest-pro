import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Users, Plus, Edit, Trash2, Phone, MapPin, CreditCard, Search, Printer, Download } from "lucide-react";
import { FileText } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Database } from "@/integrations/supabase/types";
import { generateSupplierReportPDF } from "@/components/invoice/InvoicePDF";

type Supplier = Database["public"]["Tables"]["suppliers"]["Row"];

interface SupplierInvoice {
  id: string;
  invoice_number: string;
  total_amount: number;
  paid_amount: number;
  remaining_amount: number;
  created_at: string;
  payment_method: string | null;
}

interface Payment {
  id: string;
  amount: number;
  payment_date: string;
  notes: string | null;
  payment_method: string;
  created_at: string;
}

const paymentMethodLabels: Record<string, string> = {
  cash: "كاش",
  vodafone_cash: "فودافون كاش",
  instapay: "انستا باي",
  visa: "فيزا",
};

export default function Suppliers() {
  const { isAdmin } = useAuth();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [filteredSuppliers, setFilteredSuppliers] = useState<Supplier[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [supplierInvoices, setSupplierInvoices] = useState<SupplierInvoice[]>([]);
  const [supplierPayments, setSupplierPayments] = useState<Payment[]>([]);
  const [isStatementOpen, setIsStatementOpen] = useState(false);
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentNotes, setPaymentNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cash");

  // Form state
  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    product_types: "",
    address: "",
    notes: "",
  });

  useEffect(() => {
    fetchSuppliers();
  }, []);

  useEffect(() => {
    if (searchTerm) {
      const filtered = suppliers.filter(
        (s) =>
          s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (s.phone && s.phone.includes(searchTerm)) ||
          (s.product_types && s.product_types.toLowerCase().includes(searchTerm.toLowerCase()))
      );
      setFilteredSuppliers(filtered);
    } else {
      setFilteredSuppliers(suppliers);
    }
  }, [suppliers, searchTerm]);

  const fetchSuppliers = async () => {
    try {
      const { data, error } = await supabase
        .from("suppliers")
        .select("*")
        .order("name");

      if (error) throw error;
      setSuppliers(data || []);
    } catch (error) {
      console.error("Error fetching suppliers:", error);
      toast.error("فشل في تحميل الموردين");
    } finally {
      setIsLoading(false);
    }
  };

  const resetForm = () => {
    setFormData({ name: "", phone: "", product_types: "", address: "", notes: "" });
    setEditingSupplier(null);
  };

  const openEditDialog = (supplier: Supplier) => {
    setEditingSupplier(supplier);
    setFormData({
      name: supplier.name,
      phone: supplier.phone || "",
      product_types: supplier.product_types || "",
      address: supplier.address || "",
      notes: supplier.notes || "",
    });
    setIsDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) { toast.error("يرجى إدخال اسم المورد"); return; }

    try {
      if (editingSupplier) {
        const { error } = await supabase.from("suppliers").update(formData).eq("id", editingSupplier.id);
        if (error) throw error;
        toast.success("تم تحديث المورد بنجاح");
      } else {
        const { error } = await supabase.from("suppliers").insert(formData);
        if (error) throw error;
        toast.success("تم إضافة المورد بنجاح");
      }
      setIsDialogOpen(false);
      resetForm();
      fetchSuppliers();
    } catch (error) {
      console.error("Error saving supplier:", error);
      toast.error("فشل في حفظ المورد");
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("هل أنت متأكد من حذف هذا المورد؟")) return;
    try {
      const { error } = await supabase.from("suppliers").delete().eq("id", id);
      if (error) throw error;
      toast.success("تم حذف المورد بنجاح");
      fetchSuppliers();
    } catch (error) {
      console.error("Error deleting supplier:", error);
      toast.error("فشل في حذف المورد");
    }
  };

  const viewSupplierStatement = async (supplier: Supplier) => {
    setSelectedSupplier(supplier);
    setIsStatementOpen(true);

    try {
      const [invoicesRes, paymentsRes] = await Promise.all([
        supabase
          .from("purchase_invoices")
          .select("id, invoice_number, total_amount, paid_amount, remaining_amount, created_at, payment_method")
          .eq("supplier_id", supplier.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("payments")
          .select("id, amount, payment_date, notes, created_at")
          .eq("reference_id", supplier.id)
          .eq("payment_type", "supplier")
          .order("created_at", { ascending: false }),
      ]);

      if (invoicesRes.error) throw invoicesRes.error;
      if (paymentsRes.error) throw paymentsRes.error;

      setSupplierInvoices(invoicesRes.data || []);
      setSupplierPayments((paymentsRes.data || []).map((p: any) => ({ ...p, payment_method: "cash" })));
    } catch (error) {
      console.error("Error fetching supplier data:", error);
      toast.error("فشل في تحميل بيانات المورد");
    }
  };

  const openPaymentDialog = (supplier: Supplier) => {
    setSelectedSupplier(supplier);
    setPaymentAmount("");
    setPaymentNotes("");
    setPaymentMethod("cash");
    setIsPaymentOpen(true);
  };

  const handlePayment = async () => {
    if (!selectedSupplier || !paymentAmount) { toast.error("يرجى إدخال المبلغ"); return; }

    try {
      const { error } = await supabase.from("payments").insert({
        payment_type: "supplier",
        reference_id: selectedSupplier.id,
        amount: parseFloat(paymentAmount),
        notes: paymentNotes || `دفعة للمورد: ${selectedSupplier.name} - ${paymentMethodLabels[paymentMethod]}`,
      });

      if (error) throw error;
      toast.success("تم تسجيل الدفعة بنجاح");
      setIsPaymentOpen(false);
      setPaymentAmount("");
      setPaymentNotes("");
    } catch (error) {
      console.error("Error saving payment:", error);
      toast.error("فشل في تسجيل الدفعة");
    }
  };

  const handlePrintReport = async () => {
    if (!selectedSupplier) return;
    try {
      const doc = await generateSupplierReportPDF(
        selectedSupplier.name,
        supplierInvoices,
        supplierPayments
      );
      
      const pdfBlob = doc.output("blob");
      const pdfUrl = URL.createObjectURL(pdfBlob);
      const iframe = document.createElement("iframe");
      iframe.style.position = "fixed";
      iframe.style.top = "-10000px";
      iframe.src = pdfUrl;
      document.body.appendChild(iframe);
      iframe.onload = () => {
        setTimeout(() => {
          try { iframe.contentWindow?.print(); } catch { window.open(pdfUrl, "_blank"); }
          setTimeout(() => { document.body.removeChild(iframe); URL.revokeObjectURL(pdfUrl); }, 5000);
        }, 500);
      };
    } catch (error) {
      console.error("Error printing report:", error);
      toast.error("فشل في طباعة التقرير");
    }
  };

  const handleDownloadReport = async () => {
    if (!selectedSupplier) return;
    try {
      const doc = await generateSupplierReportPDF(
        selectedSupplier.name,
        supplierInvoices,
        supplierPayments
      );
      doc.save(`كشف-حساب-${selectedSupplier.name}.pdf`);
    } catch (error) {
      console.error("Error downloading report:", error);
      toast.error("فشل في تحميل التقرير");
    }
  };

  const totalInvoices = supplierInvoices.reduce((sum, inv) => sum + Number(inv.total_amount), 0);
  const totalPaidInvoices = supplierInvoices.reduce((sum, inv) => sum + Number(inv.paid_amount), 0);
  const totalPayments = supplierPayments.reduce((sum, p) => sum + Number(p.amount), 0);
  const totalRemaining = totalInvoices - totalPaidInvoices - totalPayments;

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
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-foreground">الموردين</h1>
            <p className="text-muted-foreground mt-1">إدارة بيانات الموردين وحساباتهم</p>
          </div>
          <Dialog open={isDialogOpen} onOpenChange={(open) => { setIsDialogOpen(open); if (!open) resetForm(); }}>
            <DialogTrigger asChild>
              <Button><Plus className="h-4 w-4 ml-2" />إضافة مورد</Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>{editingSupplier ? "تعديل المورد" : "إضافة مورد جديد"}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="name">اسم المورد *</Label>
                  <Input id="name" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="أدخل اسم المورد" required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">رقم الهاتف</Label>
                  <Input id="phone" value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} placeholder="01xxxxxxxxx" dir="ltr" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="product_types">نوع المنتجات</Label>
                  <Input id="product_types" value={formData.product_types} onChange={(e) => setFormData({ ...formData, product_types: e.target.value })} placeholder="أعشاب، توابل، زيوت..." />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="address">العنوان</Label>
                  <Input id="address" value={formData.address} onChange={(e) => setFormData({ ...formData, address: e.target.value })} placeholder="العنوان" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="notes">ملاحظات</Label>
                  <Textarea id="notes" value={formData.notes} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} placeholder="ملاحظات إضافية..." />
                </div>
                <div className="flex gap-2 pt-4">
                  <Button type="submit" className="flex-1">{editingSupplier ? "تحديث" : "إضافة"}</Button>
                  <Button type="button" variant="outline" onClick={() => { setIsDialogOpen(false); resetForm(); }}>إلغاء</Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {/* Search */}
        <Card className="shadow-card">
          <CardContent className="pt-6">
            <div className="relative">
              <Search className="absolute right-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input placeholder="البحث بالاسم أو الهاتف أو نوع المنتجات..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pr-10" />
            </div>
          </CardContent>
        </Card>

        {/* Suppliers Table */}
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              قائمة الموردين ({filteredSuppliers.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="text-center py-8 text-muted-foreground">جاري التحميل...</div>
            ) : filteredSuppliers.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                {suppliers.length === 0 ? "لا يوجد موردين بعد. أضف مورد جديد للبدء." : "لا توجد نتائج للبحث"}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>الاسم</TableHead>
                      <TableHead>الهاتف</TableHead>
                      <TableHead>نوع المنتجات</TableHead>
                      <TableHead>العنوان</TableHead>
                      <TableHead>الإجراءات</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredSuppliers.map((supplier) => (
                      <TableRow key={supplier.id}>
                        <TableCell className="font-medium">{supplier.name}</TableCell>
                        <TableCell>
                          {supplier.phone && (
                            <span className="flex items-center gap-1">
                              <Phone className="h-3 w-3" />{supplier.phone}
                            </span>
                          )}
                        </TableCell>
                        <TableCell>{supplier.product_types}</TableCell>
                        <TableCell>
                          {supplier.address && (
                            <span className="flex items-center gap-1">
                              <MapPin className="h-3 w-3" />{supplier.address}
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-2">
                            <Button variant="ghost" size="icon" onClick={() => viewSupplierStatement(supplier)} title="كشف حساب">
                              <FileText className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => openPaymentDialog(supplier)} title="تسجيل دفعة" className="text-primary">
                              <CreditCard className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => openEditDialog(supplier)}>
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" className="text-destructive" onClick={() => handleDelete(supplier.id)}>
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

        {/* Supplier Statement Dialog */}
        <Dialog open={isStatementOpen} onOpenChange={setIsStatementOpen}>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>كشف حساب المورد: {selectedSupplier?.name}</DialogTitle>
            </DialogHeader>
            {selectedSupplier && (
              <div className="space-y-4">
                {/* Summary Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <Card>
                    <CardContent className="pt-4">
                      <p className="text-xs text-muted-foreground">إجمالي المشتريات</p>
                      <p className="text-lg font-bold">{totalInvoices.toLocaleString("en-US")}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-4">
                      <p className="text-xs text-muted-foreground">مدفوع من الفواتير</p>
                      <p className="text-lg font-bold text-success">{totalPaidInvoices.toLocaleString("en-US")}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-4">
                      <p className="text-xs text-muted-foreground">الدفعات المسجلة</p>
                      <p className="text-lg font-bold text-primary">{totalPayments.toLocaleString("en-US")}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-4">
                      <p className="text-xs text-muted-foreground">المتبقي</p>
                      <p className="text-lg font-bold text-destructive">{Math.max(0, totalRemaining).toLocaleString("en-US")}</p>
                    </CardContent>
                  </Card>
                </div>

                {/* Invoices */}
                <div>
                  <h3 className="font-bold mb-2">الفواتير</h3>
                  {supplierInvoices.length === 0 ? (
                    <p className="text-center text-muted-foreground py-4">لا توجد فواتير لهذا المورد</p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>رقم الفاتورة</TableHead>
                          <TableHead>التاريخ</TableHead>
                          <TableHead>الإجمالي</TableHead>
                          <TableHead>المدفوع</TableHead>
                          <TableHead>المتبقي</TableHead>
                          <TableHead>طريقة الدفع</TableHead>
                          <TableHead>الحالة</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {supplierInvoices.map((inv) => (
                          <TableRow key={inv.id}>
                            <TableCell className="font-mono text-sm">{inv.invoice_number}</TableCell>
                            <TableCell>{new Date(inv.created_at).toLocaleDateString("en-GB")}</TableCell>
                            <TableCell>{Number(inv.total_amount).toLocaleString("en-US")}</TableCell>
                            <TableCell>{Number(inv.paid_amount).toLocaleString("en-US")}</TableCell>
                            <TableCell>{Number(inv.remaining_amount).toLocaleString("en-US")}</TableCell>
                            <TableCell>{paymentMethodLabels[inv.payment_method || "cash"] || "كاش"}</TableCell>
                            <TableCell>
                              {Number(inv.remaining_amount) === 0 ? (
                                <Badge className="bg-success">مدفوعة</Badge>
                              ) : (
                                <Badge variant="destructive">غير مكتملة</Badge>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </div>

                {/* Payments */}
                {supplierPayments.length > 0 && (
                  <div>
                    <h3 className="font-bold mb-2">الدفعات المسجلة</h3>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>التاريخ</TableHead>
                          <TableHead>المبلغ</TableHead>
                          <TableHead>ملاحظات</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {supplierPayments.map((p) => (
                          <TableRow key={p.id}>
                            <TableCell>{new Date(p.payment_date).toLocaleDateString("en-GB")}</TableCell>
                            <TableCell className="font-bold text-primary">{Number(p.amount).toLocaleString("en-US")}</TableCell>
                            <TableCell>{p.notes || "-"}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}

                {/* Print / Download buttons */}
                <div className="flex gap-2 pt-2">
                  <Button className="flex-1" onClick={handlePrintReport}>
                    <Printer className="h-4 w-4 ml-2" />
                    طباعة التقرير
                  </Button>
                  <Button variant="outline" onClick={handleDownloadReport}>
                    <Download className="h-4 w-4 ml-2" />
                    تحميل PDF
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* Payment Dialog */}
        <Dialog open={isPaymentOpen} onOpenChange={setIsPaymentOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>تسجيل دفعة للمورد: {selectedSupplier?.name}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>المبلغ *</Label>
                <Input type="number" value={paymentAmount} onChange={(e) => setPaymentAmount(e.target.value)} placeholder="0.00" min="0" step="0.01" />
              </div>
              <div className="space-y-2">
                <Label>طريقة الدفع</Label>
                <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cash">كاش</SelectItem>
                    <SelectItem value="vodafone_cash">فودافون كاش</SelectItem>
                    <SelectItem value="instapay">انستا باي</SelectItem>
                    <SelectItem value="visa">فيزا</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>ملاحظات</Label>
                <Textarea value={paymentNotes} onChange={(e) => setPaymentNotes(e.target.value)} placeholder="ملاحظات إضافية..." />
              </div>
              <Button className="w-full" onClick={handlePayment} disabled={!paymentAmount}>
                تسجيل الدفعة
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </AppLayout>
  );
}