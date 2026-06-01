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
import { Receipt, Eye, Printer, Trash2, Edit, MessageCircle, Search, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { printInvoicePDF, downloadInvoicePDF, getInvoicePDFUrl } from "@/components/invoice/InvoicePDF";
import { InvoicePreviewDialog } from "@/components/invoice/InvoicePreviewDialog";

interface SalesInvoice {
  id: string;
  invoice_number: string;
  total_amount: number;
  paid_amount: number;
  remaining_amount: number;
  notes: string | null;
  created_at: string;
  customer_name: string | null;
  customer_id: string | null;
  courier_id: string | null;
  delivery_address: string | null;
  delivery_fee: number | null;
  payment_method: string | null;
}

interface InvoiceItem {
  id: string;
  product_id: string | null;
  quantity: number;
  unit_price: number;
  total_price: number;
  products: {
    id: string;
    name: string;
    unit: string;
  } | null;
}

interface Product {
  id: string;
  name: string;
  unit: string;
  sale_price: number;
  quantity: number;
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

interface CustomerPhone {
  id: string;
  phone: string | null;
}

export default function Invoices() {
  const { isAdmin } = useAuth();
  const [invoices, setInvoices] = useState<SalesInvoice[]>([]);
  const [filteredInvoices, setFilteredInvoices] = useState<SalesInvoice[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedInvoice, setSelectedInvoice] = useState<SalesInvoice | null>(null);
  const [invoiceItems, setInvoiceItems] = useState<InvoiceItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [invoiceToDelete, setInvoiceToDelete] = useState<SalesInvoice | null>(null);

  // Products for editing
  const [products, setProducts] = useState<Product[]>([]);
  const [customerPhones, setCustomerPhones] = useState<CustomerPhone[]>([]);

  // Full edit form state
  const [editPaidAmount, setEditPaidAmount] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editCustomerName, setEditCustomerName] = useState("");
  const [editDeliveryAddress, setEditDeliveryAddress] = useState("");
  const [editDeliveryFee, setEditDeliveryFee] = useState("");
  const [editPaymentMethod, setEditPaymentMethod] = useState("");
  const [editItems, setEditItems] = useState<InvoiceItem[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  // PDF Preview state
  const [isPdfPreviewOpen, setIsPdfPreviewOpen] = useState(false);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [pdfInvoiceData, setPdfInvoiceData] = useState<any>(null);

  useEffect(() => {
    fetchInvoices();
    fetchProducts();
    fetchCustomerPhones();
  }, []);

  const fetchCustomerPhones = async () => {
    try {
      const { data, error } = await supabase
        .from("customers")
        .select("id, phone");
      if (error) throw error;
      setCustomerPhones(data || []);
    } catch (error) {
      console.error("Error fetching customer phones:", error);
    }
  };

  useEffect(() => {
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      // Find customer IDs that match by phone
      const matchingCustomerIds = customerPhones
        .filter((c) => c.phone && c.phone.includes(searchTerm))
        .map((c) => c.id);

      const filtered = invoices.filter(
        (inv) =>
          inv.invoice_number.toLowerCase().includes(term) ||
          (inv.customer_name && inv.customer_name.toLowerCase().includes(term)) ||
          (inv.customer_id && matchingCustomerIds.includes(inv.customer_id))
      );
      setFilteredInvoices(filtered);
    } else {
      setFilteredInvoices(invoices);
    }
  }, [invoices, searchTerm, customerPhones]);

  const fetchInvoices = async () => {
    try {
      const { data, error } = await supabase
        .from("sales_invoices")
        .select("*")
        .order("invoice_number", { ascending: true });

      if (error) throw error;
      setInvoices(data || []);
    } catch (error) {
      console.error("Error fetching invoices:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchProducts = async () => {
    try {
      const { data, error } = await supabase
        .from("products")
        .select("id, name, unit, sale_price, quantity")
        .order("name");

      if (error) throw error;
      setProducts(data || []);
    } catch (error) {
      console.error("Error fetching products:", error);
    }
  };

  const viewInvoice = async (invoice: SalesInvoice) => {
    setSelectedInvoice(invoice);
    setIsDialogOpen(true);

    try {
      const { data, error } = await supabase
        .from("sales_invoice_items")
        .select(`
          id,
          product_id,
          quantity,
          unit_price,
          total_price,
          products (id, name, unit)
        `)
        .eq("invoice_id", invoice.id);

      if (error) throw error;
      setInvoiceItems(data as InvoiceItem[] || []);
    } catch (error) {
      console.error("Error fetching invoice items:", error);
    }
  };

  const openEditDialog = async (invoice: SalesInvoice) => {
    setSelectedInvoice(invoice);
    setEditPaidAmount(invoice.paid_amount.toString());
    setEditNotes(invoice.notes || "");
    setEditCustomerName(invoice.customer_name || "");
    setEditDeliveryAddress(invoice.delivery_address || "");
    setEditDeliveryFee(invoice.delivery_fee?.toString() || "0");
    setEditPaymentMethod(invoice.payment_method || "cash");

    // Fetch invoice items for editing
    try {
      const { data, error } = await supabase
        .from("sales_invoice_items")
        .select(`
          id,
          product_id,
          quantity,
          unit_price,
          total_price,
          products (id, name, unit)
        `)
        .eq("invoice_id", invoice.id);

      if (error) throw error;
      setEditItems(data as InvoiceItem[] || []);
    } catch (error) {
      console.error("Error fetching invoice items:", error);
    }

    setIsEditDialogOpen(true);
  };

  const handleUpdateItem = (index: number, field: "quantity" | "unit_price", value: string) => {
    const updatedItems = [...editItems];
    const numValue = parseFloat(value) || 0;
    updatedItems[index] = {
      ...updatedItems[index],
      [field]: numValue,
      total_price: field === "quantity"
        ? numValue * updatedItems[index].unit_price
        : updatedItems[index].quantity * numValue,
    };
    setEditItems(updatedItems);
  };

  const handleRemoveItem = (index: number) => {
    setEditItems(editItems.filter((_, i) => i !== index));
  };

  const handleAddItem = () => {
    const newItem: InvoiceItem = {
      id: `new-${Date.now()}`,
      product_id: null,
      quantity: 1,
      unit_price: 0,
      total_price: 0,
      products: null,
    };
    setEditItems([...editItems, newItem]);
  };

  const handleItemProductChange = (index: number, productId: string) => {
    const product = products.find((p) => p.id === productId);
    if (!product) return;

    const updatedItems = [...editItems];
    updatedItems[index] = {
      ...updatedItems[index],
      product_id: product.id,
      unit_price: product.sale_price,
      total_price: updatedItems[index].quantity * product.sale_price,
      products: { id: product.id, name: product.name, unit: product.unit },
    };
    setEditItems(updatedItems);
  };

  const calculateEditTotal = () => {
    return editItems.reduce((sum, item) => sum + item.total_price, 0);
  };

  const handleSaveEdit = async () => {
    if (!selectedInvoice) return;

    setIsSaving(true);
    try {
      const totalAmount = calculateEditTotal();
      const paidAmount = parseFloat(editPaidAmount) || 0;
      const remainingAmount = totalAmount - paidAmount;

      // Update invoice
      const { error: invoiceError } = await supabase
        .from("sales_invoices")
        .update({
          paid_amount: paidAmount,
          total_amount: totalAmount,
          remaining_amount: remainingAmount > 0 ? remainingAmount : 0,
          notes: editNotes || null,
          customer_name: editCustomerName || null,
          delivery_address: editDeliveryAddress || null,
          delivery_fee: parseFloat(editDeliveryFee) || 0,
          payment_method: editPaymentMethod,
        })
        .eq("id", selectedInvoice.id);

      if (invoiceError) throw invoiceError;

      // Delete old items
      const { error: deleteError } = await supabase
        .from("sales_invoice_items")
        .delete()
        .eq("invoice_id", selectedInvoice.id);

      if (deleteError) throw deleteError;

      // Insert updated items
      const newItems = editItems
        .filter((item) => item.product_id)
        .map((item) => ({
          invoice_id: selectedInvoice.id,
          product_id: item.product_id,
          quantity: item.quantity,
          unit_price: item.unit_price,
          total_price: item.total_price,
          cost_price: 0,
        }));

      if (newItems.length > 0) {
        const { error: insertError } = await supabase
          .from("sales_invoice_items")
          .insert(newItems);

        if (insertError) throw insertError;
      }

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

  const confirmDelete = (invoice: SalesInvoice) => {
    setInvoiceToDelete(invoice);
    setIsDeleteDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!invoiceToDelete) return;

    try {
      // First delete invoice items
      const { error: itemsError } = await supabase
        .from("sales_invoice_items")
        .delete()
        .eq("invoice_id", invoiceToDelete.id);

      if (itemsError) throw itemsError;

      // Then delete the invoice
      const { error } = await supabase
        .from("sales_invoices")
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

  const handlePrint = async (invoice: SalesInvoice) => {
    try {
      const { data: items, error } = await supabase
        .from("sales_invoice_items")
        .select(`
          quantity,
          unit_price,
          total_price,
          products (name, unit)
        `)
        .eq("invoice_id", invoice.id);

      if (error) throw error;

      // Fetch customer phone if customer_id exists
      let customerPhone: string | undefined;
      if (invoice.customer_id) {
        const { data: customer } = await supabase
          .from("customers")
          .select("phone")
          .eq("id", invoice.customer_id)
          .single();
        customerPhone = customer?.phone || undefined;
      }

      // Fetch courier name if courier_id exists
      let courierName: string | undefined;
      if (invoice.courier_id) {
        const { data: courier } = await supabase
          .from("couriers")
          .select("name")
          .eq("id", invoice.courier_id)
          .single();
        courierName = courier?.name || undefined;
      }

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
        type: "sales" as const,
        customerName: invoice.customer_name || undefined,
        customerPhone,
        deliveryAddress: invoice.delivery_address || undefined,
        deliveryFee: invoice.delivery_fee || undefined,
        paymentMethod: invoice.payment_method || undefined,
        courierName,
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

  const sendWhatsApp = (invoice: SalesInvoice) => {
    const message = `🧾 فاتورة بالهنا والشفا
رقم الفاتورة: ${invoice.invoice_number}

💰 الإجمالي: ${Number(invoice.total_amount).toLocaleString("en-US")}
✅ المدفوع: ${Number(invoice.paid_amount).toLocaleString("en-US")}
${Number(invoice.remaining_amount) > 0 ? `⏳ المتبقي: ${Number(invoice.remaining_amount).toLocaleString("en-US")}` : ""}

للتواصل: +20 10 65359792
شكراً لتعاملكم معنا 🌿`;

    const phoneNumber = prompt("أدخل رقم الواتساب:");
    if (phoneNumber) {
      const url = `https://wa.me/${phoneNumber.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(message)}`;
      window.open(url, "_blank");
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold text-foreground">فواتير المبيعات</h1>
          <p className="text-muted-foreground mt-1">
            عرض وإدارة جميع فواتير المبيعات
          </p>
        </div>

        {/* Search */}
        <Card className="shadow-card">
          <CardContent className="pt-6">
            <div className="relative">
              <Search className="absolute right-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="البحث برقم الفاتورة أو اسم العميل أو رقم التليفون..."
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
              <Receipt className="h-5 w-5" />
              سجل الفواتير ({filteredInvoices.length})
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
                      <TableHead>العميل</TableHead>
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
                        <TableCell>{invoice.customer_name || "-"}</TableCell>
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
                              onClick={() => sendWhatsApp(invoice)}
                              title="إرسال واتساب"
                            >
                              <MessageCircle className="h-4 w-4" />
                            </Button>
                            {isAdmin && (
                              <>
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
                              </>
                            )}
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
                  {selectedInvoice.customer_name && <p>العميل: {selectedInvoice.customer_name}</p>}
                  {selectedInvoice.delivery_address && <p>عنوان التوصيل: {selectedInvoice.delivery_address}</p>}
                  {selectedInvoice.payment_method && (
                    <p>طريقة الدفع: {paymentMethodLabels[selectedInvoice.payment_method] || selectedInvoice.payment_method}</p>
                  )}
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
                  {selectedInvoice.delivery_fee && Number(selectedInvoice.delivery_fee) > 0 && (
                    <div className="flex justify-between">
                      <span>رسوم التوصيل:</span>
                      <span>{Number(selectedInvoice.delivery_fee).toLocaleString("en-US")}</span>
                    </div>
                  )}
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

                <div className="flex gap-2">
                  <Button
                    className="flex-1"
                    onClick={() => handlePrint(selectedInvoice)}
                  >
                    <Printer className="h-4 w-4 ml-2" />
                    طباعة PDF
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => sendWhatsApp(selectedInvoice)}
                  >
                    <MessageCircle className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* Full Edit Dialog */}
        <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>تعديل الفاتورة #{selectedInvoice?.invoice_number}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              {/* Invoice Details */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>اسم العميل</Label>
                  <Input
                    value={editCustomerName}
                    onChange={(e) => setEditCustomerName(e.target.value)}
                    placeholder="اسم العميل"
                  />
                </div>
                <div className="space-y-2">
                  <Label>طريقة الدفع</Label>
                  <Select value={editPaymentMethod} onValueChange={setEditPaymentMethod}>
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
                  <Label>عنوان التوصيل</Label>
                  <Input
                    value={editDeliveryAddress}
                    onChange={(e) => setEditDeliveryAddress(e.target.value)}
                    placeholder="عنوان التوصيل"
                  />
                </div>
                <div className="space-y-2">
                  <Label>رسوم التوصيل</Label>
                  <Input
                    type="number"
                    value={editDeliveryFee}
                    onChange={(e) => setEditDeliveryFee(e.target.value)}
                    placeholder="0"
                  />
                </div>
              </div>

              {/* Items */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>المنتجات</Label>
                  <Button variant="outline" size="sm" onClick={handleAddItem}>
                    <Plus className="h-4 w-4 ml-1" />
                    إضافة منتج
                  </Button>
                </div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>المنتج</TableHead>
                      <TableHead>الكمية</TableHead>
                      <TableHead>السعر</TableHead>
                      <TableHead>الإجمالي</TableHead>
                      <TableHead></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {editItems.map((item, index) => (
                      <TableRow key={item.id}>
                        <TableCell>
                          <Select
                            value={item.product_id || ""}
                            onValueChange={(val) => handleItemProductChange(index, val)}
                          >
                            <SelectTrigger className="w-40">
                              <SelectValue placeholder="اختر منتج" />
                            </SelectTrigger>
                            <SelectContent>
                              {products.map((product) => (
                                <SelectItem key={product.id} value={product.id}>
                                  {product.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            value={item.quantity}
                            onChange={(e) => handleUpdateItem(index, "quantity", e.target.value)}
                            className="w-20"
                            min="0"
                            step="0.001"
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            value={item.unit_price}
                            onChange={(e) => handleUpdateItem(index, "unit_price", e.target.value)}
                            className="w-24"
                            min="0"
                            step="0.01"
                          />
                        </TableCell>
                        <TableCell className="font-medium">
                          {item.total_price.toLocaleString("en-US")}
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-destructive"
                            onClick={() => handleRemoveItem(index)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Totals */}
              <div className="grid grid-cols-2 gap-4">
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
              </div>

              <div className="border-t pt-4 space-y-2">
                <div className="flex justify-between text-lg font-bold">
                  <span>إجمالي المنتجات:</span>
                  <span>{calculateEditTotal().toLocaleString("en-US")}</span>
                </div>
                <div className="flex justify-between">
                  <span>المتبقي:</span>
                  <span className={calculateEditTotal() - parseFloat(editPaidAmount || "0") > 0 ? "text-destructive" : "text-success"}>
                    {Math.max(0, calculateEditTotal() - parseFloat(editPaidAmount || "0")).toLocaleString("en-US")}
                  </span>
                </div>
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
          title="معاينة فاتورة المبيعات"
        />
      </div>
    </AppLayout>
  );
}
