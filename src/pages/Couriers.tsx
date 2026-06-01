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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Plus, Truck, Users, MapPin, Trash2, Edit, FileText, CreditCard, Search, Printer } from "lucide-react";
import { printCourierReportPDF, printCourierInvoicePDF, printDeliveryOrderPDF } from "@/components/invoice/InvoicePDF";
import { toast } from "sonner";

interface CourierSalesInvoice {
  id: string;
  invoice_number: string;
  total_amount: number;
  delivery_fee: number;
  created_at: string;
  customer_name: string | null;
}

interface Courier {
  id: string;
  name: string;
  phone: string | null;
  notes: string | null;
  created_at: string;
}

interface DeliveryOrder {
  id: string;
  courier_id: string | null;
  from_location: string;
  to_location: string;
  order_cost: number;
  delivery_fee: number;
  status: string;
  notes: string | null;
  created_at: string;
  courier?: Courier;
}

const statusLabels: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  pending: { label: "قيد الانتظار", variant: "secondary" },
  in_progress: { label: "جاري التوصيل", variant: "default" },
  delivered: { label: "تم التوصيل", variant: "outline" },
  cancelled: { label: "ملغي", variant: "destructive" },
};

export default function Couriers() {
  const { isAdmin, user } = useAuth();
  const [couriers, setCouriers] = useState<Courier[]>([]);
  const [filteredCouriers, setFilteredCouriers] = useState<Courier[]>([]);
  const [courierSearchTerm, setCourierSearchTerm] = useState("");
  const [orders, setOrders] = useState<DeliveryOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  // Courier form
  const [courierName, setCourierName] = useState("");
  const [courierPhone, setCourierPhone] = useState("");
  const [courierNotes, setCourierNotes] = useState("");
  const [courierDialogOpen, setCourierDialogOpen] = useState(false);
  const [editingCourier, setEditingCourier] = useState<Courier | null>(null);
  
  // Order form
  const [selectedCourier, setSelectedCourier] = useState("");
  const [fromLocation, setFromLocation] = useState("");
  const [toLocation, setToLocation] = useState("");
  const [orderCost, setOrderCost] = useState("");
  const [deliveryFee, setDeliveryFee] = useState("");
  const [orderNotes, setOrderNotes] = useState("");
  const [orderDialogOpen, setOrderDialogOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<DeliveryOrder | null>(null);

  // Courier statement
  const [selectedCourierForStatement, setSelectedCourierForStatement] = useState<Courier | null>(null);
  const [courierSalesInvoices, setCourierSalesInvoices] = useState<CourierSalesInvoice[]>([]);
  const [courierPayments, setCourierPayments] = useState<Array<{ amount: number; payment_date: string; notes: string | null }>>([]);
  const [isStatementOpen, setIsStatementOpen] = useState(false);
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentNotes, setPaymentNotes] = useState("");
  const [selectedCourierForPayment, setSelectedCourierForPayment] = useState<Courier | null>(null);

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (courierSearchTerm) {
      const filtered = couriers.filter(
        (c) =>
          c.name.toLowerCase().includes(courierSearchTerm.toLowerCase()) ||
          (c.phone && c.phone.includes(courierSearchTerm))
      );
      setFilteredCouriers(filtered);
    } else {
      setFilteredCouriers(couriers);
    }
  }, [couriers, courierSearchTerm]);

  const fetchData = async () => {
    try {
      const [couriersRes, ordersRes] = await Promise.all([
        supabase.from("couriers").select("*").order("name"),
        supabase.from("delivery_orders").select("*, courier:couriers(*)").order("created_at", { ascending: false }),
      ]);

      if (couriersRes.error) throw couriersRes.error;
      if (ordersRes.error) throw ordersRes.error;

      setCouriers(couriersRes.data || []);
      setOrders(ordersRes.data || []);
    } catch (error) {
      console.error("Error fetching data:", error);
      toast.error("فشل في تحميل البيانات");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveCourier = async () => {
    if (!courierName.trim()) {
      toast.error("يرجى إدخال اسم المندوب");
      return;
    }

    try {
      if (editingCourier) {
        const { error } = await supabase
          .from("couriers")
          .update({
            name: courierName,
            phone: courierPhone || null,
            notes: courierNotes || null,
          })
          .eq("id", editingCourier.id);

        if (error) throw error;
        toast.success("تم تحديث بيانات المندوب");
      } else {
        const { error } = await supabase.from("couriers").insert({
          name: courierName,
          phone: courierPhone || null,
          notes: courierNotes || null,
        });

        if (error) throw error;
        toast.success("تم إضافة المندوب بنجاح");
      }

      resetCourierForm();
      fetchData();
    } catch (error) {
      console.error("Error saving courier:", error);
      toast.error("فشل في حفظ بيانات المندوب");
    }
  };

  const handleDeleteCourier = async (id: string) => {
    if (!confirm("هل أنت متأكد من حذف هذا المندوب؟")) return;

    try {
      const { error } = await supabase.from("couriers").delete().eq("id", id);
      if (error) throw error;
      toast.success("تم حذف المندوب");
      fetchData();
    } catch (error) {
      console.error("Error deleting courier:", error);
      toast.error("فشل في حذف المندوب");
    }
  };

  const handleSaveOrder = async () => {
    if (!fromLocation.trim() || !toLocation.trim()) {
      toast.error("يرجى إدخال موقع الاستلام والتسليم");
      return;
    }

    try {
      const orderData = {
        courier_id: selectedCourier || null,
        from_location: fromLocation,
        to_location: toLocation,
        order_cost: parseFloat(orderCost) || 0,
        delivery_fee: parseFloat(deliveryFee) || 0,
        notes: orderNotes || null,
        created_by: user?.id,
      };

      if (editingOrder) {
        const { error } = await supabase
          .from("delivery_orders")
          .update(orderData)
          .eq("id", editingOrder.id);

        if (error) throw error;
        toast.success("تم تحديث الطلب");
      } else {
        const { error } = await supabase.from("delivery_orders").insert(orderData);
        if (error) throw error;
        toast.success("تم إضافة الطلب بنجاح");
      }

      resetOrderForm();
      fetchData();
    } catch (error) {
      console.error("Error saving order:", error);
      toast.error("فشل في حفظ الطلب");
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, status: string) => {
    try {
      const { error } = await supabase
        .from("delivery_orders")
        .update({ status })
        .eq("id", orderId);

      if (error) throw error;
      toast.success("تم تحديث حالة الطلب");
      fetchData();
    } catch (error) {
      console.error("Error updating order status:", error);
      toast.error("فشل في تحديث الحالة");
    }
  };

  const handleDeleteOrder = async (id: string) => {
    if (!confirm("هل أنت متأكد من حذف هذا الطلب؟")) return;

    try {
      const { error } = await supabase.from("delivery_orders").delete().eq("id", id);
      if (error) throw error;
      toast.success("تم حذف الطلب");
      fetchData();
    } catch (error) {
      console.error("Error deleting order:", error);
      toast.error("فشل في حذف الطلب");
    }
  };

  const resetCourierForm = () => {
    setCourierName("");
    setCourierPhone("");
    setCourierNotes("");
    setEditingCourier(null);
    setCourierDialogOpen(false);
  };

  const resetOrderForm = () => {
    setSelectedCourier("");
    setFromLocation("");
    setToLocation("");
    setOrderCost("");
    setDeliveryFee("");
    setOrderNotes("");
    setEditingOrder(null);
    setOrderDialogOpen(false);
  };

  const openEditCourier = (courier: Courier) => {
    setEditingCourier(courier);
    setCourierName(courier.name);
    setCourierPhone(courier.phone || "");
    setCourierNotes(courier.notes || "");
    setCourierDialogOpen(true);
  };

  const openEditOrder = (order: DeliveryOrder) => {
    setEditingOrder(order);
    setSelectedCourier(order.courier_id || "");
    setFromLocation(order.from_location);
    setToLocation(order.to_location);
    setOrderCost(order.order_cost.toString());
    setDeliveryFee(order.delivery_fee.toString());
    setOrderNotes(order.notes || "");
    setOrderDialogOpen(true);
  };

  const viewCourierStatement = async (courier: Courier) => {
    setSelectedCourierForStatement(courier);
    setIsStatementOpen(true);

    try {
      const [invRes, payRes] = await Promise.all([
        supabase
          .from("sales_invoices")
          .select("id, invoice_number, total_amount, delivery_fee, created_at, customer_name")
          .eq("courier_id", courier.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("payments")
          .select("amount, payment_date, notes")
          .eq("payment_type", "courier")
          .eq("reference_id", courier.id)
          .order("payment_date", { ascending: false }),
      ]);

      if (invRes.error) throw invRes.error;
      if (payRes.error) throw payRes.error;
      setCourierSalesInvoices(invRes.data || []);
      setCourierPayments(payRes.data || []);
    } catch (error) {
      console.error("Error fetching courier invoices:", error);
      toast.error("فشل في تحميل فواتير المندوب");
    }
  };

  const courierTotalDeliveryFees = courierSalesInvoices.reduce((sum, inv) => sum + Number(inv.delivery_fee || 0), 0);
  const courierTotalInvoices = courierSalesInvoices.reduce((sum, inv) => sum + Number(inv.total_amount), 0);

  const openPaymentDialog = (courier: Courier) => {
    setSelectedCourierForPayment(courier);
    setPaymentAmount("");
    setPaymentNotes("");
    setIsPaymentOpen(true);
  };

  const handlePayment = async () => {
    if (!selectedCourierForPayment || !paymentAmount) {
      toast.error("يرجى إدخال المبلغ");
      return;
    }

    try {
      const { error } = await supabase.from("payments").insert({
        payment_type: "courier",
        reference_id: selectedCourierForPayment.id,
        amount: parseFloat(paymentAmount),
        notes: paymentNotes || `دفعة للمندوب: ${selectedCourierForPayment.name}`,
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

  if (!isAdmin) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center h-96">
          <p className="text-muted-foreground">ليس لديك صلاحية الوصول لهذه الصفحة</p>
        </div>
      </AppLayout>
    );
  }

  const totalOrdersCost = orders.reduce((sum, o) => sum + Number(o.order_cost), 0);
  const totalDeliveryFees = orders.reduce((sum, o) => sum + Number(o.delivery_fee), 0);
  const pendingOrders = orders.filter(o => o.status === "pending" || o.status === "in_progress").length;

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold text-foreground">المناديب والتوصيل</h1>
          <p className="text-muted-foreground mt-1">
            إدارة المناديب وطلبات التوصيل
          </p>
        </div>

        {/* Stats */}
        <div className="grid gap-4 md:grid-cols-4">
          <Card className="shadow-card">
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-full bg-primary/10">
                  <Users className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">عدد المناديب</p>
                  <p className="text-2xl font-bold">{couriers.length}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="shadow-card">
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-full bg-primary/10">
                  <Truck className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">طلبات قيد التنفيذ</p>
                  <p className="text-2xl font-bold">{pendingOrders}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="shadow-card">
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-full bg-primary/10">
                  <MapPin className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">إجمالي تكلفة الأوردرات</p>
                  <p className="text-2xl font-bold">{totalOrdersCost.toLocaleString("ar-EG")} ج.م</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="shadow-card">
            <CardContent className="pt-6">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-full bg-primary/10">
                  <Truck className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">إجمالي رسوم التوصيل</p>
                  <p className="text-2xl font-bold">{totalDeliveryFees.toLocaleString("ar-EG")} ج.م</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="orders" className="space-y-4">
          <TabsList>
            <TabsTrigger value="orders">طلبات التوصيل</TabsTrigger>
            <TabsTrigger value="couriers">المناديب</TabsTrigger>
          </TabsList>

          {/* Orders Tab */}
          <TabsContent value="orders">
            <Card className="shadow-card">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>طلبات التوصيل</CardTitle>
                <Dialog open={orderDialogOpen} onOpenChange={(open) => {
                  if (!open) resetOrderForm();
                  setOrderDialogOpen(open);
                }}>
                  <DialogTrigger asChild>
                    <Button>
                      <Plus className="h-4 w-4 ml-2" />
                      طلب جديد
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>{editingOrder ? "تعديل الطلب" : "إضافة طلب جديد"}</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Label>المندوب</Label>
                        <Select value={selectedCourier} onValueChange={setSelectedCourier}>
                          <SelectTrigger>
                            <SelectValue placeholder="اختر المندوب (اختياري)" />
                          </SelectTrigger>
                          <SelectContent>
                            {couriers.map((courier) => (
                              <SelectItem key={courier.id} value={courier.id}>
                                {courier.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label>من موقع *</Label>
                          <Input
                            value={fromLocation}
                            onChange={(e) => setFromLocation(e.target.value)}
                            placeholder="موقع الاستلام"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>إلى موقع *</Label>
                          <Input
                            value={toLocation}
                            onChange={(e) => setToLocation(e.target.value)}
                            placeholder="موقع التسليم"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label>تكلفة الأوردر</Label>
                          <Input
                            type="number"
                            value={orderCost}
                            onChange={(e) => setOrderCost(e.target.value)}
                            placeholder="0"
                            min="0"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>رسوم التوصيل</Label>
                          <Input
                            type="number"
                            value={deliveryFee}
                            onChange={(e) => setDeliveryFee(e.target.value)}
                            placeholder="0"
                            min="0"
                          />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label>ملاحظات</Label>
                        <Textarea
                          value={orderNotes}
                          onChange={(e) => setOrderNotes(e.target.value)}
                          placeholder="ملاحظات إضافية..."
                        />
                      </div>
                      <Button onClick={handleSaveOrder} className="w-full">
                        {editingOrder ? "تحديث الطلب" : "إضافة الطلب"}
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
              </CardHeader>
              <CardContent>
                {orders.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">
                    لا توجد طلبات توصيل بعد
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>المندوب</TableHead>
                        <TableHead>من</TableHead>
                        <TableHead>إلى</TableHead>
                        <TableHead>تكلفة الأوردر</TableHead>
                        <TableHead>رسوم التوصيل</TableHead>
                        <TableHead>الحالة</TableHead>
                        <TableHead>التاريخ</TableHead>
                        <TableHead></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {orders.map((order) => (
                        <TableRow key={order.id}>
                          <TableCell>
                            {order.courier?.name || "غير محدد"}
                          </TableCell>
                          <TableCell>{order.from_location}</TableCell>
                          <TableCell>{order.to_location}</TableCell>
                          <TableCell>{Number(order.order_cost).toLocaleString("ar-EG")} ج.م</TableCell>
                          <TableCell>{Number(order.delivery_fee).toLocaleString("ar-EG")} ج.م</TableCell>
                          <TableCell>
                            <Select
                              value={order.status}
                              onValueChange={(val) => handleUpdateOrderStatus(order.id, val)}
                            >
                              <SelectTrigger className="w-32">
                                <Badge variant={statusLabels[order.status]?.variant || "secondary"}>
                                  {statusLabels[order.status]?.label || order.status}
                                </Badge>
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="pending">قيد الانتظار</SelectItem>
                                <SelectItem value="in_progress">جاري التوصيل</SelectItem>
                                <SelectItem value="delivered">تم التوصيل</SelectItem>
                                <SelectItem value="cancelled">ملغي</SelectItem>
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell>
                            {new Date(order.created_at).toLocaleDateString("ar-EG")}
                          </TableCell>
                          <TableCell>
                            <div className="flex gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => printDeliveryOrderPDF({
                                  id: order.id,
                                  from_location: order.from_location,
                                  to_location: order.to_location,
                                  order_cost: order.order_cost,
                                  delivery_fee: order.delivery_fee,
                                  status: order.status,
                                  notes: order.notes,
                                  created_at: order.created_at,
                                  courier_name: order.courier?.name || null,
                                  courier_phone: order.courier?.phone || null,
                                })}
                                title="طباعة الطلب"
                              >
                                <Printer className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => openEditOrder(order)}
                              >
                                <Edit className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="text-destructive"
                                onClick={() => handleDeleteOrder(order.id)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Couriers Tab */}
          <TabsContent value="couriers">
            <Card className="shadow-card">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>قائمة المناديب</CardTitle>
                <Dialog open={courierDialogOpen} onOpenChange={(open) => {
                  if (!open) resetCourierForm();
                  setCourierDialogOpen(open);
                }}>
                  <DialogTrigger asChild>
                    <Button>
                      <Plus className="h-4 w-4 ml-2" />
                      مندوب جديد
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>{editingCourier ? "تعديل بيانات المندوب" : "إضافة مندوب جديد"}</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Label>اسم المندوب *</Label>
                        <Input
                          value={courierName}
                          onChange={(e) => setCourierName(e.target.value)}
                          placeholder="أدخل اسم المندوب"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>رقم الهاتف</Label>
                        <Input
                          value={courierPhone}
                          onChange={(e) => setCourierPhone(e.target.value)}
                          placeholder="01xxxxxxxxx"
                          dir="ltr"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>ملاحظات</Label>
                        <Textarea
                          value={courierNotes}
                          onChange={(e) => setCourierNotes(e.target.value)}
                          placeholder="ملاحظات إضافية..."
                        />
                      </div>
                      <Button onClick={handleSaveCourier} className="w-full">
                        {editingCourier ? "تحديث البيانات" : "إضافة المندوب"}
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
              </CardHeader>
              <CardContent>
                {/* Search */}
                <div className="mb-4 relative">
                  <Search className="absolute right-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="البحث بالاسم أو رقم الهاتف..."
                    value={courierSearchTerm}
                    onChange={(e) => setCourierSearchTerm(e.target.value)}
                    className="pr-10"
                  />
                </div>
                {filteredCouriers.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">
                    {couriers.length === 0 ? "لا يوجد مناديب بعد" : "لا توجد نتائج للبحث"}
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>الاسم</TableHead>
                        <TableHead>الهاتف</TableHead>
                        <TableHead>ملاحظات</TableHead>
                        <TableHead>تاريخ الإضافة</TableHead>
                        <TableHead></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredCouriers.map((courier) => (
                        <TableRow key={courier.id}>
                          <TableCell className="font-medium">{courier.name}</TableCell>
                          <TableCell dir="ltr">{courier.phone || "-"}</TableCell>
                          <TableCell>{courier.notes || "-"}</TableCell>
                          <TableCell>
                            {new Date(courier.created_at).toLocaleDateString("ar-EG")}
                          </TableCell>
                          <TableCell>
                            <div className="flex gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => viewCourierStatement(courier)}
                                title="تقرير المندوب"
                              >
                                <FileText className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => openPaymentDialog(courier)}
                                title="تسجيل دفعة"
                                className="text-primary"
                              >
                                <CreditCard className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => openEditCourier(courier)}
                              >
                                <Edit className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="text-destructive"
                                onClick={() => handleDeleteCourier(courier.id)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Courier Statement Dialog */}
        <Dialog open={isStatementOpen} onOpenChange={setIsStatementOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>
                تقرير المندوب: {selectedCourierForStatement?.name}
              </DialogTitle>
            </DialogHeader>
            {selectedCourierForStatement && (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-4">
                  <Card>
                    <CardContent className="pt-4">
                      <p className="text-sm text-muted-foreground">عدد الطلبات</p>
                      <p className="text-xl font-bold">{courierSalesInvoices.length}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-4">
                      <p className="text-sm text-muted-foreground">إجمالي الفواتير</p>
                      <p className="text-xl font-bold">{courierTotalInvoices.toLocaleString("ar-EG")} ج.م</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-4">
                      <p className="text-sm text-muted-foreground">إجمالي رسوم التوصيل</p>
                      <p className="text-xl font-bold text-primary">{courierTotalDeliveryFees.toLocaleString("ar-EG")} ج.م</p>
                    </CardContent>
                  </Card>
                </div>

                {courierSalesInvoices.length === 0 ? (
                  <p className="text-center text-muted-foreground py-4">لا توجد فواتير لهذا المندوب</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>رقم الفاتورة</TableHead>
                        <TableHead>العميل</TableHead>
                        <TableHead>التاريخ</TableHead>
                        <TableHead>إجمالي الفاتورة</TableHead>
                        <TableHead>رسوم التوصيل</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {courierSalesInvoices.map((inv) => (
                        <TableRow key={inv.id}>
                          <TableCell className="font-mono text-sm">{inv.invoice_number}</TableCell>
                          <TableCell>{inv.customer_name || "-"}</TableCell>
                          <TableCell>{new Date(inv.created_at).toLocaleDateString("ar-EG")}</TableCell>
                          <TableCell>{Number(inv.total_amount).toLocaleString("ar-EG")} ج.م</TableCell>
                          <TableCell className="text-primary font-medium">{Number(inv.delivery_fee || 0).toLocaleString("ar-EG")} ج.م</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}

                <div className="grid grid-cols-2 gap-2 mt-4">
                  <Button
                    variant="outline"
                    onClick={() => printCourierReportPDF(
                      selectedCourierForStatement!.name,
                      courierSalesInvoices.map(inv => ({
                        invoice_number: inv.invoice_number,
                        total_amount: inv.total_amount,
                        delivery_fee: inv.delivery_fee,
                        created_at: inv.created_at,
                        customer_name: inv.customer_name,
                      }))
                    )}
                    disabled={courierSalesInvoices.length === 0}
                  >
                    <Printer className="h-4 w-4 ml-2" />
                    تقرير سريع (80mm)
                  </Button>
                  <Button
                    onClick={() => printCourierInvoicePDF(
                      selectedCourierForStatement!.name,
                      selectedCourierForStatement!.phone,
                      courierSalesInvoices.map(inv => ({
                        invoice_number: inv.invoice_number,
                        total_amount: inv.total_amount,
                        delivery_fee: inv.delivery_fee,
                        created_at: inv.created_at,
                        customer_name: inv.customer_name,
                      })),
                      courierPayments
                    )}
                    disabled={courierSalesInvoices.length === 0}
                  >
                    <Printer className="h-4 w-4 ml-2" />
                    فاتورة شاملة (A4)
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
              <DialogTitle>تسجيل دفعة للمندوب: {selectedCourierForPayment?.name}</DialogTitle>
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
