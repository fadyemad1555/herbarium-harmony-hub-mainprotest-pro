 import { useEffect, useState } from "react";
 import { supabase } from "@/integrations/supabase/client";
 import { useAuth } from "@/contexts/AuthContext";
 import { AppLayout } from "@/components/layout/AppLayout";
 import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
 import { Button } from "@/components/ui/button";
 import { Input } from "@/components/ui/input";
 import { Label } from "@/components/ui/label";
 import { Textarea } from "@/components/ui/textarea";
 import { Badge } from "@/components/ui/badge";
 import {
   Dialog,
   DialogContent,
   DialogHeader,
   DialogTitle,
   DialogTrigger,
 } from "@/components/ui/dialog";
 import {
   Table,
   TableBody,
   TableCell,
   TableHead,
   TableHeader,
   TableRow,
 } from "@/components/ui/table";
import { Users, Plus, Edit, Trash2, Phone, FileText, CreditCard, Search } from "lucide-react";
import { toast } from "sonner";
 
 interface Customer {
   id: string;
   name: string;
   phone: string | null;
   address: string | null;
   notes: string | null;
   created_at: string;
 }
 
 interface CustomerInvoice {
   id: string;
   invoice_number: string;
   total_amount: number;
   paid_amount: number;
   remaining_amount: number;
   created_at: string;
 }
 
export default function Customers() {
  const { isAdmin } = useAuth();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [filteredCustomers, setFilteredCustomers] = useState<Customer[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerInvoices, setCustomerInvoices] = useState<CustomerInvoice[]>([]);
  const [isStatementOpen, setIsStatementOpen] = useState(false);
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentNotes, setPaymentNotes] = useState("");

  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    address: "",
    notes: "",
  });

  useEffect(() => {
    fetchCustomers();
  }, []);

  useEffect(() => {
    if (searchTerm) {
      const filtered = customers.filter(
        (c) =>
          c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (c.phone && c.phone.includes(searchTerm))
      );
      setFilteredCustomers(filtered);
    } else {
      setFilteredCustomers(customers);
    }
  }, [customers, searchTerm]);
 
   const fetchCustomers = async () => {
     try {
       const { data, error } = await supabase
         .from("customers")
         .select("*")
         .order("name");
 
       if (error) throw error;
       setCustomers(data || []);
     } catch (error) {
       console.error("Error fetching customers:", error);
       toast.error("فشل في تحميل العملاء");
     } finally {
       setIsLoading(false);
     }
   };
 
   const resetForm = () => {
     setFormData({ name: "", phone: "", address: "", notes: "" });
     setEditingCustomer(null);
   };
 
   const openEditDialog = (customer: Customer) => {
     setEditingCustomer(customer);
     setFormData({
       name: customer.name,
       phone: customer.phone || "",
       address: customer.address || "",
       notes: customer.notes || "",
     });
     setIsDialogOpen(true);
   };
 
   const handleSubmit = async (e: React.FormEvent) => {
     e.preventDefault();
 
     if (!formData.name.trim()) {
       toast.error("يرجى إدخال اسم العميل");
       return;
     }
 
     try {
       if (editingCustomer) {
         const { error } = await supabase
           .from("customers")
           .update(formData)
           .eq("id", editingCustomer.id);
 
         if (error) throw error;
         toast.success("تم تحديث العميل بنجاح");
       } else {
         const { error } = await supabase.from("customers").insert(formData);
 
         if (error) throw error;
         toast.success("تم إضافة العميل بنجاح");
       }
 
       setIsDialogOpen(false);
       resetForm();
       fetchCustomers();
     } catch (error) {
       console.error("Error saving customer:", error);
       toast.error("فشل في حفظ العميل");
     }
   };
 
   const handleDelete = async (id: string) => {
     if (!confirm("هل أنت متأكد من حذف هذا العميل؟")) return;
 
     try {
       const { error } = await supabase.from("customers").delete().eq("id", id);
 
       if (error) throw error;
       toast.success("تم حذف العميل بنجاح");
       fetchCustomers();
     } catch (error) {
       console.error("Error deleting customer:", error);
       toast.error("فشل في حذف العميل");
     }
   };
 
   const viewCustomerStatement = async (customer: Customer) => {
     setSelectedCustomer(customer);
     setIsStatementOpen(true);
 
     try {
       const { data, error } = await supabase
         .from("sales_invoices")
         .select("id, invoice_number, total_amount, paid_amount, remaining_amount, created_at")
         .or(`customer_id.eq.${customer.id},customer_name.eq.${customer.name}`)
         .order("created_at", { ascending: false });
 
       if (error) throw error;
       setCustomerInvoices(data || []);
     } catch (error) {
       console.error("Error fetching customer invoices:", error);
       toast.error("فشل في تحميل فواتير العميل");
    }
  };

  const openPaymentDialog = (customer: Customer) => {
    setSelectedCustomer(customer);
    setPaymentAmount("");
    setPaymentNotes("");
    setIsPaymentOpen(true);
  };

  const handlePayment = async () => {
    if (!selectedCustomer || !paymentAmount) {
      toast.error("يرجى إدخال المبلغ");
      return;
    }

    try {
      const { error } = await supabase.from("payments").insert({
        payment_type: "customer",
        reference_id: selectedCustomer.id,
        amount: parseFloat(paymentAmount),
        notes: paymentNotes || `دفعة للعميل: ${selectedCustomer.name}`,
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

  const totalInvoices = customerInvoices.reduce((sum, inv) => sum + Number(inv.total_amount), 0);
   const totalPaid = customerInvoices.reduce((sum, inv) => sum + Number(inv.paid_amount), 0);
   const totalRemaining = customerInvoices.reduce((sum, inv) => sum + Number(inv.remaining_amount), 0);
 
   return (
     <AppLayout>
       <div className="space-y-6">
         <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
           <div>
             <h1 className="text-3xl font-bold text-foreground">العملاء</h1>
             <p className="text-muted-foreground mt-1">
               إدارة بيانات العملاء وكشوف حساباتهم
             </p>
           </div>
           <Dialog open={isDialogOpen} onOpenChange={(open) => {
             setIsDialogOpen(open);
             if (!open) resetForm();
           }}>
             <DialogTrigger asChild>
               <Button>
                 <Plus className="h-4 w-4 ml-2" />
                 إضافة عميل
               </Button>
             </DialogTrigger>
             <DialogContent className="max-w-md">
               <DialogHeader>
                 <DialogTitle>
                   {editingCustomer ? "تعديل العميل" : "إضافة عميل جديد"}
                 </DialogTitle>
               </DialogHeader>
               <form onSubmit={handleSubmit} className="space-y-4">
                 <div className="space-y-2">
                   <Label htmlFor="name">اسم العميل *</Label>
                   <Input
                     id="name"
                     value={formData.name}
                     onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                     placeholder="أدخل اسم العميل"
                     required
                   />
                 </div>
                 <div className="space-y-2">
                   <Label htmlFor="phone">رقم الهاتف</Label>
                   <Input
                     id="phone"
                     value={formData.phone}
                     onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                     placeholder="01xxxxxxxxx"
                     dir="ltr"
                   />
                 </div>
                 <div className="space-y-2">
                   <Label htmlFor="address">العنوان</Label>
                   <Input
                     id="address"
                     value={formData.address}
                     onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                     placeholder="العنوان"
                   />
                 </div>
                 <div className="space-y-2">
                   <Label htmlFor="notes">ملاحظات</Label>
                   <Textarea
                     id="notes"
                     value={formData.notes}
                     onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                     placeholder="ملاحظات إضافية..."
                   />
                 </div>
                 <div className="flex gap-2 pt-4">
                   <Button type="submit" className="flex-1">
                     {editingCustomer ? "تحديث" : "إضافة"}
                   </Button>
                   <Button type="button" variant="outline" onClick={() => {
                     setIsDialogOpen(false);
                     resetForm();
                   }}>
                     إلغاء
                   </Button>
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
                <Input
                  placeholder="البحث بالاسم أو رقم الهاتف..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pr-10"
                />
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5" />
                قائمة العملاء ({filteredCustomers.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="text-center py-8 text-muted-foreground">جاري التحميل...</div>
              ) : filteredCustomers.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  {customers.length === 0 ? "لا يوجد عملاء بعد. أضف عميل جديد للبدء." : "لا توجد نتائج للبحث"}
                </div>
              ) : (
               <div className="overflow-x-auto">
                 <Table>
                   <TableHeader>
                     <TableRow>
                       <TableHead>الاسم</TableHead>
                       <TableHead>الهاتف</TableHead>
                       <TableHead>العنوان</TableHead>
                       <TableHead>الإجراءات</TableHead>
                     </TableRow>
                   </TableHeader>
                   <TableBody>
                     {filteredCustomers.map((customer) => (
                       <TableRow key={customer.id}>
                         <TableCell className="font-medium">{customer.name}</TableCell>
                         <TableCell>
                           {customer.phone && (
                             <span className="flex items-center gap-1">
                               <Phone className="h-3 w-3" />
                               {customer.phone}
                             </span>
                           )}
                         </TableCell>
                         <TableCell>{customer.address}</TableCell>
                         <TableCell>
                           <div className="flex gap-2">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => viewCustomerStatement(customer)}
                              title="كشف حساب"
                            >
                              <FileText className="h-4 w-4" />
                            </Button>
                            {isAdmin && (
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => openPaymentDialog(customer)}
                                title="تسجيل دفعة"
                                className="text-primary"
                              >
                                <CreditCard className="h-4 w-4" />
                              </Button>
                            )}
                             {isAdmin && (
                               <>
                                 <Button variant="ghost" size="icon" onClick={() => openEditDialog(customer)}>
                                   <Edit className="h-4 w-4" />
                                 </Button>
                                 <Button
                                   variant="ghost"
                                   size="icon"
                                   className="text-destructive"
                                   onClick={() => handleDelete(customer.id)}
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
 
         {/* Customer Statement Dialog */}
         <Dialog open={isStatementOpen} onOpenChange={setIsStatementOpen}>
           <DialogContent className="max-w-2xl">
             <DialogHeader>
               <DialogTitle>
                 كشف حساب: {selectedCustomer?.name}
               </DialogTitle>
             </DialogHeader>
             {selectedCustomer && (
               <div className="space-y-4">
                 {/* Summary Cards */}
                 <div className="grid grid-cols-3 gap-4">
                   <Card>
                     <CardContent className="pt-4">
                       <p className="text-sm text-muted-foreground">إجمالي المشتريات</p>
                       <p className="text-xl font-bold">{totalInvoices.toLocaleString("ar-EG")} ج.م</p>
                     </CardContent>
                   </Card>
                   <Card>
                     <CardContent className="pt-4">
                       <p className="text-sm text-muted-foreground">المدفوع</p>
                        <p className="text-xl font-bold text-success">{totalPaid.toLocaleString("ar-EG")} ج.م</p>
                     </CardContent>
                   </Card>
                   <Card>
                     <CardContent className="pt-4">
                       <p className="text-sm text-muted-foreground">المتبقي</p>
                       <p className="text-xl font-bold text-destructive">{totalRemaining.toLocaleString("ar-EG")} ج.م</p>
                     </CardContent>
                   </Card>
                 </div>
 
                 {customerInvoices.length === 0 ? (
                   <p className="text-center text-muted-foreground py-4">لا توجد فواتير لهذا العميل</p>
                 ) : (
                   <Table>
                     <TableHeader>
                       <TableRow>
                         <TableHead>رقم الفاتورة</TableHead>
                         <TableHead>التاريخ</TableHead>
                         <TableHead>الإجمالي</TableHead>
                         <TableHead>المدفوع</TableHead>
                         <TableHead>المتبقي</TableHead>
                         <TableHead>الحالة</TableHead>
                       </TableRow>
                     </TableHeader>
                     <TableBody>
                       {customerInvoices.map((inv) => (
                         <TableRow key={inv.id}>
                           <TableCell className="font-mono text-sm">{inv.invoice_number}</TableCell>
                           <TableCell>{new Date(inv.created_at).toLocaleDateString("ar-EG")}</TableCell>
                           <TableCell>{Number(inv.total_amount).toLocaleString("ar-EG")} ج.م</TableCell>
                           <TableCell>{Number(inv.paid_amount).toLocaleString("ar-EG")} ج.م</TableCell>
                           <TableCell>{Number(inv.remaining_amount).toLocaleString("ar-EG")} ج.م</TableCell>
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
             )}
           </DialogContent>
         </Dialog>

         {/* Payment Dialog */}
         <Dialog open={isPaymentOpen} onOpenChange={setIsPaymentOpen}>
           <DialogContent className="max-w-md">
             <DialogHeader>
               <DialogTitle>تسجيل دفعة من العميل: {selectedCustomer?.name}</DialogTitle>
             </DialogHeader>
             <div className="space-y-4">
               <div className="space-y-2">
                 <Label>المبلغ *</Label>
                 <Input
                   type="number"
                   value={paymentAmount}
                   onChange={(e) => setPaymentAmount(e.target.value)}
                   placeholder="0.00"
                   min="0"
                   step="0.01"
                 />
               </div>
               <div className="space-y-2">
                 <Label>ملاحظات</Label>
                 <Textarea
                   value={paymentNotes}
                   onChange={(e) => setPaymentNotes(e.target.value)}
                   placeholder="ملاحظات إضافية..."
                 />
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