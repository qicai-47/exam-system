# 在线考试系统

[![CI](https://github.com/qicai-47/exam-system/actions/workflows/ci.yml/badge.svg)](https://github.com/qicai-47/exam-system/actions/workflows/ci.yml)

一个可部署的全栈在线考试系统，覆盖管理员账号管理、教师题库与组卷、学生限时作答、自动保存、幂等提交、超时交卷、自动判分、成绩复盘和教师统计。

项目定位是个人全栈作品和可演示的 MVP，重点展示业务闭环、并发与一致性处理、权限控制、测试和部署能力。

## 界面预览

以下位置用于放置项目截图。将图片放入 `docs/screenshots/` 后即可替换占位文件。

| 登录页 | 教师组卷 | 学生作答 |
| --- | --- | --- |
| ![登录页](docs/screenshots/login.png) | ![教师组卷](docs/screenshots/teacher-exam.png) | ![学生作答](docs/screenshots/student-attempt.png) |

| 成绩复盘 | 教师统计 |
| --- | --- |
| ![成绩复盘](docs/screenshots/result.png) | ![教师统计](docs/screenshots/stats.png) |

## 核心功能

- **管理员**：创建账号（密码二次确认、可切换显示密码）、修改角色、启停账号、重置密码
- **教师**：维护题库、组卷、发布考试、撤回/重新发布考试、查看在册学生数、查看作答和统计
- **学生**：开始考试、限时作答、自动保存、刷新恢复、提交和查看成绩
- **工程能力**：服务端时钟、提交幂等、行锁串行化、答案快照校验、超时自动交卷、RBAC 资源隔离
- **交付能力**：Flyway 迁移、Docker Compose、Nginx、GitHub Actions、Playwright E2E

## 技术栈

| 层次 | 技术 |
| --- | --- |
| 后端 | Spring Boot 3.5.16、Java 21、Spring Security、JPA、Flyway |
| 前端 | React 19、TypeScript、Vite 8 |
| 数据库 | PostgreSQL 16 |
| 测试 | JUnit、MockMvc、Vitest、Playwright |
| 部署 | Docker Compose、Nginx、GitHub Actions |

## 系统架构

```mermaid
flowchart LR
  B[浏览器] --> N[Nginx\nSPA 静态资源与 /api 反向代理]
  N --> F[React + Vite]
  N --> A[Spring Boot API]
  A --> S[Spring Security\n会话认证与 CSRF]
  A --> P[(PostgreSQL 16)]
  A --> M[Flyway\n数据库迁移]
```

核心流程是教师创建题库和考试，发布后生成不可变试卷快照。学生开始作答后，答案通过服务端接口自动保存，提交时按完整快照校验并判分，教师可以查看成绩列表和统计。

## 快速启动

### Docker Compose

```powershell
git clone https://github.com/qicai-47/exam-system.git
cd exam-system
Copy-Item .env.example .env
# 编辑 .env，至少修改数据库密码和管理员密码
docker compose up --build -d
```

启动后访问：

```text
http://localhost:8080
```

检查后端：

```powershell
Invoke-RestMethod http://localhost:8080/api/health
```

### 本地开发

后端和前端的原生启动方式见 [部署文档](docs/deployment.md)。完整 Docker 安装与排错说明见 [Docker 安装指南](docs/docker-install-guide.md)。

## 本地演示账号

仅在 `.env` 设置 `APP_SEED_DEMO=true` 时创建，**不要用于生产环境**。

```text
教师账号：demo.teacher
学生账号：demo.student
密码：DemoPass1!
```

## 文档

- [项目交付历史](docs/project-history.md)
- [API 接口速览](docs/api.md)
- [设计文档](docs/design.md)
- [部署文档](docs/deployment.md)
- [Docker 安装指南](docs/docker-install-guide.md)
- [演示脚本](docs/demo-script.md)

---
## 目录结构

```text
.
├─ backend/                         Spring Boot 后端
│  ├─ src/main/java/com/liangxuecai/examsystem/
│  │  ├─ auth/                      登录、UserDetails、会话与 CSRF 接口
│  │  ├─ user/                      用户实体、管理员用户管理与初始管理员
│  │  ├─ question/                  题库实体、校验、CRUD 与教师归属
│  │  ├─ exam/                      考试/试卷快照实体、组卷、发布与阶段推导
│  │  ├─ attempt/                   作答会话、答案保存、提交判分、成绩与统计
│  │  ├─ config/                    SecurityConfig、嵌入式 PG、属性配置
│  │  ├─ common/                    ProblemDetail 错误、分页、ApiException
│  │  └─ health/                    /api/health
│  ├─ src/main/resources/           application*.yml、Flyway 迁移
│  ├─ src/test/                     集成测试与单元测试
│  ├─ Dockerfile / .dockerignore
│  └─ pom.xml                       版本 0.1.0
├─ frontend/                        React + TypeScript + Vite
│  ├─ src/api/                      请求封装、CSRF、认证/管理员/题库/考试/作答 API
│  ├─ src/auth/                     AuthContext、路由守卫、角色跳转
│  ├─ src/attempt/                  useCountdown、useAutoSave、useAutoSubmitOnExpiry
│  ├─ src/pages/                    登录页、管理员用户管理页、教师题库/考试/统计页、学生考试/作答/成绩页
│  ├─ src/components/               AppLayout、Modal、PageShell 等
│  ├─ e2e/                          Playwright 主链路
│  ├─ Dockerfile / nginx.conf / .dockerignore
│  └─ vitest.config.ts / playwright.config.ts
├─ docker-compose.yml               db + backend + frontend（Nginx）
├─ .github/workflows/ci.yml         后端、前端、Compose + E2E CI
├─ docs/design.md、deployment.md、demo-script.md
├─ .env.example
└─ .gitignore / .gitattributes
```

## 本地运行

### 环境要求

- JDK 21+（在 JDK 24 上验证；编译目标为 21）
- Node.js 22.13+（在 Node 24.11.1 上验证）
- 首次构建需要联网下载 Maven/npm 依赖
- **不需要 Docker，也不需要预装 PostgreSQL**（本地开发由嵌入式 PostgreSQL 16 提供）

### 1. 配置 `.env`（M2 必须）

```powershell
Copy-Item .env.example .env
# macOS/Linux: cp .env.example .env
```

编辑 `.env`，至少设置：

```dotenv
APP_ADMIN_USERNAME=admin
APP_ADMIN_PASSWORD=请换成一个足够强的密码
```

- 本地 `local` profile 会从工作目录及其上级目录读取 `.env`；`.env` 已被 `.gitignore` 忽略，仓库里只有不含真实密钥的 `.env.example`。
- 后端只有在**没有任何管理员**时才会用这两个值创建初始管理员；之后修改 `.env` 不会改已有密码。需要改密码时登录管理员账号，在用户管理里“重置密码”（可以重置自己）。
- 若首次启动没有 `.env`、也没有管理员，服务会拒绝启动并提示设置 `APP_ADMIN_USERNAME` / `APP_ADMIN_PASSWORD`。
- `test` profile 不读取 `.env`，测试有独立的测试账号；生产/Docker 通过环境变量或 `env_file` 注入。
- 可选：`APP_AUTOSUBMIT_INTERVAL_MS` 控制后台超时结算扫描间隔（毫秒），默认 10000；`test` profile 关闭调度线程。
- 可选：本地演示可设置 `APP_SEED_DEMO=true`；启动后创建 `demo.teacher` / `demo.student`（密码 `DemoPass1!`）和一场演示考试。不要在生产环境开启。
- 前端变量单独放在 `frontend/.env`，模板见 [frontend/.env.example](frontend/.env.example)。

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

- `local` profile 启动嵌入式 PostgreSQL 16，首次运行会解压数据库二进制并初始化到 `backend/.data/postgres`，之后复用。删除 `backend/.data` 可以重置本地数据库（包括初始管理员）。
- Flyway 会自动执行 V2–V5 迁移并创建初始管理员。
- 健康检查：`GET http://localhost:8080/api/health` → `{"status":"UP","db":"UP"}`。
- 不指定 profile 时使用 `application.yml` 中的外部 PostgreSQL 和数据源环境变量；本地开发请显式使用 `local`。

### 3. 启动前端

```powershell
cd frontend
npm install
npm run dev
```

访问 http://localhost:5173 。Vite 会把 `/api` 代理到 `http://localhost:8080`；代理目标可用进程环境变量 `VITE_API_PROXY_TARGET` 覆盖。

用 `.env` 里的管理员账号登录后会进入用户管理页，可以创建教师/学生账号、停用账号或重置密码；登录和设置密码时可切换显示密码，创建用户和重置密码时都需要二次确认。教师登录后可以进入“题库”和“考试”：创建考试草稿、从题库加题组卷、调整分值和顺序、发布；发布后试卷只读，可撤回考试（学生端不再显示且不能新建作答，已有作答和统计保留）并可重新发布，还可以在考试页看到已启用的在册学生数，在“查看统计”里看概览、分数段、逐题正确率和作答列表。学生登录后进入“我的考试”，可开始正在进行的考试、自动保存答案、提交或到点自动交卷；提交后进入成绩页，考试结束前只显示分数，结束后可查看答案与解析。

## 测试与检查

```powershell
# 后端：编译 + 单元/集成测试 + 打包（测试自己启动隔离的嵌入式 PostgreSQL 16）
cd backend
.\mvnw.cmd verify

# 前端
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

- 后端测试使用真实 PostgreSQL 16 + Flyway，不使用 H2。测试数据目录在 `backend/target/embedded-pg/` 下，每次运行使用独立随机目录；`.\mvnw.cmd clean` 可清理。
- 后端测试走真实 CSRF cookie/header 流程和真实登录会话，不使用 `.with(csrf())` 或伪造用户绕过安全链。
- 前端测试默认使用 Vitest worker threads，避免部分受限环境阻止子进程 fork。
- 当前本地测试数量：后端 58（新增 2 个真实 PostgreSQL 并发回归），前端 64（19 个测试文件，新增本地草稿恢复、成功确认前保留、新编辑覆盖旧在途请求等回归），Playwright E2E 1 个主链路。
- Docker Compose 与 CI 的说明见 [docs/deployment.md](docs/deployment.md)。

### 验证记录（2026-12-21 本地加固更新）

- **2026-12-21 本地加固验证**：`backend/./mvnw.cmd verify`：**58/58**，0 failures/errors/skipped；新增 `HardeningConcurrencyIntegrationTests` 在真实 PostgreSQL 16 上验证「并发发布 vs 加题」只能线性化为先加后发或后加被 409 拒绝，以及「两个管理员并发互相降级」只能成功一个，最后一个启用管理员保留。`frontend/npm.cmd test`：**64/64**；`typecheck`、`lint`、`build` 通过。新增乐观本地草稿：未确认的答案保存在 `sessionStorage`，刷新后自动显示并重发，服务端确认前不会清除，同一题的新编辑优先于在途旧请求。
- **GitHub Actions CI #1 的通过记录属于此前的 `f4737a6`**；本轮加固不把本地测试冒充新的远端 CI 结果，推送后应等待新的 workflow 结果再更新徽章/验证说明。
- 后端 `verify`：56/56 通过，其中 M7 新增 5 个：成绩可见性与权限、成绩读取时的超时惰性结算、教师作答列表分页/排序/惰性结算、分数段边界与逐题正确率统计、无提交/无及格分场景
- 前端 `npm test`：57/57 通过（18 个测试文件，M7 新增/更新 6 个：成绩页可见性、逐题回顾、加载失败、教师统计页、学生成绩入口、已提交作答跳转成绩页）；`npm run typecheck`、`npm run lint`、`npm run build` 通过
- M2 阶段已用打包后的后端 jar + 临时嵌入式 PG 做过真实登录/管理接口冒烟；M3–M7 接口通过真实登录会话 + CSRF + PostgreSQL 集成测试验证
- M8 本地 E2E：原生后端（local profile、独立嵌入式 PG、演示种子）+ Vite + Chromium，1/1 主链路通过
- GitHub Actions CI #1（commit `f4737a6`）通过：backend、frontend、e2e 三个 job 全部成功；e2e job 已在 Docker 环境验证 Compose + Nginx + Playwright
- M8 本机：无 Docker，未在本机执行 Compose；未部署公网地址

## 安全与已知限制

- 会话 Cookie：HttpOnly、SameSite=Lax，生产环境通过 `APP_SESSION_COOKIE_SECURE=true` 启用 Secure；会话 8 小时。
- CSRF：除 GET/HEAD/OPTIONS 外的写请求都需要 token；token 在登录后轮换；CSRF 失败返回 403 `CSRF_INVALID`。
- 密码用 BCrypt 存储；接口从不返回密码哈希。密码长度 8–72 个字符，且 UTF-8 编码不超过 72 字节。
- 登录失败统一返回 401 `INVALID_CREDENTIALS`，不区分“用户不存在 / 密码错误 / 已停用”。
- **已知限制**：管理员停用账号或修改角色后，用户已有的会话不会立即失效或刷新权限，直到其登出或会话过期（本轮修复了并发最后管理员保护，会话即时吊销仍未实现）。
- 暂无登录限流、验证码、自助找回密码；忘记密码需要管理员重置。
- 题库目前只支持纯文本题干/选项/解析，不支持图片、富文本、公式和批量导入导出。
- 发布后可以撤回为 `WITHDRAWN`（学生端隐藏、已有作答保留），撤回后可以重新发布或继续查看统计；已发布/已撤回考试不能改题或删除；目前没有班级/名单分配，所有已发布考试将对所有启用学生可见（M5 已实现）。
- 考试时间按浏览器本地时区输入，前端转换为 UTC 保存；教师统计页的分数段图使用原生 CSS 条，不引入图表库。
- **单实例会话**：HTTP 会话保存在应用内存中，后端重启会让登录态失效；当前不要直接横向扩容到多个无粘性会话实例，后续需共享 Session 存储或无状态令牌。本地草稿使用 `sessionStorage`：刷新/同标签页跳转可恢复，关闭标签页后会丢失；多标签页同时作答同一 attempt 仍可能最后写入者覆盖，这不等同于离线可靠队列。
- **交付验证边界**：GitHub Actions 已在 Docker 环境跑通 Compose + E2E；本机无 Docker，未在本机实际启动 Compose；当前未提供公网在线地址/自定义域名。
- 演示种子创建的账号/密码（`demo.teacher` / `demo.student`，`DemoPass1!`）和演示考试仅用于本地演示，生产必须关闭 `APP_SEED_DEMO` 并更换所有密码。
- 成绩页在交卷后立即显示分数与及格状态；答案、解析与逐题得分只在考试 `endAt` 之后返回，页面需要手动刷新（不做自动轮询）。读取成绩、统计和作答列表前会按截止时间惰性结算到期的进行中作答。
- 定时结算依赖后台调度器（默认每 10 秒扫描一次，`APP_AUTOSUBMIT_INTERVAL_MS` 可调）以及学生读写时的惰性结算；多实例同时扫描由 attempt 行锁和状态判断保证只结算一次。
- 学生考试列表不会自动轮询阶段变化（例如“未开始”变为“进行中”），需要手动刷新；作答页的倒计时会根据服务端时间校正，刷新后恢复已保存选择及本标签页未确认的本地草稿。
- 受限沙箱（如 DSH 的低完整性沙箱）里启动嵌入式 PostgreSQL 可能报 `pg_ctl: could not create restricted token: error code 87`；请在普通终端运行，或给该命令完全权限。

## 常见问题

- **启动报“未找到管理员账号”**：按上面的步骤创建 `.env` 并设置 `APP_ADMIN_USERNAME` / `APP_ADMIN_PASSWORD`；如果已有 `.env`，确认值不为空。
- **初始管理员密码忘了/用成了示例值**：用该密码登录后在“用户管理”里重置自己的密码；或者删除 `backend/.data` 后重新启动，让初始化重新执行（会清空本地数据）。
- **登录后又遇到 403 `CSRF_INVALID`**：前端会在登录/登出后刷新 token，并在 403 时自动重试一次；如果手动用 curl/Postman 调接口，需要先 `GET /api/auth/csrf`，带 Cookie 并设置 `X-XSRF-TOKEN` 头。
- **PowerShell 不允许运行 `npm.ps1`**：改用 `npm.cmd`，或执行 `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`。
- **Port 8080 被占用**：用 `SERVER_PORT` 换端口，并同步设置前端代理目标 `VITE_API_PROXY_TARGET`。
- **网络较慢**：
  - npm：`npm install --registry=https://registry.npmmirror.com`
  - Maven：在 `~/.m2/settings.xml` 配置镜像（如 `https://maven.aliyun.com/repository/public`），或运行时加 `-s <settings.xml>`
  - Maven Wrapper 下载 Maven 发行版时，可设置 `MVNW_REPOURL=https://maven.aliyun.com/repository/public`
- **后端嵌入式 PostgreSQL 二进制**：当前覆盖 Windows amd64 与 Linux amd64；其他平台需要补充对应依赖或用 Docker。

## 关键设计

关键取舍（会话认证、试卷快照、服务端计时、提交幂等、判分与成绩可见性）见 [docs/design.md](docs/design.md)。它们是后续实现的依据，也会随实现更新。
