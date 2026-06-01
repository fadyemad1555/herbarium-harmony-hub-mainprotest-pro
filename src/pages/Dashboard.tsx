import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  TrendingUp,
  TrendingDown,
  Package,
  Receipt,
  DollarSign,
  AlertTriangle,
} from "lucide-react";

interface DashboardStats {
  todaySales: number;
  todayProfit: number;
  todayInvoices: number;
  lowStockProducts: Array<{
    id: string;
    name: string;
    quantity: number;
    min_quantity: number;
  }>;
  topProducts: Array<{
    name: string;
    totalSold: number;
  }>;
}

const categoryLabels: Record<string, string> = {
  herbs: "أعشاب",
  spices: "توابل",
  oils: "زيوت",
  incense: "بخور",
};

export default function Dashboard() {
  const { isAdmin } = useAuth();
  const [stats, setStats] = useState<DashboardStats>({
    todaySales: 0,
    todayProfit: 0,
    todayInvoices: 0,
    lowStockProducts: [],
    topProducts: [],
  });
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetchDashboardStats();
  }, []);

  const fetchDashboardStats = async () => {
    try {
      const today = new Date().toISOString().split("T")[0];

      const { data: salesData } = await supabase
        .from("sales_invoices")
        .select("total_amount, paid_amount")
        .gte("created_at", `${today}T00:00:00`)
        .lte("created_at", `${today}T23:59:59`);

      const todaySales = salesData?.reduce((sum, inv) => sum + Number(inv.total_amount), 0) || 0;
      const todayInvoices = salesData?.length || 0;

      const { data: lowStockData } = await supabase
        .from("products")
        .select("id, name, quantity, min_quantity")
        .filter("quantity", "lte", supabase.rpc ? "min_quantity" : 5);

      const { data: allProducts } = await supabase
        .from("products")
        .select("id, name, quantity, min_quantity");

      const lowStockProducts = allProducts?.filter(
        (p) => Number(p.quantity) <= Number(p.min_quantity)
      ) || [];

      let todayProfit = 0;
      if (isAdmin && salesData) {
        const { data: salesItems } = await supabase
          .from("sales_invoice_items")
          .select("total_price, cost_price, invoice_id")
          .in("invoice_id", salesData.map((s: any) => s.id) || []);

        todayProfit = salesItems?.reduce(
          (sum, item) => sum + (Number(item.total_price) - Number(item.cost_price) * 1),
          0
        ) || 0;
      }

      setStats({
        todaySales,
        todayProfit,
        todayInvoices,
        lowStockProducts: lowStockProducts.slice(0, 5),
        topProducts: [],
      });
    } catch (error) {
      console.error("Error fetching dashboard stats:", error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-foreground">لوحة التحكم</h1>
          <p className="text-muted-foreground mt-1">نظرة عامة على نشاط اليوم</p>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card className="shadow-card">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                مبيعات اليوم
              </CardTitle>
              <DollarSign className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {stats.todaySales.toLocaleString("en-US")}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {stats.todayInvoices} فاتورة
              </p>
            </CardContent>
          </Card>

          {isAdmin && (
            <Card className="shadow-card">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  أرباح اليوم
                </CardTitle>
                <TrendingUp className="h-4 w-4 text-success" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-success">
                  {stats.todayProfit.toLocaleString("en-US")}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  صافي الربح
                </p>
              </CardContent>
            </Card>
          )}

          <Card className="shadow-card">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                فواتير اليوم
              </CardTitle>
              <Receipt className="h-4 w-4 text-secondary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.todayInvoices}</div>
              <p className="text-xs text-muted-foreground mt-1">فاتورة بيع</p>
            </CardContent>
          </Card>

          <Card className="shadow-card">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                تنبيهات المخزون
              </CardTitle>
              <AlertTriangle className="h-4 w-4 text-warning" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-warning">
                {stats.lowStockProducts.length}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                منتج يحتاج إعادة تخزين
              </p>
            </CardContent>
          </Card>
        </div>

        {stats.lowStockProducts.length > 0 && (
          <Card className="shadow-card border-warning/50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-warning">
                <AlertTriangle className="h-5 w-5" />
                تنبيهات المخزون المنخفض
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {stats.lowStockProducts.map((product) => (
                  <div
                    key={product.id}
                    className="flex items-center justify-between p-3 rounded-lg bg-warning/10"
                  >
                    <div>
                      <p className="font-medium">{product.name}</p>
                      <p className="text-sm text-muted-foreground">
                        الحد الأدنى: {product.min_quantity}
                      </p>
                    </div>
                    <Badge variant="destructive">
                      المتبقي: {product.quantity}
                    </Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          <Card className="shadow-card">
            <CardHeader>
              <CardTitle>إجراءات سريعة</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              <a
                href="/sales"
                className="flex items-center gap-3 p-3 rounded-lg hover:bg-muted transition-colors"
              >
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Receipt className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="font-medium">فاتورة بيع جديدة</p>
                  <p className="text-sm text-muted-foreground">
                    إنشاء فاتورة بيع سريعة
                  </p>
                </div>
              </a>
              <a
                href="/inventory"
                className="flex items-center gap-3 p-3 rounded-lg hover:bg-muted transition-colors"
              >
                <div className="w-10 h-10 rounded-lg bg-secondary/10 flex items-center justify-center">
                  <Package className="h-5 w-5 text-secondary" />
                </div>
                <div>
                  <p className="font-medium">عرض المخزون</p>
                  <p className="text-sm text-muted-foreground">
                    مراجعة الأصناف والكميات
                  </p>
                </div>
              </a>
            </CardContent>
          </Card>

          <Card className="shadow-card">
            <CardHeader>
              <CardTitle>معلومات النظام</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">الإصدار</span>
                  <span className="font-medium">1.0.0</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">آخر تحديث</span>
                  <span className="font-medium">
                    {new Date().toLocaleDateString("en-GB")}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">الحالة</span>
                  <Badge className="bg-success">متصل</Badge>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </AppLayout>
  );
}
