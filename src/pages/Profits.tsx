import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TrendingUp, TrendingDown, DollarSign, Receipt, Wallet } from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
} from "recharts";

interface ProfitData {
  totalSales: number;
  totalCost: number;
  totalExpenses: number;
  netProfit: number;
  invoiceCount: number;
}

export default function Profits() {
  const { isAdmin } = useAuth();
  const [period, setPeriod] = useState<string>("today");
  const [profitData, setProfitData] = useState<ProfitData>({
    totalSales: 0,
    totalCost: 0,
    totalExpenses: 0,
    netProfit: 0,
    invoiceCount: 0,
  });
  const [chartData, setChartData] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetchProfitData();
  }, [period]);

  const getDateRange = () => {
    const now = new Date();
    let startDate: string;
    let endDate = now.toISOString();

    switch (period) {
      case "today":
        startDate = new Date(now.setHours(0, 0, 0, 0)).toISOString();
        break;
      case "week":
        const weekAgo = new Date(now);
        weekAgo.setDate(weekAgo.getDate() - 7);
        startDate = weekAgo.toISOString();
        break;
      case "month":
        const monthAgo = new Date(now);
        monthAgo.setMonth(monthAgo.getMonth() - 1);
        startDate = monthAgo.toISOString();
        break;
      case "year":
        const yearAgo = new Date(now);
        yearAgo.setFullYear(yearAgo.getFullYear() - 1);
        startDate = yearAgo.toISOString();
        break;
      default:
        startDate = new Date(now.setHours(0, 0, 0, 0)).toISOString();
    }

    return { startDate, endDate };
  };

  const fetchProfitData = async () => {
    setIsLoading(true);
    try {
      const { startDate, endDate } = getDateRange();

      // Fetch sales invoices
      const { data: salesData } = await supabase
        .from("sales_invoices")
        .select("id, total_amount, created_at")
        .gte("created_at", startDate)
        .lte("created_at", endDate);

      const totalSales = salesData?.reduce((sum, inv) => sum + Number(inv.total_amount), 0) || 0;
      const invoiceCount = salesData?.length || 0;

      // Fetch sales items for cost calculation
      let totalCost = 0;
      if (salesData && salesData.length > 0) {
        const { data: salesItems } = await supabase
          .from("sales_invoice_items")
          .select("cost_price, quantity")
          .in("invoice_id", salesData.map((s) => s.id));

        totalCost = salesItems?.reduce(
          (sum, item) => sum + Number(item.cost_price) * Number(item.quantity),
          0
        ) || 0;
      }

      // Fetch expenses
      const { data: expensesData } = await supabase
        .from("expenses")
        .select("amount, expense_date")
        .gte("expense_date", startDate.split("T")[0])
        .lte("expense_date", endDate.split("T")[0]);

      const totalExpenses = expensesData?.reduce((sum, exp) => sum + Number(exp.amount), 0) || 0;

      const netProfit = totalSales - totalCost - totalExpenses;

      setProfitData({
        totalSales,
        totalCost,
        totalExpenses,
        netProfit,
        invoiceCount,
      });

      // Generate chart data
      generateChartData(salesData || [], expensesData || []);
    } catch (error) {
      console.error("Error fetching profit data:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const generateChartData = (sales: any[], expenses: any[]) => {
    const dataMap = new Map<string, { date: string; sales: number; expenses: number }>();

    sales.forEach((sale) => {
      const date = new Date(sale.created_at).toLocaleDateString("en-GB");
      const existing = dataMap.get(date) || { date, sales: 0, expenses: 0 };
      existing.sales += Number(sale.total_amount);
      dataMap.set(date, existing);
    });

    expenses.forEach((expense) => {
      const date = new Date(expense.expense_date).toLocaleDateString("en-GB");
      const existing = dataMap.get(date) || { date, sales: 0, expenses: 0 };
      existing.expenses += Number(expense.amount);
      dataMap.set(date, existing);
    });

    setChartData(Array.from(dataMap.values()).slice(-7));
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
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-foreground">الأرباح والتقارير</h1>
            <p className="text-muted-foreground mt-1">
              تحليل الأرباح والمصروفات
            </p>
          </div>
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="today">اليوم</SelectItem>
              <SelectItem value="week">الأسبوع</SelectItem>
              <SelectItem value="month">الشهر</SelectItem>
              <SelectItem value="year">السنة</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Stats Cards */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card className="shadow-card">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                إجمالي المبيعات
              </CardTitle>
              <DollarSign className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {profitData.totalSales.toLocaleString("en-US")}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {profitData.invoiceCount} فاتورة
              </p>
            </CardContent>
          </Card>

          <Card className="shadow-card">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                تكلفة البضاعة
              </CardTitle>
              <Receipt className="h-4 w-4 text-secondary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {profitData.totalCost.toLocaleString("en-US")}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                سعر الشراء
              </p>
            </CardContent>
          </Card>

          <Card className="shadow-card">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                المصروفات
              </CardTitle>
              <Wallet className="h-4 w-4 text-destructive" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-destructive">
                {profitData.totalExpenses.toLocaleString("en-US")}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                إيجار، عمالة، نقل...
              </p>
            </CardContent>
          </Card>

          <Card className="shadow-card">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                صافي الربح
              </CardTitle>
              {profitData.netProfit >= 0 ? (
                <TrendingUp className="h-4 w-4 text-success" />
              ) : (
                <TrendingDown className="h-4 w-4 text-destructive" />
              )}
            </CardHeader>
            <CardContent>
              <div className={`text-2xl font-bold ${profitData.netProfit >= 0 ? "text-success" : "text-destructive"}`}>
                {profitData.netProfit.toLocaleString("en-US")}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                المبيعات - التكلفة - المصروفات
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Chart */}
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle>رسم بياني للمبيعات والمصروفات</CardTitle>
          </CardHeader>
          <CardContent>
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis />
                  <Tooltip 
                    formatter={(value: number) => `${value.toLocaleString("en-US")}`}
                    labelFormatter={(label) => `التاريخ: ${label}`}
                  />
                  <Bar dataKey="sales" name="المبيعات" fill="hsl(150, 40%, 25%)" />
                  <Bar dataKey="expenses" name="المصروفات" fill="hsl(0, 75%, 50%)" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                لا توجد بيانات لعرضها
              </div>
            )}
          </CardContent>
        </Card>

        {/* Profit Breakdown */}
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle>تفاصيل الأرباح</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex justify-between items-center p-3 rounded-lg bg-muted">
                <span>إجمالي المبيعات</span>
                <span className="font-bold text-primary">
                  +{profitData.totalSales.toLocaleString("en-US")}
                </span>
              </div>
              <div className="flex justify-between items-center p-3 rounded-lg bg-muted">
                <span>تكلفة البضاعة المباعة</span>
                <span className="font-bold text-destructive">
                  -{profitData.totalCost.toLocaleString("en-US")}
                </span>
              </div>
              <div className="flex justify-between items-center p-3 rounded-lg bg-muted">
                <span>المصروفات التشغيلية</span>
                <span className="font-bold text-destructive">
                  -{profitData.totalExpenses.toLocaleString("en-US")}
                </span>
              </div>
              <div className="border-t pt-4">
                <div className="flex justify-between items-center p-3 rounded-lg bg-primary/10">
                  <span className="font-bold">صافي الربح</span>
                  <span className={`text-xl font-bold ${profitData.netProfit >= 0 ? "text-success" : "text-destructive"}`}>
                    {profitData.netProfit.toLocaleString("en-US")}
                  </span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}