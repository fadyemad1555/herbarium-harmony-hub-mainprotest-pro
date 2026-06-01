import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import {
  LayoutDashboard,
  Users,
  ShoppingCart,
  Package,
  FileText,
  Receipt,
  TrendingUp,
  Wallet,
  Settings,
  LogOut,
  UserCheck,
  Truck,
  CreditCard,
  FolderOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";

const menuItems = [
  {
    title: "لوحة التحكم",
    icon: LayoutDashboard,
    href: "/",
    adminOnly: false,
  },
  {
    title: "نقطة البيع",
    icon: ShoppingCart,
    href: "/sales",
    adminOnly: false,
  },
  {
    title: "المخزون",
    icon: Package,
    href: "/inventory",
    adminOnly: false,
  },
  {
    title: "الموردين",
    icon: Users,
    href: "/suppliers",
    adminOnly: true,
  },
  {
    title: "فواتير المشتريات",
    icon: FileText,
    href: "/purchases",
    adminOnly: true,
  },
  {
    title: "فواتير المبيعات",
    icon: Receipt,
    href: "/invoices",
    adminOnly: false,
  },
  {
    title: "المناديب",
     icon: Truck,
    href: "/couriers",
    adminOnly: true,
  },
   {
     title: "العملاء",
     icon: UserCheck,
     href: "/customers",
     adminOnly: false,
   },
  {
    title: "المصروفات",
    icon: Wallet,
    href: "/expenses",
    adminOnly: true,
  },
  {
    title: "الأرباح والتقارير",
    icon: TrendingUp,
    href: "/profits",
    adminOnly: true,
  },
  {
    title: "الأقسام",
    icon: FolderOpen,
    href: "/categories",
    adminOnly: true,
  },
  {
    title: "إدارة المستخدمين",
    icon: Settings,
    href: "/users",
    adminOnly: true,
  },
];

export function AppSidebar() {
  const location = useLocation();
  const { user, signOut, isAdmin } = useAuth();

  const filteredMenuItems = menuItems.filter(
    (item) => !item.adminOnly || isAdmin
  );

  return (
    <Sidebar side="right" collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border">
        <div className="flex items-center gap-3 px-2 py-3">
          <div className="flex items-center justify-center w-10 h-10 rounded-lg overflow-hidden bg-white">
            <img src="/logo.png" alt="بالهنا والشفا" className="w-full h-full object-contain" />
          </div>
          <div className="flex-1 min-w-0 group-data-[collapsible=icon]:hidden">
            <h2 className="text-lg font-bold text-sidebar-foreground truncate">
              بالهنا والشفا
            </h2>
            <p className="text-xs text-sidebar-foreground/70 truncate">
              FAST FOOD
            </p>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>القائمة الرئيسية</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {filteredMenuItems.map((item) => (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    asChild
                    isActive={location.pathname === item.href}
                    tooltip={item.title}
                  >
                    <Link to={item.href}>
                      <item.icon className="h-4 w-4" />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border">
        <div className="p-2">
          <div className="flex items-center gap-3 mb-3 px-2 group-data-[collapsible=icon]:hidden">
            <div className="w-8 h-8 rounded-full bg-sidebar-accent flex items-center justify-center">
              <span className="text-sm font-semibold text-sidebar-accent-foreground">
                {user?.email?.[0].toUpperCase() || "م"}
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-sidebar-foreground truncate">
                {user?.email}
              </p>
              <p className="text-xs text-sidebar-foreground/70">
                {isAdmin ? "مدير" : "موظف"}
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            className="w-full justify-start text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            onClick={signOut}
          >
            <LogOut className="h-4 w-4 ml-2" />
            <span className="group-data-[collapsible=icon]:hidden">تسجيل الخروج</span>
          </Button>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}