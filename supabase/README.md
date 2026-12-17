# Edge Functions

```
supabase login
supabase link --project-ref qecgpynvgcuotenqupht
supabase functions deploy admin-create-user
supabase functions deploy admin-reset-password
```

`SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` são injetadas automaticamente pelo Supabase.
A `service_role` existe somente dentro das funções, nunca no front-end. Ambas validam o JWT e exigem `profiles.role = 'admin'`.

## RLS necessário (admin gerenciar dados)
As operações de CRUD no front usam a chave anon + sessão do admin, portanto o RLS deve permitir ao admin
`select/insert/update/delete` em `profiles`, `dashboards` e `user_dashboards` (ex.: policy com
`exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'admin' and p.is_active)`).
