# 部署与运行说明

本文档说明如何用 Docker Compose 部署本系统，以及如何在无 Docker 的机器上原生启动和运行 E2E。版本目标是 `v0.1.0`。

## 1. 部署结构

`docker-compose.yml` 包含三个服务：

```text
浏览器 ──▶ frontend（Nginx :80，对外映射 ${FRONTEND_PORT:-8080}）
                 │  /api/ 反向代理
                 ▼
             backend（Spring Boot :8080，仅 Compose 内网）
                 │ JDBC
                 ▼
              db（PostgreSQL 16，数据存放在命名卷 postgres-data）
```

- 前端和后端代码分别由两个 `Dockerfile` 构建。
- 前端镜像构建时执行 `npm run build`，Nginx 提供静态文件，并把 `/api/` 转发到 `backend:8080`。
- 生产运行使用默认 profile：数据库连接由 `DB_URL`、`DB_USERNAME`、`DB_PASSWORD` 注入，不启动嵌入式 PostgreSQL。
- 当前是**单实例**部署：HTTP 会话保存在应用内存中，重启后端会让已登录用户重新登录。
- Flyway 在后端启动时自动执行数据库迁移。

## 2. 前置条件

- Docker Engine 24+ 与 Docker Compose v2（`docker compose` 命令）。
- 首次构建需要能够拉取 Docker Hub 基础镜像。后端镜像构建使用 `backend/docker-maven-settings.xml` 指向阿里云 Maven 公共镜像，前端构建默认使用 `https://registry.npmmirror.com`（可通过 `--build-arg NPM_REGISTRY=...` 更换）；这只影响 Docker 构建，不改变本地/CI 的 Maven、npm 配置。
- Docker 构建阶段为小内存主机设置了 `MAVEN_OPTS=-Xms128m -Xmx384m` 与 `NODE_OPTIONS=--max-old-space-size=384`；1 GiB 演示机建议额外配置 swap。
- 主机端口：默认只暴露前端 Nginx 的 `8080`；PostgreSQL 和后端不映射到主机。
- 如果 `8080` 已被占用，可在 `.env` 中改 `FRONTEND_PORT`。

## 3. Docker Compose 启动

### 3.1 准备 `.env`

在仓库根目录执行：

```powershell
Copy-Item .env.example .env
```

编辑 `.env`，至少设置：

```dotenv
DB_USERNAME=exam
DB_PASSWORD=请换成一个足够强的数据库密码
APP_ADMIN_USERNAME=admin
APP_ADMIN_PASSWORD=请换成一个足够强的管理员密码
```

Compose 会用根目录 `.env` 做变量替换。几个容易混淆的变量：

| 变量 | 用途 |
| --- | --- |
| `DB_USERNAME` / `DB_PASSWORD` | 同时用于 PostgreSQL 容器和 backend 的数据库连接 |
| `POSTGRES_DB` | PostgreSQL 数据库名，默认 `exam` |
| `DB_URL` | **仅原生开发/外部数据库使用**；Compose 会忽略它，改为内部地址 `jdbc:postgresql://db:5432/...` |
| `APP_ADMIN_USERNAME` / `APP_ADMIN_PASSWORD` | 数据库没有管理员时，后端启动创建初始管理员 |
| `APP_SESSION_COOKIE_SECURE` | HTTP 本地演示用 `false`；HTTPS 生产用 `true` |
| `FRONTEND_PORT` | 宿主机暴露的 Nginx 端口，默认 `8080` |
| `APP_SEED_DEMO` | 可选演示种子，默认 `false`；开启后创建演示账号和一个演示考试，**不要在生产开启** |
| `APP_AUTOSUBMIT_INTERVAL_MS` | 后台超时结算扫描间隔，默认 `10000` 毫秒 |

`.env` 已在 `.gitignore` 中，不会被提交；仓库只提交占位符 `.env.example`。

### 3.2 构建并启动

```powershell
docker compose up --build -d
docker compose ps
Invoke-RestMethod http://localhost:8080/api/health
```

健康检查应返回：

```json
{"status":"UP","db":"UP"}
```

然后访问 `http://localhost:8080`。默认管理员账号来自 `.env` 的 `APP_ADMIN_USERNAME` / `APP_ADMIN_PASSWORD`。

常用命令：

```powershell
docker compose logs -f backend     # 查看后端日志
docker compose logs -f frontend    # 查看 Nginx 日志
docker compose down                # 停止服务，保留数据库卷
docker compose down -v             # 停止并删除数据库卷（会清空数据）
docker compose up --build -d       # 重新构建并启动
```

查看数据库数据（卷名为 `exam-system_postgres-data`）：

```powershell
docker volume ls | Select-String exam-system
docker compose exec db psql -U exam -d exam
```

### 3.3 演示种子数据

在 `.env` 中设置：

```dotenv
APP_SEED_DEMO=true
```

然后重启后端（`docker compose up -d --force-recreate backend` 或重新执行 `docker compose up -d`）。首次启动且演示数据不存在时会创建：

- 教师：`demo.teacher` / `DemoPass1!`（显示名“演示教师”）
- 学生：`demo.student` / `DemoPass1!`（显示名“演示学生”）
- 一场已发布、包含三个题型、总分 15、及格分 10 的“演示考试（自动生成）”

种子是可重复执行的：账号已存在时不修改，演示考试已存在时不重建。演示密码只用于本地演示，不能用于生产。生产环境请设置 `APP_SEED_DEMO=false`，通过管理员界面创建真实账号。

## 4. 原生本地运行（无 Docker）

本机没有 Docker 或 PostgreSQL 时，仍可用嵌入式 PostgreSQL 启动：

```powershell
# 后端
cd backend
.\mvnw.cmd spring-boot:run -Dspring-boot.run.profiles=local

# 另一个终端
cd frontend
npm install
npm run dev
```

访问 `http://localhost:5173`，Vite 会把 `/api` 代理到 `http://localhost:8080`。

- 在根目录 `.env` 设置 `APP_SEED_DEMO=true` 可在本地启动时写入演示账号与演示考试。
- `local` profile 会读取仓库根目录/上级目录的 `.env`；`test` profile 不读取它。
- 首次启动如果数据库没有管理员，必须有 `APP_ADMIN_USERNAME` / `APP_ADMIN_PASSWORD`，否则启动失败。
- 本地数据库位于 `backend/.data/postgres`；删除 `backend/.data` 会清空本地数据。

更详细的原生运行步骤见仓库根目录 [README](../README.md)。

## 5. 生产注意事项

1. **会话是单实例内存会话**：不要直接把 backend 横向扩容到多个无粘性会话的实例；否则请求可能落到没有登录态的另一实例。重启后端也会让所有登录失效。若后续要横向扩展，先引入共享 Session 存储或改用无状态令牌方案。
2. **HTTPS/TLS**：生产环境应在 Nginx 或外层反向代理终止 TLS，并设置 `APP_SESSION_COOKIE_SECURE=true`。当前 `frontend/nginx.conf` 是本地演示用的 HTTP 配置，不包含证书配置。
3. **修改所有默认密码**：数据库密码、初始管理员密码必须更换；演示账号密码 `DemoPass1!` 仅用于本地演示。
4. **关闭演示种子**：生产环境保持 `APP_SEED_DEMO=false`。
5. **备份数据库**：数据在 `postgres-data` 命名卷中。备份示例：
   ```powershell
   docker compose exec db pg_dump -U exam exam > backup.sql
   ```
6. **只在内部网络暴露数据库**：Compose 中 PostgreSQL 不映射主机端口，后端也不映射主机端口，只由 Nginx 暴露一个入口。
7. **镜像与依赖**：Dockerfile 使用 `maven:3.9-eclipse-temurin-21`、`eclipse-temurin:21-jre`、`node:22-alpine`、`nginx:1.27-alpine`、`postgres:16-alpine`，首次构建需要网络。
8. **已知限制**：当前没有班级/名单分配、没有人工改分、没有图片/富文本/公式题、没有登录限流/验证码；这些都是 MVP 范围外的后续工作。

## 6. CI 与 E2E

### 6.1 GitHub Actions

工作流文件：`.github/workflows/ci.yml`。

- `backend` job：JDK 21 + `./mvnw verify`，使用嵌入式 PostgreSQL 16 跑全部后端集成测试。
- `frontend` job：Node 22 + `npm ci`，执行 typecheck、lint、单元/组件测试和 build。
- `e2e` job：
  1. 在 CI 临时生成 `.env`（仅 CI 测试凭据，不使用真实密钥）；
  2. 执行 `docker compose config` 验证配置；
  3. `docker compose up --build -d` 启动完整栈；
  4. 通过 `http://localhost:8080/api/health` 等待后端就绪；
  5. 安装 Chromium 并执行 `npm run test:e2e`，断言主链路。

CI 的 Compose + E2E job 已在 GitHub Actions 实际运行通过（commit `f4737a6`）：backend、frontend、e2e 三个 job 全部成功，e2e 已覆盖 Compose 配置校验、完整栈构建、后端健康等待与 Playwright 主链路。本机无 Docker，因此本机没有实跑 Compose。

### 6.2 本机 E2E

E2E 使用 Playwright，测试文件为 `frontend/e2e/main-flow.spec.ts`，覆盖：

> 教师登录 → 新建两道题 → 新建考试并加题、发布 → 学生登录 → 开始作答 → 选择答案 → 刷新页面确认答案恢复 → 提交 → 成绩页 → 教师查看统计与作答列表。

本地（原生后端 + Vite）已执行通过：

```powershell
# 终端 1：以后端 local profile 启动，环境变量中 APP_SEED_DEMO=true
# 终端 2：前端
cd frontend
npm run dev

# 终端 3：运行 E2E
cd frontend
npx playwright install chromium
npm run test:e2e
```

Playwright 默认访问 `http://127.0.0.1:5173`；如果服务地址不同，设置：

```powershell
$env:E2E_BASE_URL = 'http://localhost:8080'
npm run test:e2e
```

Compose 部署后可直接用 `E2E_BASE_URL=http://localhost:8080` 对容器栈运行同一套 E2E。

### 6.3 本机验证现状（2026-12-17 更新）

- 后端 `mvnw verify`：56 个测试通过。
- 前端单元/组件测试：57 个通过；typecheck、lint、build 通过。
- Playwright E2E：1 个主链路通过（原生后端 + Vite + 独立演示数据库）。
- Docker Compose：本机没有 Docker，**未在本机执行**；GitHub Actions CI 已在 Docker 环境验证容器栈与 Playwright E2E。

## 7. 常见问题

- **Compose 提示 `Set DB_PASSWORD in .env`**：根目录 `.env` 没有设置必需变量，按 3.1 补全。
- **后端启动报“未找到管理员账号”**：数据库没有管理员，且 `APP_ADMIN_USERNAME` / `APP_ADMIN_PASSWORD` 为空。补全 `.env` 后重启。
- **打开页面显示 502**：backend 还在启动或迁移中；等待 `/api/health` 返回 UP，或查看 `docker compose logs backend`。
- **端口 8080 被占用**：在 `.env` 设置 `FRONTEND_PORT` 为其他端口，重新 `docker compose up -d`。
- **Playwright 浏览器下载失败**：网络或权限受限时，可把浏览器安装到工作区：
  ```powershell
  $env:PLAYWRIGHT_BROWSERS_PATH = 'D:\Projects\exam-system\.tools\playwright-browsers'
  npx playwright install chromium
  ```
- **E2E 登录失败**：确认后端启动时 `APP_SEED_DEMO=true`，并使用 `demo.teacher` / `demo.student`、密码 `DemoPass1!`；如果账号已存在但被停用或密码被改，需要重置/重建演示数据库。
