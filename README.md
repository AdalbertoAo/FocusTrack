# FocusTrack

FocusTrack é uma aplicação para planear sessões de estudo, acompanhar frentes e tópicos, usar o método Pomodoro e sincronizar sessões com o Google Calendar.

O projeto combina um frontend Next.js responsivo com uma API Python sem framework e dados no PostgreSQL/Supabase.

## Funcionalidades

- Dashboard diário com agenda, metas semanais e tópicos que precisam de revisão.
- Gestão de frentes de estudo, metas semanais e arquivamento.
- Gestão de tópicos, estimativas, dificuldade, estado e recursos externos.
- Calendário semanal e diário com horários das 00:00 às 24:00.
- Sessões concluídas destacadas; novos horários só podem ser futuros e mantêm 15 minutos livres entre sessões.
- Temporizador Pomodoro com pausas curtas e longas.
- Métricas semanais e comparação de progresso por frente.
- Autenticação com Supabase.
- Ligação opcional ao Google Calendar.
- Interface mobile adaptada com navegação inferior e ação central “+”.

## Stack

### Frontend

- Next.js 16
- React 19
- TypeScript
- Tailwind CSS 4
- Supabase JS
- Lucide React

### Backend

- Python 3
- Servidor HTTP da biblioteca padrão
- PostgreSQL/Supabase
- psycopg
- PyJWT
- cryptography
- requests

Não é usado um framework web Python; as rotas são registadas num router próprio.

## Estrutura

```text
.
├── backend/
│   ├── migrations/             # Migrações PostgreSQL
│   ├── src/focus_calendar/
│   │   ├── application/        # Casos de uso e portas
│   │   ├── domain/             # Entidades e regras de domínio
│   │   └── infrastructure/     # HTTP, PostgreSQL, auth e Google Calendar
│   ├── tests/                  # Testes unitários
│   ├── .env.example
│   ├── requirements.txt
│   └── run.py
└── frontend/
    ├── src/app/                # Rotas Next.js
    ├── src/components/         # Componentes partilhados
    ├── src/features/           # Páginas e módulos funcionais
    ├── src/lib/                # Cliente HTTP
    └── src/types/              # Contratos de API
```

## Páginas

- `/login`: autenticação.
- `/auth/callback`: conclusão do login OAuth.
- `/today`: dashboard do dia.
- `/tracks`: frentes de estudo.
- `/tracks/[trackId]`: detalhes e tópicos de uma frente.
- `/focus`: temporizador de foco.
- `/calendar`: calendário diário e semanal.
- `/metrics`: métricas e análise de dificuldade.
- `/settings`: perfil, Pomodoro, fuso horário e Google Calendar.

## Pré-requisitos

- Node.js 22 ou superior.
- npm.
- Python 3.11 ou superior.
- Projeto Supabase com PostgreSQL.
- Opcional: projeto Google Cloud com OAuth para sincronização de calendário.

## Configuração

### 1. Backend

Entre em `backend/`, crie o ambiente virtual e instale as dependências:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Preencha `backend/.env`:

```dotenv
DATABASE_URL=postgresql://...
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_JWT_AUDIENCE=authenticated
SUPABASE_JWT_SECRET=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_CALENDAR_NAME=Estudos
TOKEN_ENCRYPTION_KEY=
HOST=127.0.0.1
PORT=8000
CORS_ALLOWED_ORIGINS=http://localhost:3000
```

`DATABASE_URL`, `SUPABASE_URL` e `TOKEN_ENCRYPTION_KEY` são obrigatórios.

Gere uma chave de encriptação:

```bash
python3 -c "import secrets, base64; print(base64.urlsafe_b64encode(secrets.token_bytes(32)).decode())"
```

Aplique a migração no PostgreSQL/Supabase:

```bash
psql "$DATABASE_URL" -f migrations/001_init.sql
```

Alternativamente, execute o SQL em `backend/migrations/001_init.sql` no SQL Editor do Supabase.

Inicie o backend:

```bash
python run.py
```

A API estará disponível em `http://127.0.0.1:8000`.

### 2. Frontend

Em outro terminal:

```bash
cd frontend
npm install
```

Crie `frontend/.env.local`:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
```

Configure no Supabase a URL de redirect OAuth:

```text
http://localhost:3000/auth/callback
```

Em **Authentication → URL Configuration**:

- Configure `Site URL` com a origem do frontend de produção, sem caminho (por exemplo, `https://your-app.vercel.app`).
- Adicione cada callback usado à lista `Redirect URLs`, incluindo `http://localhost:3000/auth/callback` para desenvolvimento e `https://your-app.vercel.app/auth/callback` para produção.

Para o Branding OAuth de uma aplicação externa em produção, usa a homepage pública `/`, a política `/privacy` e os termos `/terms`. Verifica o domínio no Google Search Console e adiciona-o em **Authorized domains** antes de submeter a aplicação para verificação. Se não conseguires verificar o subdomínio `vercel.app`, configura um domínio próprio para o frontend.

Em produção, configure no Vercel:

- `NEXT_PUBLIC_SUPABASE_URL`: a Project URL mostrada no dashboard do Supabase, normalmente `https://<project-ref>.supabase.co`.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: a chave pública do projeto Supabase.
- `NEXT_PUBLIC_API_BASE_URL`: a URL base do serviço da API no Render, por exemplo `https://your-api-service.onrender.com`.

São serviços diferentes: `NEXT_PUBLIC_SUPABASE_URL` não deve apontar para o domínio do Render. Se o callback não estiver na lista `Redirect URLs`, o Supabase pode usar `Site URL` como destino, levando à raiz em vez de `/auth/callback`. Depois de alterar variáveis no Vercel, crie um novo deployment para que os valores sejam aplicados.

Inicie o frontend:

```bash
npm run dev
```

Abra `http://localhost:3000`.

## Desenvolvimento

### Frontend

```bash
cd frontend
npm run dev
npm run typecheck
npm run lint
npm run build
npm run start
```

### Backend

```bash
cd backend
source .venv/bin/activate
python run.py
python -m unittest discover -s tests/unit -v
```

O endpoint de saúde pode ser testado com:

```bash
curl http://127.0.0.1:8000/health
```

## API

Todas as rotas `/api/*`, exceto o root e `/health`, exigem um bearer token de utilizador Supabase.

Principais grupos:

| Método | Rota | Descrição |
|---|---|---|
| `GET` | `/health` | Estado do serviço |
| `GET/PATCH` | `/api/me` | Perfil e preferências |
| `GET/POST` | `/api/tracks` | Listar ou criar frentes |
| `PATCH/DELETE` | `/api/tracks/{track_id}` | Atualizar ou excluir uma frente |
| `GET/POST` | `/api/topics` | Listar ou criar tópicos |
| `PATCH/DELETE` | `/api/topics/{topic_id}` | Atualizar ou excluir um tópico |
| `GET/POST` | `/api/sessions` | Listar ou criar sessões |
| `PATCH/DELETE` | `/api/sessions/{session_id}` | Atualizar ou excluir uma sessão |
| `GET` | `/api/pomodoros/active` | Obter o Pomodoro ativo |
| `POST` | `/api/pomodoros/start` | Iniciar Pomodoro |
| `POST` | `/api/pomodoros/{log_id}/pause` | Pausar Pomodoro |
| `POST` | `/api/pomodoros/{log_id}/resume` | Retomar Pomodoro |
| `POST` | `/api/pomodoros/{log_id}/finish` | Concluir Pomodoro |
| `POST` | `/api/pomodoros/{log_id}/cancel` | Cancelar Pomodoro |
| `GET` | `/api/dashboard/today` | Dados do dashboard diário |
| `GET` | `/api/analytics` | Métricas semanais |
| `POST` | `/api/google-calendar/connect` | Ligar Google Calendar |
| `POST` | `/api/google-calendar/resync` | Ressincronizar sessões |

## Google Calendar

A integração usa as credenciais OAuth do Google configuradas no Supabase. O utilizador pode iniciar a ligação nas Definições ou voltar a ligar a conta.

Fluxo resumido:

1. Supabase inicia o OAuth.
2. O callback da aplicação recebe a sessão autenticada.
3. O backend cria ou reutiliza a conexão Google do utilizador.
4. Novas sessões podem ser sincronizadas para o calendário dedicado configurado por `GOOGLE_CALENDAR_NAME`.

Os eventos sincronizados incluem dois lembretes personalizados, ambos 15 minutos antes do início: um por email e outro como notificação do Google Calendar. Esta configuração também é mantida quando uma sessão sincronizada é atualizada.

Não execute tokens ou refresh tokens em código-fonte ou logs.

## Segurança

- Nunca faça commit de `backend/.env`, `frontend/.env.local` ou outras credenciais.
- Use `TOKEN_ENCRYPTION_KEY` para guardar dados OAuth sensíveis.
- Configure CORS apenas para origens confiáveis.
- Rotacione chaves caso tenham sido expostas.
- O frontend usa apenas a chave pública/anon do Supabase.

## Deployment

### Frontend

O frontend pode ser publicado numa plataforma compatível com Next.js. Configure as três variáveis `NEXT_PUBLIC_*` no ambiente de produção e use a URL HTTPS do backend.

### Backend

Execute `backend/run.py` num serviço Python persistente. Configure `HOST=0.0.0.0`, `PORT` pela plataforma e ligações seguras ao PostgreSQL/Supabase.

No Render, defina `CORS_ALLOWED_ORIGINS` como uma lista separada por vírgulas com as origens exatas do frontend, sem caminhos nem barra final. Por exemplo:

```text
https://focus-track-eight.vercel.app,http://localhost:3000
```

Inclua `http://127.0.0.1:3000` apenas se também abrir o frontend local por esse endereço. Depois de alterar a variável, reinicie ou faça redeploy do serviço para aplicar a configuração.

## Estado atual

- Frontend responsivo implementado para mobile e desktop.
- Navegação protegida por autenticação.
- Dashboard, frentes, detalhes de frentes, foco, calendário, métricas e definições implementados.
- Calendário cobre o dia completo das 00:00 às 24:00.
- API Python integrada com Supabase, PostgreSQL e Google Calendar.
