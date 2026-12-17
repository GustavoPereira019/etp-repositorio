# Edge Functions

```bash
supabase login
supabase link --project-ref qecgpynvgcuotenqupht
supabase functions deploy admin-create-user
supabase functions deploy admin-reset-password
supabase functions deploy reset-password-by-pin --no-verify-jwt
```

`SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` são injetadas automaticamente pelo Supabase.
A `service_role` existe somente dentro das funções, nunca no front-end:
- `admin-create-user` e `admin-reset-password` validam o JWT do chamador e exigem `profiles.role = 'admin'` ativo.
- `reset-password-by-pin` é chamada sem sessão ativa na etapa 2 de `/recuperar-senha` (`--no-verify-jwt`) e revalida obrigatoriamente `verificar_pin_recuperacao(p_email, p_pin)` e `profiles.is_active = true` no servidor antes de atualizar a senha.

## RLS necessário
As operações de CRUD e perfil no front usam a chave pública + sessão autenticada:
- Usuário autenticado pode atualizar seu próprio `pin_seguranca` em `public.profiles` (`auth.uid() = id`).
- Admin ativo pode `select/insert/update/delete` em `profiles`, `dashboards` e `user_dashboards`.
