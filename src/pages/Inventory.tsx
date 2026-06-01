import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Package, Search, AlertTriangle, Trash2, Edit } from "lucide-react";
import { Database } from "@/integrations/supabase/types";
import { toast } from "sonner";

type Product = Database["public"]["Tables"]["products"]["Row"];
type Category = Database["public"]["Tables"]["categories"]["Row"];

const unitLabels: Record<string, string> = {
  kg: "كيلو",
  gram: "جرام",
  liter: "لتر",
  piece: "قطعة",
};

export default function Inventory() {
  const { isAdmin } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [filteredProducts, setFilteredProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [deleteProduct, setDeleteProduct] = useState<Product | null>(null);

  // Edit state
  const [editProduct, setEditProduct] = useState<Product | null>(null);
  const [editName, setEditName] = useState("");
  const [editQuantity, setEditQuantity] = useState("");
  const [editPurchasePrice, setEditPurchasePrice] = useState("");
  const [editSalePrice, setEditSalePrice] = useState("");
  const [editMinQuantity, setEditMinQuantity] = useState("");
  const [editUnit, setEditUnit] = useState("");
  const [editCategoryId, setEditCategoryId] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    fetchProducts();
    fetchCategories();
  }, []);

  useEffect(() => {
    filterProducts();
  }, [products, searchTerm, categoryFilter]);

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
    } finally {
      setIsLoading(false);
    }
  };

  const fetchCategories = async () => {
    try {
      const { data, error } = await supabase
        .from("categories")
        .select("*")
        .order("name");
      if (error) throw error;
      setCategories(data || []);
    } catch (error) {
      console.error("Error fetching categories:", error);
    }
  };

  const getCategoryName = (categoryId: string | null) => {
    if (!categoryId) return "-";
    const cat = categories.find((c) => c.id === categoryId);
    return cat?.name || "-";
  };

  const filterProducts = () => {
    let filtered = [...products];

    if (searchTerm) {
      filtered = filtered.filter((p) =>
        p.name.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    if (categoryFilter !== "all") {
      filtered = filtered.filter((p) => p.category_id === categoryFilter);
    }

    setFilteredProducts(filtered);
  };

  const handleDeleteProduct = async () => {
    if (!deleteProduct) return;
    try {
      const { error } = await supabase
        .from("products")
        .delete()
        .eq("id", deleteProduct.id);

      if (error) throw error;
      toast.success("تم حذف المنتج بنجاح");
      setDeleteProduct(null);
      fetchProducts();
    } catch (error) {
      console.error("Error deleting product:", error);
      toast.error("فشل في حذف المنتج. قد يكون مرتبطاً بفواتير.");
    }
  };

  const openEditDialog = (product: Product) => {
    setEditProduct(product);
    setEditName(product.name);
    setEditQuantity(Number(product.quantity).toString());
    setEditPurchasePrice(Number(product.purchase_price).toString());
    setEditSalePrice(Number(product.sale_price).toString());
    setEditMinQuantity(Number(product.min_quantity).toString());
    setEditUnit(product.unit);
    setEditCategoryId(product.category_id || "");
  };

  const handleSaveEdit = async () => {
    if (!editProduct || !editName.trim()) {
      toast.error("يرجى إدخال اسم المنتج");
      return;
    }

    setIsSaving(true);
    try {
      const { error } = await supabase
        .from("products")
        .update({
          name: editName.trim(),
          quantity: parseFloat(editQuantity) || 0,
          purchase_price: parseFloat(editPurchasePrice) || 0,
          sale_price: parseFloat(editSalePrice) || 0,
          min_quantity: parseFloat(editMinQuantity) || 5,
          unit: editUnit as any,
          category_id: editCategoryId || null,
        })
        .eq("id", editProduct.id);

      if (error) throw error;
      toast.success("تم تحديث المنتج بنجاح");
      setEditProduct(null);
      fetchProducts();
    } catch (error) {
      console.error("Error updating product:", error);
      toast.error("فشل في تحديث المنتج");
    } finally {
      setIsSaving(false);
    }
  };

  const isLowStock = (product: Product) =>
    Number(product.quantity) <= Number(product.min_quantity);

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-foreground">المخزون</h1>
            <p className="text-muted-foreground mt-1">
              إدارة ومتابعة جميع الأصناف
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-sm">
              <Package className="h-4 w-4 ml-1" />
              {products.length} صنف
            </Badge>
          </div>
        </div>

        {/* Filters */}
        <Card className="shadow-card">
          <CardContent className="pt-6">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute right-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="البحث عن منتج..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pr-10"
                />
              </div>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="w-full sm:w-48">
                  <SelectValue placeholder="الفئة" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">جميع الأقسام</SelectItem>
                  {categories.map((cat) => (
                    <SelectItem key={cat.id} value={cat.id}>
                      {cat.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Products Table */}
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle>قائمة المنتجات</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="text-center py-8 text-muted-foreground">
                جاري التحميل...
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                {products.length === 0
                  ? "لا توجد منتجات بعد"
                  : "لا توجد نتائج للبحث"}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>المنتج</TableHead>
                      <TableHead>الفئة</TableHead>
                      <TableHead>الكمية</TableHead>
                      <TableHead>الوحدة</TableHead>
                      <TableHead>سعر الشراء</TableHead>
                      <TableHead>سعر البيع</TableHead>
                      <TableHead>الحالة</TableHead>
                      {isAdmin && <TableHead>إجراءات</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredProducts.map((product) => (
                      <TableRow key={product.id}>
                        <TableCell className="font-medium">
                          {product.name}
                        </TableCell>
                        <TableCell>
                          {getCategoryName(product.category_id)}
                        </TableCell>
                        <TableCell
                          className={
                            isLowStock(product) ? "text-destructive font-bold" : ""
                          }
                        >
                          {Number(product.quantity).toLocaleString("en-US")}
                        </TableCell>
                        <TableCell>{unitLabels[product.unit]}</TableCell>
                        <TableCell>
                          {Number(product.purchase_price).toLocaleString("en-US")}
                        </TableCell>
                        <TableCell>
                          {Number(product.sale_price).toLocaleString("en-US")}
                        </TableCell>
                        <TableCell>
                          {isLowStock(product) ? (
                            <Badge variant="destructive" className="gap-1">
                              <AlertTriangle className="h-3 w-3" />
                              مخزون منخفض
                            </Badge>
                          ) : (
                            <Badge className="bg-success">متوفر</Badge>
                          )}
                        </TableCell>
                        {isAdmin && (
                          <TableCell>
                            <div className="flex gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => openEditDialog(product)}
                                title="تعديل المنتج"
                              >
                                <Edit className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="text-destructive"
                                onClick={() => setDeleteProduct(product)}
                                title="حذف المنتج"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Edit Dialog */}
        <Dialog open={!!editProduct} onOpenChange={(open) => !open && setEditProduct(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>تعديل المنتج</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>اسم المنتج</Label>
                <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>الكمية</Label>
                  <Input type="number" value={editQuantity} onChange={(e) => setEditQuantity(e.target.value)} min="0" step="0.001" />
                </div>
                <div className="space-y-2">
                  <Label>الحد الأدنى</Label>
                  <Input type="number" value={editMinQuantity} onChange={(e) => setEditMinQuantity(e.target.value)} min="0" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>سعر الشراء</Label>
                  <Input type="number" value={editPurchasePrice} onChange={(e) => setEditPurchasePrice(e.target.value)} min="0" step="0.01" />
                </div>
                <div className="space-y-2">
                  <Label>سعر البيع</Label>
                  <Input type="number" value={editSalePrice} onChange={(e) => setEditSalePrice(e.target.value)} min="0" step="0.01" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>الوحدة</Label>
                  <Select value={editUnit} onValueChange={setEditUnit}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="kg">كيلو</SelectItem>
                      <SelectItem value="gram">جرام</SelectItem>
                      <SelectItem value="liter">لتر</SelectItem>
                      <SelectItem value="piece">قطعة</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>القسم</Label>
                  <Select value={editCategoryId} onValueChange={setEditCategoryId}>
                    <SelectTrigger>
                      <SelectValue placeholder="اختر القسم" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((cat) => (
                        <SelectItem key={cat.id} value={cat.id}>
                          {cat.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <Button onClick={handleSaveEdit} className="w-full" disabled={isSaving}>
                {isSaving ? "جاري الحفظ..." : "حفظ التعديلات"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Delete Confirmation */}
        <AlertDialog open={!!deleteProduct} onOpenChange={(open) => !open && setDeleteProduct(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>تأكيد حذف المنتج</AlertDialogTitle>
              <AlertDialogDescription>
                هل أنت متأكد من حذف المنتج "{deleteProduct?.name}"؟ لا يمكن التراجع عن هذا الإجراء.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className="flex-row-reverse gap-2">
              <AlertDialogCancel>إلغاء</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleDeleteProduct}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                حذف
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </AppLayout>
  );
}
