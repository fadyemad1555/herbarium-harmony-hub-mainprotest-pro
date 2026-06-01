
-- Create categories table
CREATE TABLE public.categories (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

-- RLS Policies for categories
CREATE POLICY "Authenticated users can view categories"
ON public.categories FOR SELECT
USING (auth.role() = 'authenticated');

CREATE POLICY "Admins can manage categories"
ON public.categories FOR ALL
USING (has_role(auth.uid(), 'admin'));

-- Add category_id to products (nullable to allow gradual migration)
ALTER TABLE public.products ADD COLUMN category_id UUID REFERENCES public.categories(id);

-- Add payment_method to sales_invoices
ALTER TABLE public.sales_invoices ADD COLUMN payment_method TEXT DEFAULT 'cash';

-- Add payment_method to purchase_invoices
ALTER TABLE public.purchase_invoices ADD COLUMN payment_method TEXT DEFAULT 'cash';

-- Add delivery_address to sales_invoices
ALTER TABLE public.sales_invoices ADD COLUMN delivery_address TEXT;

-- Trigger for categories updated_at
CREATE TRIGGER update_categories_updated_at
BEFORE UPDATE ON public.categories
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Insert default categories based on existing enum
INSERT INTO public.categories (name, description) VALUES
('أعشاب', 'الأعشاب الطبيعية'),
('توابل', 'التوابل والبهارات'),
('زيوت', 'الزيوت الطبيعية'),
('بخور', 'البخور والعطور');
