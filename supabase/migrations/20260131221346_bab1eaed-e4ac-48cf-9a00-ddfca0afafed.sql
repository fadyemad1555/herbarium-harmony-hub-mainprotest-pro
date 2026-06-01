-- إصلاح RLS policies المفتوحة جداً
-- حذف السياسات المفتوحة وإعادة إنشائها بشكل آمن

-- حذف سياسة INSERT للموردين
DROP POLICY IF EXISTS "Employees can view suppliers" ON public.suppliers;

-- سياسة جديدة محدودة لعرض الموردين للموظفين
CREATE POLICY "Authenticated can view suppliers" ON public.suppliers
    FOR SELECT TO authenticated USING (public.is_authenticated());

-- تحديث سياسة sales invoice items
DROP POLICY IF EXISTS "Authenticated users can create sales invoice items" ON public.sales_invoice_items;

CREATE POLICY "Users can insert sales invoice items" ON public.sales_invoice_items
    FOR INSERT TO authenticated 
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.sales_invoices 
            WHERE id = invoice_id AND created_by = auth.uid()
        )
        OR public.has_role(auth.uid(), 'admin')
    );