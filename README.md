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

- **管理员**：创建账号、修改角色、启停账号、重置密码
- **教师**：维护题库、组卷、发布考试、查看作答和统计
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

## 简历项目描述

> 基于 Spring Boot、React 和 PostgreSQL 开发在线考试系统，覆盖题库、组卷、限时作答、自动保存、超时交卷、自动判分和统计分析。通过服务端时钟、行锁、幂等提交和答案快照校验保证考试流程的一致性，并使用 Docker、GitHub Actions 和 Playwright 完成工程化交付。

## 文档

- [设计文档](docs/design.md)
- [部署文档](docs/deployment.md)
- [Docker 安装指南](docs/docker-install-guide.md)
- [演示脚本](docs/demo-script.md)

---
## 已交付

### M1：工程骨架与测试基线

- Spring Boot 3.5.16 后端、Java 21 目标版本、Maven Wrapper 3.9.16
- Flyway 迁移；统一错误响应（RFC 7807 ProblemDetail + 稳定 `code`）
- `local` / `test` profile 启动真实 PostgreSQL 16（Zonky embedded-postgres 2.2.3），不依赖 Docker 或系统安装的 PostgreSQL
- `/api/health` 健康检查（含数据库连通性）
- React 19 + TypeScript + Vite 8 前端骨架、API 客户端与测试基线

### M2：登录、角色与账号管理

- `V2__create_app_user.sql`：`app_user` 表、角色/状态约束、用户名小写不变量
- 首次启动时用 `APP_ADMIN_USERNAME` / `APP_ADMIN_PASSWORD` 创建初始管理员（已有管理员则忽略环境变量）
- 会话登录：BCrypt 密码校验、HttpOnly 会话 Cookie、8 小时会话、同源 Cookie
- CSRF：`GET /api/auth/csrf` 取 token，写请求带 `X-XSRF-TOKEN`；登录后轮换 token；CSRF 失败统一返回 403 `CSRF_INVALID`
- 接口：`GET /api/auth/me`、`POST /api/auth/login`、`POST /api/auth/logout`，以及 4 个管理员用户管理接口
- 管理员用户管理：分页列表、关键字/角色/状态筛选、新建、改显示名/角色/状态、重置密码
- 账号保护：不能停用或降级自己（`CANNOT_MODIFY_SELF`）；不能移除最后一个启用的管理员（`LAST_ADMIN`）；响应不包含密码哈希
- 前端：登录页、AuthContext、路由守卫、角色导航、管理员用户管理页（筛选、分页、新建/编辑/重置密码弹窗）
- 前端入口是 `/login`；登录后按角色跳转：管理员 → `/admin/users`，教师 → `/teacher/exams`，学生 → `/student/exams`

### M3：题库

- `V3__create_question_tables.sql`：`question`、`question_option`；选项随题目级联删除，选项 key/顺序有唯一约束
- 教师私有题库 API：分页列表（题型/题干关键字筛选）、详情、新建、全量更新（替换选项）、删除
- 服务端校验：单选恰好 1 个正确项、多选至少 1 个、判断固定 2 个选项且恰好 1 个正确项；题干/解析长度、2–8 个非空选项；选项 key 与顺序由服务端生成
- 访问控制：`/api/questions/**` 仅 TEACHER；列表只返回本人题目；访问、修改或删除他人题目返回 404
- 前端：教师导航新增“题库”；题库列表（筛选、分页、删除确认）；新建/编辑页（题型切换、判断固定选项、正确项标记、服务端校验错误展示）
- 教师顶部导航提供“题库”“考试”两个入口

### M4：组卷、发布与快照

- `V4__create_exam_tables.sql`：`exam`、`exam_question`、`exam_question_option`；发布状态与发布时间一致性约束、窗口/时长/分值约束、来源题外键 `ON DELETE SET NULL`、同一来源题不重复加入的部分唯一索引
- 考试 API（TEACHER，仅本人）：列表（status/keyword 筛选、分页）、新建、详情、改元数据、删除（仅草稿）、发布
- 组卷：从题库加入题目时复制题型、题干、选项、正确项、解析为快照；支持调整分值、上下移动排序和移除；同一来源题不能重复加入
- 发布校验：至少 1 题；选项与正确项完整；结束时间晚于当前时间；及格分为空或不超过总分；发布后元数据和试卷冻结，任何修改返回 409 `EXAM_NOT_DRAFT`
- 有效阶段由服务端时钟推导：草稿 / 已发布未开始 / 进行中 / 已结束；列表与详情返回题数与总分（不落库存储）
- 前端：教师“考试”列表（筛选、分页、删除确认）；新建考试页；草稿编辑页（元数据、从题库搜索/筛选添加题目、分值、排序、移除、发布确认）；发布前自动保存已改动的元数据；发布后只读并显示“查看统计”（M7 统计页）
- 时间按浏览器本地时区输入和显示，前端转换为 UTC ISO 字符串发送

### M5：作答会话与自动保存

- `V5__create_attempt_tables.sql`：`exam_attempt`（每场考试每名学生唯一）、`attempt_answer_option`；状态与提交字段一致性约束、`(option_id, exam_question_id)` 复合外键
- 学生考试 API：已发布考试分页列表（按开始时间倒序，带阶段、题数、总分、`myAttempt`）；开始/取回作答（幂等、时间窗校验、`deadlineAt = min(now + duration, endAt)`）；读取作答状态（不含正确项和解析）；保存/替换/清空单题选择
- 并发与归属：开始作答时锁定考试行，保存答案时锁定作答行；学生只能读写本人的作答，访问他人作答应返回 404；`/api/student/**`、`/api/attempts/**` 与开始作答的精确路径只允许 STUDENT
- 服务端截止校验：截止后的保存请求返回 409 `EXAM_TIME_UP` 且不写入；M6 已实现 TIMEOUT 结算、自动交卷与判分
- 前端：“我的考试”列表（阶段、本人作答状态、开始前确认）；作答页（吸顶倒计时、已保存/保存中/保存失败、题号导航、按题型单选/多选）；自动保存队列（500ms 合并、同一题只保留最新值、串行发送、网络失败退避重试、4xx 停止重试）；用保存响应的 `serverTime` 校正倒计时；刷新后从服务端恢复已保存选择。**未收到服务端确认的本地草稿**（含清空答案/多选）同时写入当前标签页的 `sessionStorage`，刷新后先覆盖显示并自动重发，收到保存响应后才清除；提交成功后主动清空草稿。
- 倒计时归零时禁用输入并提示时间到；M6 增加提交、自动交卷与判分，M7 已实现成绩页与解析可见性

### M6：提交、超时与判分

- 提交 API：`POST /api/attempts/{attemptId}/submit` 支持可选的完整答案快照 `{answers:[...]}`；快照整体替换已保存答案，逐题校验并校验整个快照，非法快照整体回滚；没有 `answers` 字段或没有请求体时按已保存答案判分
- 判分规则：所选选项集合与正确项集合完全一致才得该题满分，多选题无部分分；未作答 0 分；`maxScore` 为试卷题分值之和；提交后固化 `score`、`maxScore`、`submittedAt`、`submitReason`
- 幂等与并发：重复提交忽略请求体并返回已存结果；提交、保存、超时结算都以 attempt 行锁串行化；`submittedAt` 固化到数据库精度，重复响应结果一致
- 超时：`submit` 在截止后忽略快照，按已落库答案以 `TIMEOUT` 结算（`submittedAt = deadlineAt`）；`GET`/保存/再次开始遇到已到期未结算作答时先惰性结算；后台调度器每 10 秒扫描一次到期作答（`APP_AUTOSUBMIT_INTERVAL_MS` 可调，`test` profile 关闭调度线程）
- 前端：作答页顶部“提交”按钮和确认框（提示未作答题数，提交当前全部答案快照）；倒计时归零自动提交且只触发一次；保存遇到 `EXAM_TIME_UP`/已提交时尝试拉回交卷结果；交卷失败显示错误与“重试交卷”；交卷成功后跳转成绩页（M7 起）
- 快照语义：提交快照是整份答案；未作答的题目发送空数组，快照中省略的题目按未作答处理（不会合并旧的已保存选择）；完整成绩页、答案解析和教师统计在 M7 已实现

### M7：成绩与统计

- 学生成绩 API：`GET /api/attempts/{attemptId}/result`；提交后立即返回分数/满分、及格分与是否及格、提交时间与方式；`reviewAvailable = now >= exam.endAt`，仅考试结束后返回逐题选择、正确答案、得分、解析和选项正确标记；结束前响应不包含答案/解析；他人成绩 404，进行中的作答 409 `ATTEMPT_NOT_SUBMITTED`（已到期则先惰性结算）
- 教师作答列表 API：`GET /api/exams/{id}/attempts?page=&size=`，仅考试所有者且已发布（草稿 409 `EXAM_NOT_PUBLISHED`，他人 404）；返回学生 username/displayName、状态、分数、开始/截止/提交时间与提交原因；按提交时间倒序、进行中在后；读取前惰性结算过期作答
- 教师统计 API：`GET /api/exams/{id}/stats`；作答数/已提交/进行中、平均/最高/最低分、及格率（未设置及格分或无提交为 null）、五段分数分布、逐题作答数/正确人数/正确率（无提交时 accuracy 为 null）；读取前惰性结算
- 统计口径：`attemptCount = submittedCount + inProgressCount`；分数只算已提交；及格率 `score >= passScore` / 已提交数；分数段按 `score / maxScore` 分为 `[0,60)`、`[60,70)`、`[70,80)`、`[80,90)`、`[90,100]`；逐题正确率 = 得满分人数 / 已提交数，多选无部分分
- 前端：成绩页 `/student/attempts/:attemptId/result`（分数、及格状态、提交信息；考试结束后显示逐题选择/正确答案/解析，结束前提示并可手动刷新）；教师统计页 `/teacher/exams/:examId/stats`（概览卡片、CSS 分数段条形图、逐题正确率表、分页作答列表）；提交/自动交卷成功后跳转成绩页，作答页刷新遇到 409 自动转成绩页，学生考试列表对已提交/已结束作答提供“查看成绩”
- M7 无新增迁移，沿用 V5 的 attempt/answer 表；统计与作答列表读取前的惰性结算复用 M6 的 TIMEOUT 结算逻辑

### M8：交付与部署

- **交付物**：两个 `Dockerfile`、`docker-compose.yml`（PostgreSQL 16 + backend + Nginx 前端）、`frontend/nginx.conf`（SPA 回退与 `/api/` 同源反代）、`.dockerignore`、`.github/workflows/ci.yml`、`docs/deployment.md`、`docs/demo-script.md`
- **Docker Compose**：数据库使用命名卷，数据库和后端不向主机暴露端口，只映射 Nginx；后端启动时自动 Flyway 迁移；数据库健康检查通过后才启动 backend
- **CI**（GitHub Actions）：后端 `./mvnw verify`（真实嵌入式 PostgreSQL）、前端 typecheck/lint/test/build、e2e job 用 Compose 构建完整栈后跑 Playwright；e2e job 还执行 `docker compose config` 和健康等待
- **Playwright E2E**：`frontend/e2e/main-flow.spec.ts` 覆盖主链路——教师新建两道题、组卷、发布 → 学生登录、开始作答、自动保存 → 刷新恢复 → 提交 → 成绩页 → 教师查看统计与作答列表
- **演示种子**：`APP_SEED_DEMO=true` 时创建 `demo.teacher` / `demo.student`（密码 `DemoPass1!`，仅本地演示）和一场已发布演示考试（三题、15 分、及格分 10）；种子幂等，已有账号不修改
- **版本**：M8 起后端版本为 `0.1.0`；已打 tag `v0.1.0`
- **验证现状**：GitHub Actions CI 已实际跑通 backend、frontend、e2e 三个 job；e2e job 在 Docker Compose 容器栈中启动 PostgreSQL + backend + Nginx，并运行 Playwright 主链路。本机无 Docker，本机 E2E 使用原生后端（local profile + 独立嵌入式 PG + 演示种子）+ Vite + Chromium 通过；未做公网部署
- **演示视频**：脚本与彩排清单见 `docs/demo-script.md`；本地 E2E 已作为流程演练通过，实际配音/录屏视频需本人录制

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

用 `.env` 里的管理员账号登录后会进入用户管理页，可以创建教师/学生账号、停用账号或重置密码。教师登录后可以进入“题库”和“考试”：创建考试草稿、从题库加题组卷、调整分值和顺序、发布；发布后考试只读，可在“查看统计”里看概览、分数段、逐题正确率和作答列表。学生登录后进入“我的考试”，可开始正在进行的考试、自动保存答案、提交或到点自动交卷；提交后进入成绩页，考试结束前只显示分数，结束后可查看答案与解析。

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
- 发布不可撤销；草稿可以删除，已发布考试只能查看和查看统计；目前没有班级/名单分配，所有已发布考试将对所有启用学生可见（M5 已实现）。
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

## 接口速览（M2–M7）

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/auth/csrf` | 公开 | 取 CSRF token，返回 `{token, headerName}` |
| POST | `/api/auth/login` | 公开（需 CSRF） | `{username, password}`；建立会话并返回当前用户 |
| POST | `/api/auth/logout` | 登录 | 注销并失效会话 |
| GET | `/api/auth/me` | 登录 | 当前用户 |
| GET | `/api/admin/users` | ADMIN | 分页列表，支持 keyword/role/enabled |
| POST | `/api/admin/users` | ADMIN | 新建用户 |
| PATCH | `/api/admin/users/{id}` | ADMIN | 改显示名/角色/启用状态 |
| POST | `/api/admin/users/{id}/reset-password` | ADMIN | 重置密码 |
| GET | `/api/questions` | TEACHER | 本人题库分页列表，支持 keyword/type |
| POST | `/api/questions` | TEACHER | 新建题目（服务端生成选项 key 与顺序） |
| GET | `/api/questions/{id}` | TEACHER 本人 | 题目详情（含正确项） |
| PUT | `/api/questions/{id}` | TEACHER 本人 | 全量更新并替换选项 |
| DELETE | `/api/questions/{id}` | TEACHER 本人 | 删除题目 |
| GET | `/api/exams` | TEACHER | 本人考试分页列表，支持 status/keyword |
| POST | `/api/exams` | TEACHER | 新建草稿考试 |
| GET | `/api/exams/{id}` | TEACHER 本人 | 考试详情与试卷快照（含正确项、解析） |
| PUT | `/api/exams/{id}` | TEACHER 本人 | 更新草稿元数据；已发布返回 409 |
| DELETE | `/api/exams/{id}` | TEACHER 本人 | 删除草稿；已发布返回 409 |
| POST | `/api/exams/{id}/questions` | TEACHER 本人 | 从题库加题并生成快照 |
| PUT | `/api/exams/{id}/questions/{examQuestionId}` | TEACHER 本人 | 调整试卷题分值 |
| PUT | `/api/exams/{id}/questions/order` | TEACHER 本人 | 重新排序（必须是全部题目的排列） |
| DELETE | `/api/exams/{id}/questions/{examQuestionId}` | TEACHER 本人 | 从草稿试卷移除题目 |
| POST | `/api/exams/{id}/publish` | TEACHER 本人 | 校验并发布；校验失败返回 400/409 |
| GET | `/api/exams/{id}/attempts` | TEACHER 本人且已发布 | 作答列表，分页；按提交时间倒序、进行中在后；读取前惰性结算 |
| GET | `/api/exams/{id}/stats` | TEACHER 本人且已发布 | 概览、分数段、逐题正确率与作答列表统计；读取前惰性结算 |
| GET | `/api/student/exams` | STUDENT | 所有已发布考试分页列表，含阶段与本人 `myAttempt` |
| POST | `/api/exams/{examId}/attempts` | STUDENT | 开始或取回本人作答（幂等） |
| GET | `/api/attempts/{attemptId}` | STUDENT 本人 | 作答状态、题目与已保存选择（不含正确项/解析） |
| PUT | `/api/attempts/{attemptId}/answers/{examQuestionId}` | STUDENT 本人 | 替换/清空单题选择；超时返回 409 |
| POST | `/api/attempts/{attemptId}/submit` | STUDENT 本人 | 可选快照提交；幂等返回分数/满分/提交原因；超时按已保存答案以 TIMEOUT 结算 |
| GET | `/api/attempts/{attemptId}/result` | STUDENT 本人 | 成绩与提交信息；`endAt` 后才返回 `review`（逐题选择、正确答案、得分、解析）；未提交 409 |

完整清单与字段约定见 [docs/design.md](docs/design.md) 第 5 节。

## 关键设计

关键取舍（会话认证、试卷快照、服务端计时、提交幂等、判分与成绩可见性）见 [docs/design.md](docs/design.md)。它们是后续实现的依据，也会随实现更新。

