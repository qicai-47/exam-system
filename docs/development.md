# 开发指南

## 技术栈

| 层次 | 技术 |
| --- | --- |
| 后端 | Java 21、Spring Boot 3.5.16、Spring Security、Spring Data JPA、Flyway |
| 前端 | React 19、TypeScript、Vite 8、React Router 7 |
| 数据库 | PostgreSQL 16（Docker / 外部数据库；本地开发与测试使用嵌入式 PostgreSQL 16） |
| 测试 | JUnit、MockMvc、Vitest、Playwright |
| 部署 | Docker Compose、Nginx、GitHub Actions |

## 目录结构

```text
.
├─ backend/                         Spring Boot 后端
│  ├─ src/main/java/com/liangxuecai/examsystem/
│  │  ├─ auth/                      登录、UserDetails、会话与 CSRF 接口
│  │  ├─ user/                      用户实体、管理员用户管理与初始管理员
│  │  ├─ question/                  题库实体、校验、CRUD 与教师归属
│  │  ├─ exam/                      考试 / 试卷快照实体、组卷、发布与阶段推导
│  │  ├─ attempt/                   作答会话、答案保存、提交判分、成绩与统计
│  │  ├─ config/                    SecurityConfig、嵌入式 PostgreSQL、属性配置、演示种子
│  │  ├─ common/                    ProblemDetail 错误、分页、ApiException
│  │  └─ health/                    /api/health
│  ├─ src/main/resources/           application*.yml、Flyway 迁移（V1–V6）
│  ├─ src/test/                     集成测试与单元测试
│  ├─ Dockerfile / .dockerignore
│  └─ pom.xml
├─ frontend/                        React + TypeScript + Vite
│  ├─ src/api/                      请求封装、CSRF、认证 / 管理员 / 题库 / 考试 / 作答 API
│  ├─ src/auth/                     AuthContext、路由守卫、角色跳转
│  ├─ src/attempt/                  useCountdown、useAutoSave、useAutoSubmitOnExpiry
│  ├─ src/pages/                    登录页、管理员用户管理、教师题库 / 考试 / 统计、学生考试 / 作答 / 成绩
│  ├─ src/components/               AppLayout、Modal、PageShell 等
│  ├─ e2e/                          Playwright 主链路
│  ├─ Dockerfile / nginx.conf / .dockerignore
│  └─ vitest.config.ts / playwright.config.ts
├─ docs/                            设计、API、部署、演示脚本等文档
├─ docker-compose.yml               db + backend + frontend（Nginx）
├─ .github/workflows/ci.yml         backend、frontend、e2e 三个 job
├─ .env.example
└─ .gitignore / .gitattributes
```

## 本地开发说明

- **配置**：根目录 `.env` 供 Spring `local` profile 读取（简单 `KEY=VALUE`，不需要 `export`），已被 `.gitignore` 忽略；仓库只提交 `.env.example`。`test` profile 不读取 `.env`，测试有独立测试账号。前端变量放在 `frontend/.env`，模板见 `frontend/.env.example`。
- **嵌入式 PostgreSQL**：`local` profile 首次启动会解压并初始化到 `backend/.data/postgres`，之后复用；删除 `backend/.data` 可重置本地数据库（包括初始管理员）。`test` 使用 `backend/target/embedded-pg/` 下的独立随机目录，后端测试走真实 PostgreSQL 16 + Flyway，不使用 H2。
- **管理员初始化**：只有在数据库没有任何管理员时，才用 `APP_ADMIN_USERNAME` / `APP_ADMIN_PASSWORD` 创建初始管理员；之后修改 `.env` 不会改已有密码，请在“用户管理”里重置。首次启动既无 `.env` 也无管理员时，服务会拒绝启动并提示设置这两个变量。
- **前端代理**：Vite 把 `/api` 代理到 `http://localhost:8080`，可用进程环境变量 `VITE_API_PROXY_TARGET` 覆盖；后端端口可用 `SERVER_PORT` 修改。
- **演示种子**：`APP_SEED_DEMO=true` 时创建 `demo.teacher` / `demo.student`（密码 `DemoPass1!`）和一场已发布演示考试；可重复执行，已存在时不重建。只用于本地演示。
- **定时结算**：后台调度器默认每 10 秒扫描一次超时作答（`APP_AUTOSUBMIT_INTERVAL_MS` 可调）；`test` profile 关闭调度线程；读取成绩、统计和作答列表前也会惰性结算到期作答。

## 测试与检查

```powershell
# 后端：编译 + 单元 / 集成测试 + 打包（测试自己启动隔离的嵌入式 PostgreSQL 16）
cd backend
.\mvnw.cmd verify

# 前端：单元测试、类型检查、lint、生产构建
cd frontend
npm test
npm run typecheck
npm run lint
npm run build

# Playwright E2E（需要后端和前端已启动，且 APP_SEED_DEMO=true）
cd frontend
npx playwright install chromium
npm run test:e2e
```

- 后端测试使用真实 PostgreSQL 16 + Flyway，并走真实 CSRF cookie / header 流程和登录会话，不使用 `.with(csrf())` 或伪造用户绕过安全链。
- 前端测试默认使用 Vitest worker threads，避免部分受限环境阻止子进程 fork。
- E2E 默认访问 `http://127.0.0.1:5173`（`E2E_BASE_URL` 可覆盖，CI 里指向 `http://localhost:8080` 的 Compose 栈）。

## CI 与发布

`.github/workflows/ci.yml` 在推送到 `main` 与 Pull Request 时运行三个 job：

1. **backend**：JDK 21，`./mvnw -B -ntp verify`；
2. **frontend**：Node 22，`npm ci`、`typecheck`、`lint`、`test`、`build`；
3. **e2e**：用临时 `.env` 启动 Docker Compose（PostgreSQL + 后端 + Nginx），等待 `/api/health` 就绪后，用 Playwright Chromium 跑主链路；失败时上传报告与 Compose 日志。

本地开发不依赖 Docker；但 Docker Compose 是完整验证部署路径的推荐方式。

## 常见问题

- **PowerShell 不允许运行 `npm.ps1`**：改用 `npm.cmd`，或执行 `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`。
- **端口被占用**：后端设置 `SERVER_PORT`，前端代理同步设置 `VITE_API_PROXY_TARGET`；Compose 改 `.env` 的 `FRONTEND_PORT`。
- **网络较慢**：npm 可用 `--registry=https://registry.npmmirror.com`；Maven 可在 `~/.m2/settings.xml` 配置镜像，或设置 `MVNW_REPOURL=https://maven.aliyun.com/repository/public`。
- **受限沙箱启动嵌入式 PostgreSQL 报 `pg_ctl: could not create restricted token: error code 87`**：请在普通终端运行，或给该命令完全权限；也可以直接用 Docker Compose。
- **登录后遇到 403 `CSRF_INVALID`**：前端会在 403 时自动刷新 token 并重试一次；用 curl / Postman 调接口时需要先 `GET /api/auth/csrf`，带 Cookie 并设置 `X-XSRF-TOKEN` 请求头。
- **启动报“未找到管理员账号”**：确认 `.env` 已创建且 `APP_ADMIN_USERNAME` / `APP_ADMIN_PASSWORD` 非空；若忘记初始管理员密码，可删除 `backend/.data` 后重启重新初始化（会清空本地数据），或登录后由管理员在“用户管理”中重置。
