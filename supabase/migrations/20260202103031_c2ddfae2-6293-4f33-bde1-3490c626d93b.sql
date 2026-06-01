-- Confirm admin email
UPDATE auth.users 
SET email_confirmed_at = now()
WHERE email = 'admin@gmail.com' AND email_confirmed_at IS NULL;

-- Add admin role if not exists
INSERT INTO public.user_roles (user_id, role)
SELECT '91611f53-e510-4245-be56-60439667a810', 'admin'::app_role
WHERE NOT EXISTS (
    SELECT 1 FROM public.user_roles 
    WHERE user_id = '91611f53-e510-4245-be56-60439667a810'
);