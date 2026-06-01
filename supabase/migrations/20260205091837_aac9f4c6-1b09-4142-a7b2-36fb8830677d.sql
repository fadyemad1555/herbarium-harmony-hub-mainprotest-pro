-- Create customers table
CREATE TABLE public.customers (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT,
    address TEXT,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS on customers
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;

-- Customers policies
CREATE POLICY "Authenticated users can view customers"
ON public.customers FOR SELECT
USING (auth.role() = 'authenticated');

CREATE POLICY "Admin can insert customers"
ON public.customers FOR INSERT
WITH CHECK (EXISTS (
    SELECT 1 FROM user_roles
    WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'admin'
));

CREATE POLICY "Admin can update customers"
ON public.customers FOR UPDATE
USING (EXISTS (
    SELECT 1 FROM user_roles
    WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'admin'
));

CREATE POLICY "Admin can delete customers"
ON public.customers FOR DELETE
USING (EXISTS (
    SELECT 1 FROM user_roles
    WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'admin'
));

-- Employees can also add customers (for sales flow)
CREATE POLICY "Employees can insert customers"
ON public.customers FOR INSERT
WITH CHECK (auth.role() = 'authenticated');

-- Add customer_id and courier_id to sales_invoices
ALTER TABLE public.sales_invoices 
ADD COLUMN customer_id UUID REFERENCES public.customers(id),
ADD COLUMN customer_name TEXT,
ADD COLUMN courier_id UUID REFERENCES public.couriers(id);

-- Update trigger for customers
CREATE TRIGGER update_customers_updated_at
BEFORE UPDATE ON public.customers
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();