import { useEffect, useState, useMemo } from "react";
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
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ShoppingCart, Plus, Trash2, Save, ChevronsUpDown, Check } from "lucide-react";
import { toast } from "sonner";
import { Database, Constants } from "@/integrations/supabase/types";
import { cn } from "@/lib/utils";

type Product = Database["public"]["Tables"]["products"]["Row"];
type Supplier = Database["public"]["Tables"]["suppliers"]["Row"];
type ProductCategory = Database["public"]["Enums"]["product_category"];
type ProductUnit = Database["public"]["Enums"]["product_unit"];

interface CartItem {
  productId?: string; // existing product id
  productName: string;
  quantity: number;
  unitPrice: number;
  salePrice: number;
  isNew: boolean;
  category?: ProductCategory;
  unit?: ProductUnit;
}

const categoryLabels: Record<ProductCategory, string> = {
  herbs: "أعشاب",
  spices: "توابل",
  oils: "زيوت",
  incense: "بخور",
};

const unitLabels: Record<ProductUnit, string> = {
  kg: "كيلوجرام",
  gram: "جرام",
  liter: "لتر",
  piece: "قطعة",
};

export default function Purchases() {
  const { isAdmin, user } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedSupplier, setSelectedSupplier] = useState<string>("");
  
  // Product input states
  const [productInputValue, setProductInputValue] = useState<string>("");
  const [productPopoverOpen, setProductPopoverOpen] = useState(false);
  const [selectedExistingProduct, setSelectedExistingProduct] = useState<Product | null>(null);
  
  const [quantity, setQuantity] = useState<string>("");
  const [unitPrice, setUnitPrice] = useState<string>("");
  const [salePrice, setSalePrice] = useState<string>("");
  const [paidAmount, setPaidAmount] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<string>("cash");
  
  // New product fields
  const [newProductCategory, setNewProductCategory] = useState<ProductCategory>("herbs");
  const [newProductUnit, setNewProductUnit] = useState<ProductUnit>("kg");
  
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const paymentMethods = [
    { value: "cash", label: "كاش" },
    { value: "vodafone_cash", label: "فودافون كاش" },
    { value: "instapay", label: "انستا باي" },
    { value: "visa", label: "فيزا" },
  ];

  // Check if the input matches an existing product
  const isNewProduct = useMemo(() => {
    if (!productInputValue.trim()) return false;
    return !products.some(
      (p) => p.name.toLowerCase() === productInputValue.toLowerCase()
    );
  }, [productInputValue, products]);

  // Filter products based on input
  const filteredProducts = useMemo(() => {
    if (!productInputValue.trim()) return products;
    return products.filter((p) =>
      p.name.toLowerCase().includes(productInputValue.toLowerCase())
    );
  }, [productInputValue, products]);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [productsRes, suppliersRes] = await Promise.all([
        supabase.from("products").select("*").order("name"),
        supabase.from("suppliers").select("*").order("name"),
      ]);

      if (productsRes.error) throw productsRes.error;
      if (suppliersRes.error) throw suppliersRes.error;

      setProducts(productsRes.data || []);
      setSuppliers(suppliersRes.data || []);
    } catch (error) {
      console.error("Error fetching data:", error);
      toast.error("فشل في تحميل البيانات");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectProduct = (product: Product) => {
    setSelectedExistingProduct(product);
    setProductInputValue(product.name);
    setUnitPrice(product.purchase_price?.toString() || "");
    setSalePrice(product.sale_price?.toString() || "");
    setNewProductUnit(product.unit);
    setNewProductCategory(product.category);
    setProductPopoverOpen(false);
  };

  const addToCart = () => {
    if (!productInputValue.trim() || !quantity || !unitPrice) {
      toast.error("يرجى ملء جميع الحقول المطلوبة");
      return;
    }

    if (isNewProduct && !salePrice) {
      toast.error("يرجى إدخال سعر البيع للمنتج الجديد");
      return;
    }

    const productName = productInputValue.trim();
    
    // Check if this product name is already in cart
    const existingCartIndex = cart.findIndex(
      (item) => item.productName.toLowerCase() === productName.toLowerCase()
    );

    if (existingCartIndex >= 0) {
      const updatedCart = [...cart];
      updatedCart[existingCartIndex].quantity += parseFloat(quantity);
      setCart(updatedCart);
    } else {
      const newItem: CartItem = {
        productName,
        quantity: parseFloat(quantity),
        unitPrice: parseFloat(unitPrice),
        salePrice: parseFloat(salePrice || "0"),
        isNew: isNewProduct,
        category: newProductCategory,
        unit: newProductUnit,
      };

      if (selectedExistingProduct && !isNewProduct) {
        newItem.productId = selectedExistingProduct.id;
        // use typed sale price if provided, otherwise keep existing
        if (!salePrice) {
          newItem.salePrice = selectedExistingProduct.sale_price;
        }
      }

      setCart([...cart, newItem]);
    }

    // Reset form
    setProductInputValue("");
    setSelectedExistingProduct(null);
    setQuantity("");
    setUnitPrice("");
    setSalePrice("");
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
      .from("purchase_invoices")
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

  const handleSave = async () => {
    if (!selectedSupplier) {
      toast.error("يرجى اختيار المورد");
      return;
    }

    if (cart.length === 0) {
      toast.error("يرجى إضافة منتجات للفاتورة");
      return;
    }

    setIsSaving(true);

    try {
      // First, create any new products
      const newProducts = cart.filter((item) => item.isNew);
      const createdProductsMap: Record<string, string> = {};

      for (const item of newProducts) {
        const { data: newProduct, error: productError } = await supabase
          .from("products")
          .insert({
            name: item.productName,
            category: item.category!,
            unit: item.unit!,
            purchase_price: item.unitPrice,
            sale_price: item.salePrice,
            quantity: 0, // Will be updated after invoice is created
          })
          .select()
          .single();

        if (productError) throw productError;
        createdProductsMap[item.productName.toLowerCase()] = newProduct.id;
      }

      // Create invoice
      const { data: invoice, error: invoiceError } = await supabase
        .from("purchase_invoices")
        .insert({
          invoice_number: await generateInvoiceNumber(),
          supplier_id: selectedSupplier,
          total_amount: totalAmount,
          paid_amount: parseFloat(paidAmount || "0"),
          remaining_amount: remainingAmount > 0 ? remainingAmount : 0,
          created_by: user?.id,
          payment_method: paymentMethod,
        })
        .select()
        .single();

      if (invoiceError) throw invoiceError;

      // Create invoice items and update product quantities
      for (const item of cart) {
        const productId = item.productId || createdProductsMap[item.productName.toLowerCase()];
        
        // Insert invoice item
        const { error: itemError } = await supabase
          .from("purchase_invoice_items")
          .insert({
            invoice_id: invoice.id,
            product_id: productId,
            quantity: item.quantity,
            unit_price: item.unitPrice,
            total_price: item.quantity * item.unitPrice,
          });

        if (itemError) throw itemError;

        // Get current product quantity
        const { data: currentProduct, error: getError } = await supabase
          .from("products")
          .select("quantity")
          .eq("id", productId)
          .single();

        if (getError) throw getError;

        // Update product quantity, purchase price, sale price, and unit
        const updatePayload: any = {
          quantity: Number(currentProduct.quantity) + item.quantity,
          purchase_price: item.unitPrice,
        };
        if (item.salePrice && item.salePrice > 0) {
          updatePayload.sale_price = item.salePrice;
        }
        if (item.unit) {
          updatePayload.unit = item.unit;
        }
        const { error: updateError } = await supabase
          .from("products")
          .update(updatePayload)
          .eq("id", productId);

        if (updateError) throw updateError;
      }

      toast.success("تم حفظ الفاتورة بنجاح وإضافة المنتجات للمخزون");
      
      // Reset form
      setCart([]);
      setSelectedSupplier("");
      setPaidAmount("");
      fetchData();
    } catch (error) {
      console.error("Error saving invoice:", error);
      toast.error("فشل في حفظ الفاتورة");
    } finally {
      setIsSaving(false);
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
        <div>
          <h1 className="text-3xl font-bold text-foreground">فواتير المشتريات</h1>
          <p className="text-muted-foreground mt-1">
            إنشاء فاتورة شراء جديدة - يمكنك كتابة اسم منتج جديد أو اختيار منتج موجود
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
                <Label>المورد *</Label>
                <Select value={selectedSupplier} onValueChange={setSelectedSupplier}>
                  <SelectTrigger>
                    <SelectValue placeholder="اختر المورد" />
                  </SelectTrigger>
                  <SelectContent>
                    {suppliers.map((supplier) => (
                      <SelectItem key={supplier.id} value={supplier.id}>
                        {supplier.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Product Input - Combobox style */}
              <div className="space-y-2">
                <Label>اسم المنتج *</Label>
                <Popover open={productPopoverOpen} onOpenChange={setProductPopoverOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      role="combobox"
                      aria-expanded={productPopoverOpen}
                      className="w-full justify-between font-normal"
                    >
                      {productInputValue || "اكتب اسم المنتج أو اختر من القائمة..."}
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-full p-0" align="start">
                    <Command>
                      <CommandInput 
                        placeholder="ابحث أو اكتب اسم منتج جديد..." 
                        value={productInputValue}
                        onValueChange={setProductInputValue}
                      />
                      <CommandList>
                        <CommandEmpty>
                          {productInputValue.trim() ? (
                            <div className="p-2 text-sm">
                              <span className="text-primary font-medium">+ إضافة منتج جديد: </span>
                              <span>"{productInputValue}"</span>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="w-full mt-2"
                                onClick={() => setProductPopoverOpen(false)}
                              >
                                <Check className="h-4 w-4 ml-2" />
                                تأكيد الإضافة
                              </Button>
                            </div>
                          ) : (
                            <p className="text-muted-foreground">اكتب اسم المنتج...</p>
                          )}
                        </CommandEmpty>
                        <CommandGroup>
                          {filteredProducts.map((product) => (
                            <CommandItem
                              key={product.id}
                              value={product.name}
                              onSelect={() => handleSelectProduct(product)}
                            >
                              <Check
                                className={cn(
                                  "ml-2 h-4 w-4",
                                  selectedExistingProduct?.id === product.id
                                    ? "opacity-100"
                                    : "opacity-0"
                                )}
                              />
                              <div className="flex-1">
                                <span>{product.name}</span>
                                <span className="text-muted-foreground text-xs mr-2">
                                  ({categoryLabels[product.category]} - {product.quantity} {unitLabels[product.unit]})
                                </span>
                              </div>
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
                
                {isNewProduct && productInputValue.trim() && (
                  <p className="text-xs text-primary">
                    ⚡ منتج جديد - سيتم إضافته للمخزون تلقائياً
                  </p>
                )}
              </div>

              {/* Category and unit selectors - always visible for new products */}
              {isNewProduct && productInputValue.trim() && (
                <div className="grid grid-cols-2 gap-4 p-3 bg-muted/50 rounded-lg border border-dashed">
                  <div className="space-y-2">
                    <Label className="text-xs">الفئة *</Label>
                    <Select 
                      value={newProductCategory} 
                      onValueChange={(val) => setNewProductCategory(val as ProductCategory)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Constants.public.Enums.product_category.map((cat) => (
                          <SelectItem key={cat} value={cat}>
                            {categoryLabels[cat]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs">الوحدة *</Label>
                    <Select 
                      value={newProductUnit} 
                      onValueChange={(val) => setNewProductUnit(val as ProductUnit)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Constants.public.Enums.product_unit.map((unit) => (
                          <SelectItem key={unit} value={unit}>
                            {unitLabels[unit]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>الكمية *</Label>
                  <Input
                    type="number"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    placeholder="0"
                    min="0"
                    step="0.001"
                  />
                </div>
                <div className="space-y-2">
                  <Label>الوحدة *</Label>
                  <Select 
                    value={newProductUnit} 
                    onValueChange={(val) => setNewProductUnit(val as ProductUnit)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Constants.public.Enums.product_unit.map((unit) => (
                        <SelectItem key={unit} value={unit}>
                          {unitLabels[unit]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>سعر الشراء *</Label>
                  <Input
                    type="number"
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    placeholder="0.00"
                    min="0"
                    step="0.01"
                  />
                </div>
                <div className="space-y-2">
                  <Label>سعر البيع {isNewProduct && "*"}</Label>
                  <Input
                    type="number"
                    value={salePrice}
                    onChange={(e) => setSalePrice(e.target.value)}
                    placeholder="0.00"
                    min="0"
                    step="0.01"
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
              <CardTitle>تفاصيل الفاتورة</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {cart.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">
                  لم تتم إضافة منتجات بعد
                </p>
              ) : (
                <>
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
                      {cart.map((item, index) => (
                        <TableRow key={index}>
                          <TableCell>
                            <div className="flex flex-col">
                              <span>{item.productName}</span>
                              {item.isNew && (
                                <span className="text-xs text-primary">جديد ⚡</span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>{item.quantity}</TableCell>
                          <TableCell>{item.unitPrice} ج.م</TableCell>
                          <TableCell>
                            {(item.quantity * item.unitPrice).toLocaleString("ar-EG")} ج.م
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

                  <div className="border-t pt-4 space-y-3">
                    <div className="flex justify-between text-lg font-bold">
                      <span>الإجمالي:</span>
                      <span>{totalAmount.toLocaleString("ar-EG")} ج.م</span>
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
                        {remainingAmount > 0 ? remainingAmount.toLocaleString("ar-EG") : 0} ج.م
                      </span>
                    </div>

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

                    <Button
                      onClick={handleSave}
                      className="w-full"
                      disabled={isSaving}
                    >
                      <Save className="h-4 w-4 ml-2" />
                      {isSaving ? "جاري الحفظ..." : "حفظ الفاتورة"}
                    </Button>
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
