import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { ShoppingCart, Plus, Trash2, Save, Printer, MessageCircle } from "lucide-react";
import { Users, Truck } from "lucide-react";
import { toast } from "sonner";
import { Database } from "@/integrations/supabase/types";
import { printInvoicePDF } from "@/components/invoice/InvoicePDF";

type Product = Database["public"]["Tables"]["products"]["Row"];

interface CartItem {
  product: Product | null; // null for manual items
  productName: string;
  quantity: number;
  unitPrice: number;
  unit: string;
}

const unitLabels: Record<string, string> = {
  kg: "كيلو",
  gram: "جرام",
  liter: "لتر",
  piece: "قطعة",
};

export default function Sales() {
  const { user } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<string>("");
  const [manualProductName, setManualProductName] = useState<string>("");
  const [quantity, setQuantity] = useState<string>("");
  const [unitPrice, setUnitPrice] = useState<string>("");
  const [paidAmount, setPaidAmount] = useState<string>("");
  const [whatsappNumber, setWhatsappNumber] = useState<string>("");
  const [couriers, setCouriers] = useState<{ id: string; name: string }[]>([]);
  const [customers, setCustomers] = useState<{ id: string; name: string; phone: string | null; address: string | null }[]>([]);
  const [selectedCourier, setSelectedCourier] = useState<string>("");
  const [selectedCustomer, setSelectedCustomer] = useState<string>("");
  const [customerName, setCustomerName] = useState<string>("");
  const [deliveryFee, setDeliveryFee] = useState<string>("");
  const [deliveryAddress, setDeliveryAddress] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<string>("cash");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    fetchProducts();
    fetchCouriers();
    fetchCustomers();
  }, []);

  const fetchProducts = async () => {
    try {
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .order("name");

      if (error) throw error;
      setProducts(data || []);
    } catch (error) {
      console.error("Error fetching products:", error);
      toast.error("فشل في تحميل المنتجات");
    } finally {
      setIsLoading(false);
    }
  };

  const fetchCouriers = async () => {
    try {
      const { data, error } = await supabase
        .from("couriers")
        .select("id, name")
        .order("name");
      if (error) throw error;
      setCouriers(data || []);
    } catch (error) {
      console.error("Error fetching couriers:", error);
    }
  };

  const fetchCustomers = async () => {
    try {
      const { data, error } = await supabase
        .from("customers")
        .select("id, name, phone, address")
        .order("name");
      if (error) throw error;
      setCustomers(data || []);
    } catch (error) {
      console.error("Error fetching customers:", error);
    }
  };

  const paymentMethods = [
    { value: "cash", label: "كاش" },
    { value: "vodafone_cash", label: "فودافون كاش" },
    { value: "instapay", label: "انستا باي" },
    { value: "visa", label: "فيزا" },
  ];

  const addToCart = () => {
    const productName = manualProductName.trim();
    const product = selectedProduct ? products.find((p) => p.id === selectedProduct) : null;

    if (!product && !productName) {
      toast.error("يرجى اختيار أو كتابة اسم المنتج");
      return;
    }
    if (!quantity) {
      toast.error("يرجى إدخال الكمية");
      return;
    }

    const qty = parseFloat(quantity);
    const price = parseFloat(unitPrice) || (product ? Number(product.sale_price) : 0);
    const name = product ? product.name : productName;
    const unit = product ? product.unit : "piece";

    // Check stock only for inventory products
    if (product && qty > Number(product.quantity)) {
      toast.error(`الكمية المتاحة: ${product.quantity} فقط`);
      return;
    }

    setCart([
      ...cart,
      {
        product: product || null,
        productName: name,
        quantity: qty,
        unitPrice: price,
        unit,
      },
    ]);

    setSelectedProduct("");
    setManualProductName("");
    setQuantity("");
    setUnitPrice("");
  };

  const removeFromCart = (index: number) => {
    setCart(cart.filter((_, i) => i !== index));
  };

  const totalAmount = cart.reduce(
    (sum, item) => sum + item.quantity * item.unitPrice,
    0
  );

  const remainingAmount = totalAmount - parseFloat(paidAmount || "0");

  const generateInvoiceNumber = async () => {
    const { data } = await supabase
      .from("sales_invoices")
      .select("invoice_number")
      .order("created_at", { ascending: false })
      .limit(1);
    
    let nextNum = 1;
    if (data && data.length > 0) {
      const lastNum = parseInt(data[0].invoice_number, 10);
      if (!isNaN(lastNum)) nextNum = lastNum + 1;
    }
    return nextNum.toString();
  };

  const handleSave = async (shouldPrint = false) => {
    if (cart.length === 0) {
      toast.error("يرجى إضافة منتجات للفاتورة");
      return;
    }

    setIsSaving(true);

    try {
      const invoiceNumber = await generateInvoiceNumber();
      
      const { data: invoice, error: invoiceError } = await supabase
        .from("sales_invoices")
        .insert({
          invoice_number: invoiceNumber,
          total_amount: totalAmount,
          paid_amount: parseFloat(paidAmount || "0"),
          remaining_amount: remainingAmount > 0 ? remainingAmount : 0,
          created_by: user?.id,
          courier_id: selectedCourier || null,
          customer_id: selectedCustomer || null,
          customer_name: customerName || null,
          delivery_fee: parseFloat(deliveryFee || "0"),
          delivery_address: deliveryAddress || null,
          payment_method: paymentMethod,
        })
        .select()
        .single();

      if (invoiceError) throw invoiceError;

      const items = cart.map((item) => ({
        invoice_id: invoice.id,
        product_id: item.product?.id || null,
        quantity: item.quantity,
        unit_price: item.unitPrice,
        total_price: item.quantity * item.unitPrice,
        cost_price: item.product ? Number(item.product.purchase_price) : 0,
      }));

      const { error: itemsError } = await supabase
        .from("sales_invoice_items")
        .insert(items);

      if (itemsError) throw itemsError;

      // Update product quantities only for inventory products
      for (const item of cart) {
        if (item.product) {
          const { error: updateError } = await supabase
            .from("products")
            .update({
              quantity: Number(item.product.quantity) - item.quantity,
            })
            .eq("id", item.product.id);

          if (updateError) throw updateError;
        }
      }

      toast.success("تم حفظ الفاتورة بنجاح");

      if (shouldPrint) {
        const courierObj = selectedCourier ? couriers.find(c => c.id === selectedCourier) : null;
        const customerObj = selectedCustomer ? customers.find(c => c.id === selectedCustomer) : null;
        const finalCustomerName = customerName || customerObj?.name || null;
        const finalCustomerPhone = customerObj?.phone || null;
        
        await printInvoicePDF({
          invoiceNumber: invoiceNumber,
          date: new Date().toLocaleDateString("en-GB"),
          items: cart.map((item) => ({
            name: item.productName,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            total: item.quantity * item.unitPrice,
            unit: item.unit,
          })),
          totalAmount,
          paidAmount: parseFloat(paidAmount || "0"),
          remainingAmount: remainingAmount > 0 ? remainingAmount : 0,
          type: "sales",
          courierName: courierObj?.name || undefined,
          customerName: finalCustomerName || undefined,
          customerPhone: finalCustomerPhone || undefined,
          deliveryAddress: deliveryAddress || undefined,
          deliveryFee: parseFloat(deliveryFee || "0") || undefined,
          paymentMethod: paymentMethod,
        });
      }
      
      setCart([]);
      setPaidAmount("");
      setWhatsappNumber("");
      setSelectedCourier("");
      setSelectedCustomer("");
      setCustomerName("");
      setDeliveryFee("");
      setDeliveryAddress("");
      setPaymentMethod("cash");
      fetchProducts();
    } catch (error) {
      console.error("Error saving invoice:", error);
      toast.error("فشل في حفظ الفاتورة");
    } finally {
      setIsSaving(false);
    }
  };

  const sendWhatsApp = () => {
    if (!whatsappNumber) {
      toast.error("يرجى إدخال رقم الواتساب");
      return;
    }

    const message = `🧾 فاتورة بالهنا والشفا

${cart.map((item) => `• ${item.productName}: ${item.quantity} × ${item.unitPrice} = ${(item.quantity * item.unitPrice).toLocaleString("en-US")}`).join("\n")}

💰 الإجمالي: ${totalAmount.toLocaleString("en-US")}
✅ المدفوع: ${parseFloat(paidAmount || "0").toLocaleString("en-US")}
${remainingAmount > 0 ? `⏳ المتبقي: ${remainingAmount.toLocaleString("en-US")}` : ""}

بالهنا والشفا 🔥`;

    const url = `https://wa.me/${whatsappNumber.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank");
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-foreground">نقطة البيع</h1>
          <p className="text-muted-foreground mt-1">
            إنشاء فاتورة بيع جديدة
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Add Products */}
          <Card className="shadow-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShoppingCart className="h-5 w-5" />
                إضافة منتجات
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>المنتج من المخزون (اختياري)</Label>
                <Select value={selectedProduct} onValueChange={(val) => {
                  setSelectedProduct(val);
                  const product = products.find(p => p.id === val);
                  if (product) {
                    setUnitPrice(product.sale_price?.toString() || "");
                    setManualProductName("");
                  }
                }}>
                  <SelectTrigger>
                    <SelectValue placeholder="اختر من المخزون" />
                  </SelectTrigger>
                  <SelectContent>
                    {products.map((product) => (
                      <SelectItem key={product.id} value={product.id}>
                        {product.name} ({Number(product.quantity)} {unitLabels[product.unit]})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {!selectedProduct && (
                <div className="space-y-2">
                  <Label>أو اكتب اسم المنتج</Label>
                  <Input
                    value={manualProductName}
                    onChange={(e) => {
                      setManualProductName(e.target.value);
                      setSelectedProduct("");
                    }}
                    placeholder="اكتب اسم المنتج يدوياً"
                  />
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                <div className="space-y-1 min-w-0">
                  <Label className="text-[11px] sm:text-xs whitespace-nowrap break-keep">الكمية</Label>
                  <Input
                    type="number"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    placeholder="0"
                    min="0"
                    step="0.001"
                  />
                </div>
                <div className="space-y-1 min-w-0">
                  <Label className="text-[11px] sm:text-xs whitespace-nowrap break-keep">السعر</Label>
                  <Input
                    type="number"
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    placeholder="0.00"
                    min="0"
                    step="0.01"
                  />
                </div>
                <div className="space-y-1 min-w-0">
                  <Label className="text-[11px] sm:text-xs whitespace-nowrap break-keep">الإجمالي</Label>
                  <Input
                    type="text"
                    readOnly
                    value={quantity && unitPrice ? (parseFloat(quantity) * parseFloat(unitPrice)).toLocaleString("en-US") : "0"}
                    className="bg-muted"
                  />
                </div>
              </div>

              <Button onClick={addToCart} className="w-full">
                <Plus className="h-4 w-4 ml-2" />
                إضافة للفاتورة
              </Button>
            </CardContent>
          </Card>

          {/* Cart */}
          <Card className="shadow-card">
            <CardHeader>
              <CardTitle>الفاتورة</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {cart.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">
                  لم تتم إضافة منتجات بعد
                </p>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <Table className="min-w-[560px]">
                      <TableHeader>
                        <TableRow>
                          <TableHead className="whitespace-nowrap">المنتج</TableHead>
                          <TableHead className="whitespace-nowrap">الكمية</TableHead>
                          <TableHead className="whitespace-nowrap">السعر</TableHead>
                          <TableHead className="whitespace-nowrap">الإجمالي</TableHead>
                          <TableHead></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {cart.map((item, index) => (
                          <TableRow key={index}>
                            <TableCell>{item.productName}</TableCell>
                            <TableCell>{item.quantity}</TableCell>
                            <TableCell>{item.unitPrice}</TableCell>
                            <TableCell>
                              {(item.quantity * item.unitPrice).toLocaleString("en-US")}
                            </TableCell>
                            <TableCell>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="text-destructive"
                                onClick={() => removeFromCart(index)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>

                  <div className="border-t pt-4 space-y-3">
                    <div className="flex justify-between text-xl font-bold">
                      <span>الإجمالي:</span>
                      <span className="text-primary">{totalAmount.toLocaleString("en-US")}</span>
                    </div>

                    <div className="space-y-2">
                      <Label>المبلغ المدفوع</Label>
                      <Input
                        type="number"
                        value={paidAmount}
                        onChange={(e) => setPaidAmount(e.target.value)}
                        placeholder="0.00"
                        min="0"
                        step="0.01"
                      />
                    </div>

                    <div className="flex justify-between text-lg">
                      <span>المتبقي:</span>
                      <span className={remainingAmount > 0 ? "text-destructive" : "text-success"}>
                        {remainingAmount > 0 ? remainingAmount.toLocaleString("en-US") : 0}
                      </span>
                    </div>

                    <div className="space-y-2">
                      <Label className="flex items-center gap-1">
                        <Users className="h-4 w-4" />
                        العميل
                      </Label>
                      <Select value={selectedCustomer} onValueChange={(val) => {
                        setSelectedCustomer(val);
                        if (val) {
                          const customer = customers.find(c => c.id === val);
                          if (customer?.phone) {
                            setWhatsappNumber(customer.phone);
                          }
                          if (customer?.address) {
                            setDeliveryAddress(customer.address);
                          }
                        }
                      }}>
                        <SelectTrigger>
                          <SelectValue placeholder="اختر عميل أو اكتب اسم جديد" />
                        </SelectTrigger>
                        <SelectContent>
                          {customers.map((customer) => (
                            <SelectItem key={customer.id} value={customer.id}>
                              {customer.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Input
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="أو أكتب اسم عميل جديد"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>عنوان التوصيل</Label>
                      <textarea
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        placeholder="أدخل عنوان التوصيل"
                        rows={2}
                        className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-base ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm resize-none"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label className="flex items-center gap-1">
                        <Truck className="h-4 w-4" />
                        المندوب
                      </Label>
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

                    {selectedCourier && (
                      <div className="space-y-2">
                        <Label>سعر التوصيل</Label>
                        <Input
                          type="number"
                          value={deliveryFee}
                          onChange={(e) => setDeliveryFee(e.target.value)}
                          placeholder="0.00"
                          min="0"
                          step="0.01"
                        />
                      </div>
                    )}

                    <div className="space-y-2">
                      <Label>طريقة الدفع</Label>
                      <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {paymentMethods.map((method) => (
                            <SelectItem key={method.value} value={method.value}>
                              {method.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label>رقم واتساب العميل (اختياري)</Label>
                      <Input
                        value={whatsappNumber}
                        onChange={(e) => setWhatsappNumber(e.target.value)}
                        placeholder="01xxxxxxxxx"
                        dir="ltr"
                      />
                    </div>

                    <div className="flex gap-2">
                      <Button
                        onClick={() => handleSave(false)}
                        className="flex-1"
                        disabled={isSaving}
                      >
                        <Save className="h-4 w-4 ml-2" />
                        {isSaving ? "جاري الحفظ..." : "حفظ"}
                      </Button>
                      <Button
                        onClick={() => handleSave(true)}
                        variant="outline"
                        disabled={isSaving}
                        title="حفظ وطباعة"
                      >
                        <Printer className="h-4 w-4" />
                      </Button>
                      {whatsappNumber && (
                        <Button variant="outline" onClick={sendWhatsApp}>
                          <MessageCircle className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppLayout>
  );
}
