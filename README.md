# Instituto Joyce Santos — aplicação inicial

Stack: Angular 19 + FastAPI + Supabase (PostgreSQL/Auth).

## O que já está preparado
- Estrutura Angular standalone com tela inicial administrativa responsiva.
- Cliente Supabase no Angular para autenticação por e-mail/senha.
- Interceptor para enviar o access token ao FastAPI.
- FastAPI com validação de sessão no Supabase e endpoints protegidos.
- Endpoint de saúde e resumo inicial do painel.
- Migração SQL inicial em `database/migrations/001_initial_schema.sql`.

## Pré-requisitos
- Node.js 20.11+ e npm
- Angular CLI 19: `npm install -g @angular/cli@19`
- Python 3.11+
- Projeto Supabase criado.

## 1. Configurar variáveis
Copie `.env.example` para `backend/.env` e preencha:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (somente no backend; nunca no Angular)

No Angular, copie `frontend/src/environments/environment.example.ts` para
`frontend/src/environments/environment.ts` e informe a URL e a chave anon do Supabase
e a URL da API.

## 2. Executar backend
```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload
```
API: http://localhost:8000
Documentação: http://localhost:8000/docs

## 3. Criar e executar frontend
O workspace Angular já está configurado:
```bash
cd frontend
npm install
ng serve
```
Acesse http://localhost:4200.

## Segurança — antes de produção
- Nunca colocar `SUPABASE_SERVICE_ROLE_KEY` no frontend, Git ou screenshots.
- O perfil inicial criado pelo Supabase recebe papel `client`. Promova o primeiro administrador
  por procedimento controlado no SQL Editor, após criar a conta correspondente.
- Revisar políticas RLS e autorização de cada endpoint antes de publicar.
- Configurar URL de produção, CORS, recuperação de senha, política de privacidade e backups.
- O painel inicial ainda é um esqueleto: agenda, cadastros e operações CRUD serão implementados
  em etapas seguintes. Não há dados reais ou credenciais incluídos neste pacote.


## 4. Primeiro acesso administrativo
1. No painel Supabase, abra **Authentication → Users** e crie o usuário da administração.
2. Confirme o e-mail, se a configuração de confirmação estiver ativa.
3. No **SQL Editor**, execute a instrução abaixo substituindo o e-mail pelo endereço cadastrado:

```sql
update public.profiles
set role = 'admin', active = true
where id = (
  select id from auth.users
  where email = 'SEU_EMAIL_ADMINISTRATIVO'
);
```

4. Confira se uma linha foi atualizada. Depois, entre na aplicação com esse e-mail e senha.

Faça essa promoção apenas para a conta administrativa correta. Não compartilhe a chave `service_role`.
"# instituto_joyce_santos" 
