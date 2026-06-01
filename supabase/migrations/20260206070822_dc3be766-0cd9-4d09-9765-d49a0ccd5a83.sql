-- إضافة حقل delivery_fee لفواتير المبيعات
ALTER TABLE public.sales_invoices 
ADD COLUMN IF NOT EXISTS delivery_fee numeric DEFAULT 0;

-- إنشاء جدول الدفعات
CREATE TABLE public.payments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  payment_type TEXT NOT NULL CHECK (payment_type IN ('supplier', 'customer', 'courier')),
  reference_id UUID NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- تفعيل RLS
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

-- سياسات الأمان
CREATE POLICY "Admins can manage payments" 
ON public.payments 
FOR ALL 
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Authenticated users can view payments" 
ON public.payments 
FOR SELECT 
USING (auth.role() = 'authenticated'::text);

-- Trigger للتحديث التلقائي
CREATE TRIGGER update_payments_updated_at
BEFORE UPDATE ON public.payments
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();