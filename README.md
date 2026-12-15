# 在线考试系统（MVP）

一个用于展示独立全栈交付能力的在线考试系统：管理员建账号，教师建题库/组卷/发布，学生在服务端计时下作答并自动保存，提交幂等、超时自动交卷、客观题自动判分，教师查看统计。

**技术栈**：Spring Boot 3.5.16 + Java 21、React 19 + TypeScript + Vite、PostgreSQL 16（Flyway）。
**当前阶段**：**M1 工程骨架与测试基线（已完成）**。下一步：M2 登录、角色与账号管理。

- 设计文档：[docs/design.md](docs/design.md)（范围、关键取舍、数据模型、接口清单、页面流程、测试策略、里程碑）
- 里程碑：M0 设计 → **M1 骨架** → M2 登录/账号 → M3 题库 → M4 组卷发布 → M5 作答会话/自动保存 → M6 提交/超时/判分 → M7 成绩/统计 → M8 部署/交付

## M1 已交付

- Spring Boot 3.5.16 后端、Java 21 目标版本、Maven Wrapper 3.9.16
- Flyway 基线迁移；统一错误响应（RFC 7807 ProblemDetail + 稳定 `code`）
- `local` / `test` profile 启动**真实 PostgreSQL 16**（Zonky embedded-postgres 2.2.3），不依赖 Docker 或系统安装的 PostgreSQL
- `GET /api/health` 健康检查（含数据库连通性探测）
- React 19 + TypeScript + Vite 8 前端骨架、占位路由、API 客户端（ProblemDetail → `ApiError`）、首页健康状态
- 测试：后端 5 个（集成测试 2 + 异常处理 3），前端 4 个（路由冒烟 2 + API 客户端 2）
- 已验证：`mvnw verify`、`npm test`、`npm run typecheck`、`npm run lint`、`npm run build`、`local` profile 启动 + 健康检查、Vite `/api` 代理

## 目录结构

```text
.
├─ backend/                         Spring Boot 后端
│  ├─ src/main/java/com/liangxuecai/examsystem/
│  │  ├─ common/                    统一异常与 ApiException
│  │  ├─ config/                    嵌入式 PostgreSQL 配置
│  │  └─ health/                    /api/health
│  ├─ src/main/resources/           application.yml、Flyway 迁移
│  └─ src/test/                     集成测试与异常处理测试
├─ frontend/                        React + TypeScript + Vite
│  ├─ src/api/                      API 客户端
│  ├─ src/pages/                    首页与占位页
│  ├─ src/test/                     Vitest 测试
│  └─ vitest.config.ts              测试配置
├─ docs/design.md                   设计文档
├─ .env.example                     后端环境变量模板（不要提交 .env）
└─ .gitignore / .gitattributes
```

## 本地运行

### 环境要求

- JDK 21+（在 JDK 24 上验证；编译目标为 21）
- Node.js 22.13+（在 Node 24.11.1 上验证）
- 首次构建需要联网下载 Maven/npm 依赖
- **不需要 Docker，也不需要预装 PostgreSQL**（本地开发由嵌入式 PostgreSQL 16 提供）

### 1. 环境变量

```powershell
Copy-Item .env.example .env
# macOS/Linux: cp .env.example .env
```

后端的 `local` profile 目前不需要这些变量；复制模板只是为了后续里程碑（管理员初始化、会话 Cookie 安全、自动交卷间隔等）。`.env` 已被 `.gitignore` 忽略，模板中没有任何真实密钥。

后端会读取工作目录及其上级目录的 `.env`（properties 格式：简单的 `KEY=VALUE`，不使用 `export`）。前端变量单独放在 `frontend/.env`，模板见 [frontend/.env.example](frontend/.env.example)。

### 2. 启动后端

```powershell
cd backend
.\mvnw.cmd spring-boot:run -Dspring-boot.run.profiles=local
```

macOS/Linux 使用：

```bash
cd backend
./mvnw spring-boot:run -Dspring-boot.run.profiles=local
```

- `local` profile 会启动嵌入式 PostgreSQL 16，首次运行会解压数据库二进制并初始化到 `backend/.data/postgres`，之后复用。删除 `backend/.data` 即可重置本地数据库。
- 健康检查：`GET http://localhost:8080/api/health` → `{"status":"UP","db":"UP"}`。
- 不指定 profile 时，Spring Boot 使用 `application.yml` 中 `DB_URL / DB_USERNAME / DB_PASSWORD` 指向的外部 PostgreSQL；本地开发请显式使用 `local`。
- Maven Wrapper 首次运行会下载 Maven 3.9.16，需要网络。

### 3. 启动前端

```powershell
cd frontend
npm install
npm run dev
```

访问 http://localhost:5173 。Vite 会把 `/api` 代理到 `http://localhost:8080`，首页会显示后端健康状态。代理目标可在启动进程前用环境变量 `VITE_API_PROXY_TARGET` 覆盖。

前端目前有首页和占位路由：`/login`、`/student/exams`、`/teacher/exams`、`/admin/users`；真实业务页面从 M2 开始实现。

## 测试与检查

```powershell
# 后端：编译 + 单元/集成测试 + 打包（测试会自己启动隔离的嵌入式 PostgreSQL 16）
cd backend
.\mvnw.cmd verify

# 前端
cd frontend
npm test
npm run typecheck
npm run lint
npm run build
```

- 后端测试使用真实 PostgreSQL 16 + Flyway，不使用 H2。测试数据目录在 `backend/target/embedded-pg/` 下，每次运行使用独立的随机目录；`.\mvnw.cmd clean` 可清理。
- 前端 Vitest 配置为 worker threads，避免部分受限环境阻止子进程 fork。
- 当前测试数量：后端 5，前端 4。

### 本次验证（2026-12-15）

- `.\mvnw.cmd verify`：BUILD SUCCESS，测试 5/5
- `npm test`：2 个测试文件、4 个测试通过；`npm run typecheck` / `npm run lint` / `npm run build` 通过
- `local` profile：启动成功，`GET /api/health` 返回 `200 {"status":"UP","db":"UP"}`
- Vite dev server：首页 `200`，经 Vite 代理的 `/api/health` 同样返回 `200 {"status":"UP","db":"UP"}`

## 常见问题

- **`pg_ctl: could not create restricted token: error code 87`（Windows）**：运行环境权限不足时，嵌入式 PostgreSQL 的 `pg_ctl` 无法创建启动子进程所需的受限令牌。请在普通终端运行，或在 DSH 中给后端测试/启动命令完全权限；这是运行环境限制，不是代码依赖管理员权限。
- **后端没有用 `local` profile 启动**：默认 profile 会尝试连接外部 PostgreSQL，若没有会启动失败；本地开发请带 `-Dspring-boot.run.profiles=local`。
- **Port 8080 被占用**：用 `SERVER_PORT` 换端口，并同步设置前端代理目标 `VITE_API_PROXY_TARGET`。
- **PowerShell 不允许运行 `npm.ps1`**：改用 `npm.cmd`，或执行 `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`。
- **网络较慢**：
  - npm：`npm install --registry=https://registry.npmmirror.com`
  - Maven：在 `~/.m2/settings.xml` 配置镜像（如 `https://maven.aliyun.com/repository/public`），或运行时加 `-s <settings.xml>`
  - Maven Wrapper 下载 Maven 发行版时，可设置 `MVNW_REPOURL=https://maven.aliyun.com/repository/public`

## 已知限制（M1 阶段）

- 前端只有首页、占位路由和健康状态；登录、路由守卫、业务页面尚未实现。
- 后端目前只有 `/api/health` 一个业务接口；统一错误处理会随业务接口继续扩展。
- 嵌入式 PostgreSQL 二进制当前覆盖 Windows amd64 与 Linux amd64；其他平台需要补充对应依赖或改用 Docker。
- 本机没有 Docker，Docker Compose 配置与部署验证在 M8 完成。
- 后端集成测试会启动真实数据库进程，在受限沙箱里需要完全权限（见上方常见问题）。

## 关键设计

关键取舍（会话认证、试卷快照、服务端计时、提交幂等、判分与成绩可见性）见 [docs/design.md](docs/design.md)。它们是后续实现的依据，也会随实现更新。
