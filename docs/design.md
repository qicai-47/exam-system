# 在线考试系统 MVP 设计（v0.1）

> 状态：**M8 交付完成（v0.1.0）**（2026-12-17）
> GitHub Actions CI 已通过（backend、frontend、Compose + Playwright E2E）；本机无 Docker，未做公网部署。
> 本文档随实现更新；字段级契约以最终代码和 README 为准。

## 0. 一句话目标与完成标准

一句话：**管理员建账号；教师建题库、组卷、发布；学生在服务端计时下作答并自动保存；提交幂等、超时自动交卷、客观题自动判分；教师看到统计。**

“完成”的判断标准不是功能数量，而是：

| 维度 | 标准 |
| --- | --- |
| 可演示 | 主链路能现场走通；刷新恢复、重复提交、倒计时归零、超时后才到达的请求这些异常路径可信 |
| 可验证 | 后端集成测试运行在真实 PostgreSQL 上；关键规则有自动化测试；前端有组件测试；主链路有 E2E |
| 可解释 | 每个关键取舍能说清“选了什么、放弃了什么、代价是什么”，并沉淀到 README |
| 可交付 | README、测试、部署说明、演示视频、可复现的本地启动 |

## 1. 范围

### 1.1 MVP 包含

1. **账号与权限**
   - 管理员创建/停用账号、改显示名与角色、重置密码；不参与出题与阅卷。
   - 教师、学生、管理员登录/登出；接口级角色校验 + 资源归属校验（不能看/改别人的题库、试卷、作答）。
   - 不做自助注册；初始管理员由环境变量在首次启动时创建。
2. **题库**
   - 教师私有题库；默认题型：单选、多选、判断（待确认是否加填空/简答）。
   - 题干、选项、正确项、解析；增删改查、按题型/关键字筛选、分页。
3. **组卷与发布**
   - 教师创建考试（标题、说明、时长、开始/结束时间、可选及格分）。
   - 从题库选题加入试卷（**加入时复制快照**）、设分、排序、移除。
   - 发布前校验；发布后不可改；状态只存 `DRAFT / PUBLISHED`，已发布考试的“未开始 / 进行中 / 已结束”由时间推导。
4. **学生作答**
   - 只对已发布且处于时间窗内的考试可开始；每场考试只有一次作答机会。
   - 服务端记录开始时间与截止时间；客户端只负责按服务端时间渲染倒计时。
   - 逐题自动保存；刷新页面/换标签页/重新登录后可继续；截止后写入被拒绝。
5. **提交、超时与判分**
   - 提交幂等：重复提交返回同一结果；重复点击、自动交卷与手动提交并发时只判分一次。
   - 超时自动交卷：定时任务扫描 + 读取时惰性结算 + 客户端到点自动交卷。
   - 客观题自动判分；满分、得分在提交时固化。
6. **成绩与统计**
   - 学生查看本人成绩；考试结束后可查看答案、解析与逐题得分。
   - 教师查看本人考试的作答列表、提交/进行中人数、平均/最高/最低分、及格率（若设置及格分）、分数段分布、逐题正确率。

### 1.2 明确不做（本期）

- 手机 App、支付、复杂微服务、强制 AI 功能。
- 班级/课程/选课、按班级或名单分配考试（**本期所有启用的学生都能看到所有已发布考试**；这是为了压缩范围的取舍，见 3.6）。
- 重考/补考、教师提前结束考试、撤销发布、删除已发布考试。
- 主观题（简答/论述）人工阅卷、填空题自动判分、编程题；部分给分。
- 题目图片/富文本/公式、批量导入导出、成绩导出、消息通知、防作弊/切屏检测。
- 多教师协作、共享题库、多租户/多机构、国际化。
- 登录限流/验证码/找回密码；自助修改密码（教师/学生密码由管理员重置；后续可加）。

### 1.3 默认前提（已确认）

- 部署为**单实例、前后端同源**；会话存储在应用内存中，重启会掉登录。
- 考试不设“开考后 xx 分钟内不得入场”等附加规则；在 `endAt` 前都可以开始，但截止时间取 `min(开始时 + 时长, endAt)`。
- 没有宽限期：服务端时钟到达截止时间后，只使用**已落库**的答案判分。客户端在提交时会附带当前答案快照，若请求在截止前到达会被应用；截止后到达则忽略（见 3.4）。
- 题型默认单选/多选/判断；每题最少 2 个、最多 8 个选项（判断固定 2 个）。
- 所有时间以服务端时钟为准；数据库存 UTC，接口用带偏移的 ISO-8601，前端按浏览器本地时区显示。

## 2. 技术栈与架构

### 2.1 建议方案

| 层 | 选型 | 说明 |
| --- | --- | --- |
| 后端 | **Spring Boot 3.5.16 + Java 21** | 本机 JDK 24，编译目标设为 21；Maven Wrapper 3.9.x（本机 Maven 3.6.0 太旧） |
| 数据 | **PostgreSQL 16 + Flyway + Spring Data JPA** | Flyway 管结构变更；Hibernate 只做 `validate`，不让它改表 |
| 认证 | **Spring Security 会话 + Cookie + CSRF** | 见 3.1；备选 JWT |
| 前端 | **React + TypeScript + Vite + React Router** | 轻量自写组件 + CSS，不引重型 UI 库；包管理用 npm |
| 测试 | JUnit 5 / MockMvc / 嵌入式 PostgreSQL；Vitest + Testing Library；Playwright | 见第 7 节 |
| 部署 | Docker Compose：PostgreSQL + backend + Nginx（静态前端 + `/api` 反代） | 同源，Cookie 方案最简单 |

**为什么是 Spring Boot**

- 你原本就倾向它；如果目标是 Java 后端岗位，这个项目能展示 Spring Security、事务与锁、定时任务、JPA/SQL、Flyway 这些真正会被问到的内容。
- 代价是样板和依赖下载量比 FastAPI 大，启动慢一些。FastAPI 的优势是更快写出 API；如果更想投 Python/全栈岗或想压缩工期，换 FastAPI 完全可行，**数据模型、接口清单、页面流程不用改**。
- 版本选 3.5.16 而不是当前最新的 4.2.0：4.x 是新的 major 版本（Jackson 3、starter 模块调整等），教程和排错资料还在追赶；3.5.x 仍在发补丁，适合 MVP。升级 4.x 可以当作后续练习。Java 目标版本用 21 LTS，部署镜像也用 21。

**为什么不用 JWT（默认）**：见 3.1，这是本项目的核心取舍之一。

### 2.2 架构

```text
浏览器（React SPA）
   │  同源 fetch /api（开发：Vite proxy；生产：Nginx 反代）
   ▼
Spring Boot 单体
   ├─ REST API（会话认证 + 角色/归属校验）
   ├─ 判分与统计服务
   └─ 定时任务：扫描并结算超时作答
   │
   ▼
PostgreSQL 16
```

- 后端按业务模块分包：`auth / user / question / exam / attempt / stats / common`，每个模块内 controller / service / repository / domain / dto。
- 前端结构：`src/api`（fetch 封装、CSRF、错误处理）、`src/auth`（AuthContext、路由守卫）、`src/pages/student|teacher|admin`、`src/components`、`src/hooks`（倒计时、自动保存）。
- 单实例、内存会话；定时任务在应用内。多实例不是本期目标，但交卷的幂等/锁设计不依赖“只有一个实例”这一假设。

### 2.3 本机环境与对策

当前机器：JDK 24、Maven 3.6.0、Node 24.11 / npm 11.6、有 Git；**没有 Docker、没有 PostgreSQL、当前进程不是管理员**；Node 可达 npm/Maven 仓库（curl/PowerShell 走系统 TLS 失败，用 Node 或 Maven 下载）。

- **PostgreSQL**：本地开发和测试使用真实 PostgreSQL 16 的嵌入式二进制（Zonky `embedded-postgres` 2.2.3，已验证），不依赖 Docker；部署用 PostgreSQL 16 容器。注意：在低权限/受限沙箱里，`pg_ctl` 可能无法创建启动所需的受限令牌（Windows 上表现为 error code 87）；后端测试请在普通终端运行，或在 DSH 中给该命令完全权限。
- **Maven**：用 Maven Wrapper 3.9.x；不依赖系统 Maven 3.6.0。
- **前端**：`npm.cmd`（PowerShell 执行策略禁止 `npm.ps1`）或把执行策略调到 RemoteSigned；不引入 pnpm。
- **Docker Compose 的验证**：本机无法运行；M8 已交付配置并在 GitHub Actions CI 中安排 Compose + Playwright E2E job。GitHub Actions CI 已实际跑通容器栈与 E2E；本机用原生后端 + Vite 跑通同一套 E2E。演示可以本机原生启动。

## 3. 关键设计决策

### 3.1 认证：会话 Cookie + CSRF（已确认）

**结论（已确认）**：Spring Security 会话认证；`JSESSIONID` 为 HttpOnly、SameSite=Lax（生产 `Secure`），会话 8 小时；SPA 通过 `GET /api/auth/csrf` 取 CSRF token，所有写请求带 `X-XSRF-TOKEN` 头。密码用 BCrypt。

**理由**

- 同源部署下，Cookie 是最简单、最少自研代码的安全方案；浏览器里不存 token，不需要刷新 token、轮转、撤销那一套。
- 考试可能持续 60–120 分钟，短时 access token 会在考试中途过期，需要刷新逻辑；会话天然适合长时间作答（自动保存也会续活会话）。
- 单实例内存会话已经够用；多实例扩展时才需要 Redis/粘性会话，届时再处理。

**代价与限制**

- 需要 CSRF 处理和 Cookie 配置；跨域部署会变复杂（本项目坚持同源）。
- 重启后端会掉所有登录；定时任务与 API 在同一进程。
- 管理员停用账号或改角色后，**已存在的会话要到下次登录才生效**（MVP 限制，会写进 README；后续可用 SessionRegistry 强制下线）。
- 如果以后想展示 JWT：备选方案是 access token（内存保存，15 分钟）+ refresh token（HttpOnly Cookie）+ 前端自动续期；能演示 token 吊销与无状态扩展，但代码量更大、面试时也更容易被追问“为什么 refresh token 放 Cookie”。两条路只选一条；本项目按已确认的会话方案实现。

### 3.2 试卷是快照，不是题库引用

**结论**：题目加入试卷时，把题型、题干、选项、正确项、解析复制到 `exam_question` / `exam_question_option`；`source_question_id` 只保留来源。发布后试卷与考试元数据完全不可变（只能改草稿）。

**理由**

- 考试期间题库被改或被删，不应改变考生眼前的题目和正确项；历史成绩与统计也必须可复现。
- 新增“加入即快照”比“发布时快照”实现简单：始终只有一种读取路径，不用处理“草稿编辑同步题库、发布瞬间冻结”的双状态。

**代价**

- 草稿里已加入的题不会随题库修改而更新；要改内容只能从试卷移除后重新添加（MVP 不提供“同步题库”按钮）。
- 数据有冗余；这是为了完整性主动选择的冗余。

### 3.3 时间是服务端事实

**结论**：服务端时钟是唯一权威；`Clock` 做成可注入的 `Clock.systemUTC()` Bean，为后续可变时钟测试保留入口。开始作答时写 `started_at`、`deadline_at = min(started_at + 时长, 考试 end_at)`。接口响应带 `serverTime`；前端按 `serverTime` 与服务端下发的截止时间渲染倒计时。超时结算由定时任务（默认每 10 秒）兜底，并在读取作答/成绩/统计时惰性结算。

**理由**

- 只依赖客户端倒计时，改系统时间、断网、刷新页面即可绕过；服务端必须自己知道何时结束。
- 截止时间在开始时固化，之后考试窗口/时长即使被改（发布后其实不允许）也不影响已开始的作答。
- 惰性结算让“刚过截止时间就刷新/查看”立即正确；定时任务覆盖没人访问的情况。

**代价与边界**

- 没有宽限期。请求在截止前发起、截止后才到服务器，仍按超时处理；答案以服务端落库结果为准（提交快照机制缓解但无法消除网络边界问题）。
- 超时自动交卷的 `submitted_at` 记为 `deadline_at`（结算动作可能晚几秒，但时间公平且可测）；实际结算时刻可由日志查看。
- 考试开始前不可入场；`endAt` 前最后一分钟才开始也会被截到 `endAt`，界面在开始前会提示。

### 3.4 自动保存、提交幂等与并发

**结论**

- 每场考试 `(exam_id, student_id)` 唯一，一人一次。开始作答是幂等的：重复调用返回同一个进行中的 attempt；已提交则返回冲突。
- 自动保存：`PUT` 单题选择，服务端在事务内**替换该题的选择集合**。同一学生的所有写操作（保存、提交、结算）都以 attempt 行作为并发边界，使用行锁串行化；同一题后写覆盖先写。
- 提交：`POST /submit` 可以带当前答案快照；服务端加锁后按状态处理：
  1. 已 `SUBMITTED` → 直接返回已存结果，忽略请求体（幂等）；
  2. 未提交且已过截止时间 → 用已落库答案按 `TIMEOUT` 结算，忽略快照；
  3. 未提交且未到截止时间 → 在同一事务内应用快照（逐题校验）、按 `MANUAL` 判分、落最终分。
- 不实现通用 `Idempotency-Key` 表：这些操作天然由状态机决定结果，重复请求返回同一结果即可；额外的键表要处理存储、清理、过期，MVP 没有收益。
- 自动保存在发送前写入当前标签页的 `sessionStorage` 乐观副本；服务端确认成功后才移除。刷新后本地未确认值先覆盖服务端旧快照并自动重发，同一题的新编辑优先于在途旧请求。该机制面向刷新恢复，不等同于跨标签页/离线可靠队列。
- 教师草稿修改（改元数据、加/移题、改分、排序、删除、发布）统一通过 `findByIdAndOwnerIdForUpdate` 锁定考试行，保证「发布后只读」在并发下仍成立；管理员变更启用管理员集合时锁定并重算，避免并发互相降级导致无管理员。

**理由**

- 行锁让“自动保存的请求与提交/定时结算同时到达”有确定的串行顺序，不会出现交卷后答案又被写入、或判分读到半套答案的情况；悲观锁对这个规模足够，也比“版本号不断重试”直观。
- 提交带最终快照，解决“最后一次修改还在防抖/在途，点击提交时自动保存还没完成”的丢答案风险；由于整份快照在一个事务内校验并应用，要么全生效要么全不生效。
- 提交的快照只在“未提交且未超时”时生效，保证超时后不能补交；这正是考试公平性的关键。

**代价与限制**

- 纯自动保存仍是“最后写入获胜”，多标签页同时改同一题可能互相覆盖；不保证不同标签页之间的实时一致性。
- 截止前最后一瞬的请求如果晚于截止时间到达就不会应用；这是严格服务端时间的必然结果。
- 没有“重考/补考”的数据模型；如后续要加，需要去掉唯一约束并调整成绩展示语义。

### 3.5 判分与成绩可见性

- 答案以**选项 id 集合**表达。单选/判断最多 1 个，多选任意个（可空=未答）。
- 判分是集合精确匹配：所选集合 == 正确项集合，则得该题满分，否则 0 分；**多选不给部分分**。满分 = 各题 `score` 之和。理由：规则简单、可解释、易于测试；部分分规则（漏选得半分等）会引入大量边界情况，不适合 MVP。
- 提交时固化 `score` 与 `max_score`。学生提交后立即看到分数；**答案、解析、逐题得分在考试 `end_at` 之后才可见**，防止提前交卷的人向尚未作答的同学泄题。教师随时可看统计。
- 每次新增修订 `README`/`docs` 时说明是否改变了这些规则。

### 3.6 学生可见范围与作答次数（默认范围取舍）

- **所有已发布考试对所有启用的学生可见**，没有班级、选课、指定名单；学生列表展示全部历史与未来考试。
- **每场考试只能作答一次**。
- 放弃的数据模型：班级、成员关系、考试分配表。理由：它们不在需求里，却会连带出班级管理页面、分配流程、统计口径等大量工作；先确保“考试本身”正确。后续加时，建议以 `exam_assignment`（考试→学生）起步，再考虑班级。

### 3.7 授权与资源可见性

- 角色校验在 URL 层（如 `/api/admin/**` 仅 ADMIN，`/api/questions/**` 与教师端 `/api/exams/**` 仅 TEACHER，`/api/attempts/**` 仅 STUDENT），资源归属校验在 service 层。
- 资源不属于当前用户时返回 **404**（不泄露存在性）；角色不符返回 **403**；未登录 **401**。
- 所有“我的”查询都以当前登录用户 id 收窄，不信任请求里的 owner/student id；请求体里也没有这些字段。
- 管理员不自动拥有“查看所有试卷”的权限：MVP 中管理员只管账号。需要审计/运营视角时另行设计。

### 3.8 接口与错误约定

- REST 风格，JSON；字段 camelCase；时间用 ISO-8601 带偏移（如 `2026-12-20T09:00:00+08:00`），服务端输出 UTC。
- 错误用 RFC 7807 `ProblemDetail`，附加稳定的 `code` 与可选 `fieldErrors`：

```json
{
  "type": "about:blank",
  "title": "Conflict",
  "status": 409,
  "detail": "考试已结束，无法开始作答",
  "instance": "/api/exams/12/attempts",
  "code": "EXAM_ENDED"
}
```

- 常见 `code`：`VALIDATION_FAILED`(400)、`INVALID_CREDENTIALS`(401)、`UNAUTHENTICATED`(401)、`FORBIDDEN`(403)、`CSRF_INVALID`(403)、`NOT_FOUND`(404)、`USERNAME_TAKEN`(409)、`LAST_ADMIN`(409)、`CANNOT_MODIFY_SELF`(409)、`EXAM_NOT_DRAFT`(409)、`EXAM_ALREADY_PUBLISHED`(409)、`EXAM_EMPTY`(409)、`EXAM_NOT_PUBLISHED`(409)、`EXAM_NOT_STARTED`(409)、`EXAM_ENDED`(409)、`DUPLICATE_QUESTION`(409)、`ATTEMPT_ALREADY_SUBMITTED`(409)、`EXAM_TIME_UP`(409)、`ATTEMPT_NOT_SUBMITTED`(409)。
- 校验错误 `fieldErrors: [{field, message}]`。异常不把堆栈返回给客户端。
- 列表分页统一：`page` 从 0 开始，默认 20，最大 100；响应 `{items, page, size, total}`。

## 4. 数据模型

### 4.1 ER 图

```mermaid
erDiagram
    APP_USER ||--o{ QUESTION : "拥有"
    APP_USER ||--o{ EXAM : "拥有"
    APP_USER ||--o{ EXAM_ATTEMPT : "作答"
    QUESTION ||--|{ QUESTION_OPTION : "选项"
    QUESTION |o--o{ EXAM_QUESTION : "快照来源（可空）"
    EXAM ||--|{ EXAM_QUESTION : "包含"
    EXAM_QUESTION ||--|{ EXAM_QUESTION_OPTION : "选项快照"
    EXAM ||--o{ EXAM_ATTEMPT : "产生"
    EXAM_ATTEMPT ||--o{ ATTEMPT_ANSWER_OPTION : "选择"
    EXAM_QUESTION ||--o{ ATTEMPT_ANSWER_OPTION : "作答对象"
    EXAM_QUESTION_OPTION ||--o{ ATTEMPT_ANSWER_OPTION : "被选择"
```

### 4.2 表定义

主键统一 `BIGINT GENERATED BY DEFAULT AS IDENTITY`；时间统一 `TIMESTAMPTZ`；枚举用 `VARCHAR + CHECK`（比 PostgreSQL enum 好迁移）；外键列都建索引（4.3 只列特殊的）。

**`app_user`** — 账号

| 字段 | 类型 | 约束 |
| --- | --- | --- |
| id | BIGINT | PK |
| username | VARCHAR(50) | NOT NULL, UNIQUE；存 trim + 小写；登录名 |
| password_hash | VARCHAR(100) | NOT NULL；BCrypt |
| display_name | VARCHAR(100) | NOT NULL |
| role | VARCHAR(20) | NOT NULL, CHECK IN ('STUDENT','TEACHER','ADMIN') |
| enabled | BOOLEAN | NOT NULL DEFAULT TRUE |
| created_at / updated_at | TIMESTAMPTZ | NOT NULL DEFAULT now() |

不提供删除用户；停用账号保存历史成绩。教师/学生密码由管理员设置与重置。

**`question`** — 题库题目（教师私有）

| 字段 | 类型 | 约束 |
| --- | --- | --- |
| id | BIGINT | PK |
| owner_id | BIGINT | NOT NULL, FK → app_user(id) |
| type | VARCHAR(20) | NOT NULL, CHECK IN ('SINGLE_CHOICE','MULTIPLE_CHOICE','TRUE_FALSE') |
| stem | TEXT | NOT NULL |
| explanation | TEXT | NULL |
| created_at / updated_at | TIMESTAMPTZ | NOT NULL |

**`question_option`** — 题库选项

| 字段 | 类型 | 约束 |
| --- | --- | --- |
| id | BIGINT | PK |
| question_id | BIGINT | NOT NULL, FK → question(id) ON DELETE CASCADE |
| option_key | VARCHAR(4) | NOT NULL；A、B、C…由服务端生成 |
| content | TEXT | NOT NULL |
| is_correct | BOOLEAN | NOT NULL |
| sort_order | INT | NOT NULL |
|  |  | UNIQUE(question_id, option_key), UNIQUE(question_id, sort_order) |

**`exam`** — 考试（元数据）

| 字段 | 类型 | 约束 |
| --- | --- | --- |
| id | BIGINT | PK |
| owner_id | BIGINT | NOT NULL, FK → app_user(id) |
| title | VARCHAR(200) | NOT NULL |
| description | TEXT | NULL |
| duration_minutes | INT | NOT NULL, CHECK 1–600 |
| start_at / end_at | TIMESTAMPTZ | NOT NULL, CHECK end_at > start_at |
| pass_score | NUMERIC(10,2) | NULL, CHECK >= 0；发布时校验 <= 总分 |
| status | VARCHAR(20) | NOT NULL DEFAULT 'DRAFT', CHECK IN ('DRAFT','PUBLISHED') |
| published_at | TIMESTAMPTZ | NULL |
| created_at / updated_at | TIMESTAMPTZ | NOT NULL |

约束：`(status='DRAFT' AND published_at IS NULL) OR (status='PUBLISHED' AND published_at IS NOT NULL)`。
不存 `total_score`：由试卷题分值求和（发布后试卷冻结，结果稳定）。有效状态“未开始/进行中/已结束”由 `start_at / end_at / now` 推导。

**`exam_question`** — 试卷中的题（快照）

| 字段 | 类型 | 约束 |
| --- | --- | --- |
| id | BIGINT | PK |
| exam_id | BIGINT | NOT NULL, FK → exam(id) ON DELETE CASCADE |
| source_question_id | BIGINT | NULL, FK → question(id) ON DELETE SET NULL |
| type | VARCHAR(20) | NOT NULL, CHECK 同 question |
| stem / explanation | TEXT | stem NOT NULL；explanation NULL |
| score | NUMERIC(10,2) | NOT NULL, CHECK > 0 |
| sort_order | INT | NOT NULL；UNIQUE(exam_id, sort_order) |
|  |  | 部分唯一索引 UNIQUE(exam_id, source_question_id) WHERE source_question_id IS NOT NULL（同题库题不重复加入） |

**`exam_question_option`** — 试卷选项（快照）

| 字段 | 类型 | 约束 |
| --- | --- | --- |
| id | BIGINT | PK |
| exam_question_id | BIGINT | NOT NULL, FK → exam_question(id) ON DELETE CASCADE |
| option_key | VARCHAR(4) | NOT NULL |
| content | TEXT | NOT NULL |
| is_correct | BOOLEAN | NOT NULL |
| sort_order | INT | NOT NULL |
|  |  | UNIQUE(exam_question_id, option_key), UNIQUE(exam_question_id, sort_order), 以及为选择表准备的 UNIQUE(id, exam_question_id) |

**`exam_attempt`** — 一次作答

| 字段 | 类型 | 约束 |
| --- | --- | --- |
| id | BIGINT | PK |
| exam_id | BIGINT | NOT NULL, FK → exam(id) |
| student_id | BIGINT | NOT NULL, FK → app_user(id) |
| status | VARCHAR(20) | NOT NULL, CHECK IN ('IN_PROGRESS','SUBMITTED') |
| started_at | TIMESTAMPTZ | NOT NULL |
| deadline_at | TIMESTAMPTZ | NOT NULL, CHECK deadline_at > started_at |
| submitted_at | TIMESTAMPTZ | NULL |
| submit_reason | VARCHAR(20) | NULL, CHECK IN ('MANUAL','TIMEOUT') |
| score / max_score | NUMERIC(10,2) | NULL；CHECK score >= 0 AND score <= max_score |
|  |  | UNIQUE(exam_id, student_id) — 一人一次 |

状态一致性 CHECK：
`(status='IN_PROGRESS' AND submitted_at IS NULL AND submit_reason IS NULL AND score IS NULL AND max_score IS NULL) OR (status='SUBMITTED' AND submitted_at IS NOT NULL AND submit_reason IS NOT NULL AND score IS NOT NULL AND max_score IS NOT NULL)`。
调度索引：`(status, deadline_at)`；查询索引：`(exam_id, status)`。

**`attempt_answer_option`** — 某次作答某题的选择（一行一个选项）

| 字段 | 类型 | 约束 |
| --- | --- | --- |
| attempt_id | BIGINT | NOT NULL, FK → exam_attempt(id) ON DELETE CASCADE |
| exam_question_id | BIGINT | NOT NULL |
| option_id | BIGINT | NOT NULL |
| updated_at | TIMESTAMPTZ | NOT NULL |
|  |  | PK(attempt_id, exam_question_id, option_id) |
|  |  | FK(option_id, exam_question_id) → exam_question_option(id, exam_question_id) ON DELETE CASCADE |

数据库保证“选项属于该试卷题”；服务层（加行锁）保证“试卷题属于本次作答的考试、作答仍在进行且未超时”。未作答 = 没有行；清空选择 = 删除该题的行。每题保存是 delete + insert 的替换语义。

### 4.3 不变量（测试要覆盖）

1. 作答只有在考试 `PUBLISHED` 且 `start_at <= now < end_at` 时才能创建；同一 `(exam_id, student_id)` 只有一行。
2. `deadline_at = min(started_at + duration_minutes, exam.end_at)`，在创建时确定。
3. `SUBMITTED` 是终态；提交后选择集合、分数、满分、提交时间、原因都不再变化。
4. 选择只能在作答 `IN_PROGRESS` 且 `now < deadline_at` 时写入；选项必须属于该试卷题、试卷题必须属于该考试。
5. 判分只依赖试卷快照和选择集合；题库后续变化不影响试卷、成绩与统计。
6. 试卷/考试元数据在 `PUBLISHED` 后不可修改；草稿可改。
7. 未提交的作答不计入分数统计中的“已提交”口径。
8. 学生接口不泄露正确项；考试结束前不泄露解析与逐题对错。

## 5. 接口清单

约定：基础路径 `/api`；除 `GET /api/auth/csrf`、`GET /api/health`、`POST /api/auth/login` 外都要求登录；写请求（含登录/登出）要求 CSRF 头。权限列的“本人”都指资源所有者，越权按 3.7 返回 404。列表均为分页响应。

### 5.1 认证与健康检查

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/auth/csrf` | 公开 | 返回 `{token, headerName}`，同时写 `XSRF-TOKEN` Cookie |
| POST | `/api/auth/login` | 公开（需 CSRF） | 请求 `{username, password}`；成功建立会话并返回当前用户；失败统一 401 `INVALID_CREDENTIALS`（不区分账号不存在、密码错、已停用） |
| POST | `/api/auth/logout` | 登录 | 注销会话，204 |
| GET | `/api/auth/me` | 登录 | 返回 `{id, username, displayName, role}`；未登录 401 |
| GET | `/api/health` | 公开 | 健康检查 `{status:"UP"}` |

### 5.2 管理员：用户管理（ADMIN）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/admin/users?keyword=&role=&enabled=&page=&size=` | 用户列表（不含密码哈希）；keyword 匹配 username/displayName |
| POST | `/api/admin/users` | `{username, displayName, password, role}` → 201；409 `USERNAME_TAKEN` |
| PATCH | `/api/admin/users/{id}` | 可改 `displayName`、`role`、`enabled`；不能停用/降级自己（409 `CANNOT_MODIFY_SELF`），不能移除最后一个启用的管理员（409 `LAST_ADMIN`） |
| POST | `/api/admin/users/{id}/reset-password` | `{newPassword}` → 204；可重置自己 |

规则：用户名 trim + 小写后唯一；密码 8–72 个字符；不删除用户。停用/改角色对已有会话的生效时机见 3.1 的限制。

### 5.3 题库（TEACHER，仅本人）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/questions?type=&keyword=&page=&size=` | 本人题目分页；keyword 匹配题干；返回含选项与正确项 |
| POST | `/api/questions` | `{type, stem, explanation?, options:[{content, isCorrect}]}` → 201；服务端按顺序生成 A/B/C… 与 sort_order |
| GET | `/api/questions/{id}` | 本人题目详情 |
| PUT | `/api/questions/{id}` | 全量替换题干/选项/解析；选项 id 会变（安全：试卷是快照） |
| DELETE | `/api/questions/{id}` | 204；已加入试卷的快照不受影响（source 置空） |

校验：`stem` 1–2000 字；选项 2–8 个且内容非空（每个选项最多 1000 字）；单选/判断恰好 1 个正确项；多选至少 1 个；判断恰好 2 个选项；解析最多 2000 字；错误统一 `VALIDATION_FAILED` + fieldErrors。列表按 `updated_at` 倒序；选项的 `optionKey` 与顺序由服务端生成。

### 5.4 考试、组卷与发布（TEACHER，仅本人）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/exams?status=&keyword=&page=&size=` | 本人考试分页；含推导出的 `phase`（DRAFT/SCHEDULED/ONGOING/ENDED/WITHDRAWN）、题数、总分、及格分 |
| POST | `/api/exams` | `{title, description?, durationMinutes, startAt, endAt, passScore?}` → 201（DRAFT） |
| GET | `/api/exams/{id}` | 考试详情 + 试卷（含正确项、解析）；非本人 404 |
| PUT | `/api/exams/{id}` | 仅 DRAFT；更新元数据；已发布 → 409 `EXAM_NOT_DRAFT` |
| DELETE | `/api/exams/{id}` | 仅 DRAFT；204；已发布 → 409 `EXAM_NOT_DRAFT` |
| POST | `/api/exams/{id}/questions` | `{questionId, score}` → 201；从题库复制成快照；仅 DRAFT、本人题、不重复；409 `DUPLICATE_QUESTION` |
| PUT | `/api/exams/{id}/questions/{examQuestionId}` | `{score}`；仅 DRAFT |
| PUT | `/api/exams/{id}/questions/order` | `{examQuestionIds:[...]}` 必须是当前试卷全部题的一个排列；仅 DRAFT |
| DELETE | `/api/exams/{id}/questions/{examQuestionId}` | 204；仅 DRAFT |
| POST | `/api/exams/{id}/publish` | 草稿校验后发布 → 200；校验失败 409/400；已发布 → 409 `EXAM_ALREADY_PUBLISHED`；已撤回 → 200 恢复为 PUBLISHED |
| POST | `/api/exams/{id}/withdraw` | 仅 PUBLISHED；状态改为 WITHDRAWN → 200；学生端隐藏，已有作答与统计保留；非 PUBLISHED → 409 `EXAM_NOT_PUBLISHED` |

发布校验：至少 1 题（否则 409 `EXAM_EMPTY`）；每题选项与正确项有效；`passScore` 为空或 0 ≤ passScore ≤ 总分（否则 400 `VALIDATION_FAILED` + `fieldErrors`）；`endAt > now`（否则 400 `VALIDATION_FAILED` + `fieldErrors`）。发布时写入 `publishedAt`。重新发布（WITHDRAWN → PUBLISHED）只恢复可见性：试卷与时间窗口在首次发布时已冻结，因此不再校验 `endAt`/及格分，已结束的考试同样可以恢复，`publishedAt` 保留首次发布时间。发布后对试卷或元数据的任何改动都是 `EXAM_NOT_DRAFT`。列表按 `created_at` 倒序。

考试详情的 `phase` 推导：DRAFT；status 为 WITHDRAWN → WITHDRAWN；PUBLISHED 且 `now < startAt` → SCHEDULED；`startAt <= now < endAt` → ONGOING；`now >= endAt` → ENDED。

### 5.5 学生作答（STUDENT）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/student/exams?page=&size=` | 所有已发布考试（按 startAt 倒序）；每项含 `phase`、题数、总分和 `myAttempt`（可空；含 id/status/deadlineAt/submittedAt/score/maxScore/submitReason） |
| POST | `/api/exams/{examId}/attempts` | 开始或取回进行中的作答。新建 201；已在进行中 200（同一 attempt）；未开始 → 409 `EXAM_NOT_STARTED`；已结束 → 409 `EXAM_ENDED`；已提交（含已超时被结算）→ 409 `ATTEMPT_ALREADY_SUBMITTED` |
| GET | `/api/attempts/{attemptId}` | 作答状态：考试信息、题目与选项（**不含正确项/解析**）、已保存选择、`startedAt`、`deadlineAt`、`serverTime`。已提交 → 409 `ATTEMPT_ALREADY_SUBMITTED`（前端转成绩页）；超时但未结算 → 先惰性结算再返回该冲突 |
| PUT | `/api/attempts/{attemptId}/answers/{examQuestionId}` | `{selectedOptionIds:[...]}` 替换该题选择；空数组=清空。成功返回 `{examQuestionId, selectedOptionIds, savedAt, serverTime}`。超时 → 结算并 409 `EXAM_TIME_UP`；已提交 → 409 `ATTEMPT_ALREADY_SUBMITTED`；非法选项/题不属于本考试 → 400；单选/判断多于 1 个 → 400 |
| POST | `/api/attempts/{attemptId}/submit` | 可选请求体 `{answers:[{examQuestionId, selectedOptionIds}]}`。返回最终结果；幂等。处理顺序与语义见 3.4 |
| GET | `/api/attempts/{attemptId}/result` | 本人成绩。未提交 → 409 `ATTEMPT_NOT_SUBMITTED`（若已超时先结算）；`reviewAvailable = now >= exam.endAt`，为 true 时返回 `review`（逐题选择、正确项、得分、解析） |

开始作答的边界：`startAt <= now < endAt` 才可创建；`deadlineAt = min(now + durationMinutes, endAt)`；创建和重复开始都返回同一 attempt，不会重置计时。

实施状态（M5）：学生考试列表、开始/取回作答、读取作答状态、保存/替换/清空单题答案已实现。超过 `deadlineAt` 的保存请求返回 409 `EXAM_TIME_UP` 且不改变已保存答案。

实施状态（M6）：提交（可选完整答案快照、整体替换与原子校验、幂等）、单选/多选/判断判分、行锁并发、TIMEOUT 惰性结算与调度器定时结算、作答页手动提交/到点自动交卷/错误重试已实现。调度扫描间隔为 `APP_AUTOSUBMIT_INTERVAL_MS`（默认 10000ms），`test` profile 关闭调度线程，测试通过显式调用调度器验证。

实施状态（M7）：学生成绩 API（分数与及格状态提交后立即可见，`review` 仅在 `endAt` 后返回）、教师作答列表与统计 API、学生成绩页和教师统计页已实现；M7 无新增数据库迁移，沿用 V5 的 attempt/answer 表。教师作答列表/统计与成绩读取前的过期作答惰性结算复用 M6 的 TIMEOUT 结算逻辑；教师统计页用原生 CSS 条形图，不引入图表库。

实施状态（M8）：两个 Dockerfile、Nginx 同源配置、docker-compose（PostgreSQL + backend + frontend）、GitHub Actions CI（后端、前端、Compose + Playwright E2E）、可选演示种子（`APP_SEED_DEMO=true`）和 Playwright 主链路已加入；本地 E2E 使用原生后端（嵌入式 PG）通过。GitHub Actions CI 已在 Docker 环境验证 Compose + E2E；本机无 Docker，未在本机执行 Compose；当前未做公网部署。演示视频脚本与彩排清单见 `docs/demo-script.md`，实际视频需本人录制。版本号 0.1.0，交付提交已打 tag `v0.1.0`。

**提交响应**（重复提交返回同一份）：

```json
{
  "attemptId": 41,
  "status": "SUBMITTED",
  "score": 85.00,
  "maxScore": 100.00,
  "submittedAt": "2026-12-20T02:04:59Z",
  "submitReason": "MANUAL"
}
```

`submitReason = TIMEOUT` 时 `submittedAt = deadlineAt`。

**作答状态响应**（自动保存后刷新/重登靠它恢复）：

```json
{
  "attemptId": 41,
  "examId": 12,
  "examTitle": "数据结构期中测验",
  "status": "IN_PROGRESS",
  "startedAt": "2026-12-20T01:05:00Z",
  "deadlineAt": "2026-12-20T02:05:00Z",
  "serverTime": "2026-12-20T01:20:00Z",
  "questions": [
    {
      "examQuestionId": 101,
      "order": 1,
      "type": "SINGLE_CHOICE",
      "stem": "……",
      "score": 5.00,
      "options": [
        {"id": 1001, "optionKey": "A", "content": "……", "order": 1}
      ]
    }
  ],
  "answers": [
    {"examQuestionId": 101, "selectedOptionIds": [1001]}
  ]
}
```

### 5.6 成绩与统计（教师端）

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/attempts/{attemptId}/result` | STUDENT 本人 | 见 5.5 |
| GET | `/api/exams/{id}/attempts?page=&size=` | TEACHER 本人；仅已发布 | 作答列表：学生 username/displayName、状态、得分/满分、开始/截止/提交时间、提交原因；按提交时间倒序（进行中在后） |
| GET | `/api/exams/{id}/stats` | TEACHER 本人；仅已发布 | 统计见下 |

统计响应（`passScore` 可为 null；没有已提交作答时分数与及格率为 null，分布计数为 0；`accuracy` 在没有已提交作答时为 null）：

```json
{
  "examId": 12,
  "passScore": 60.00,
  "attemptCount": 30,
  "submittedCount": 28,
  "inProgressCount": 2,
  "averageScore": 73.50,
  "highestScore": 98.00,
  "lowestScore": 21.00,
  "passRate": 0.75,
  "distribution": [
    {"label": "0-59%", "count": 7},
    {"label": "60-69%", "count": 5},
    {"label": "70-79%", "count": 6},
    {"label": "80-89%", "count": 6},
    {"label": "90-100%", "count": 4}
  ],
  "questions": [
    {
      "examQuestionId": 101,
      "order": 1,
      "stem": "……",
      "score": 5.00,
      "answeredCount": 25,
      "correctCount": 20,
      "accuracy": 0.7143
    }
  ]
}
```

口径：
- `attemptCount = submittedCount + inProgressCount`；分数统计只算 `SUBMITTED`。
- 及格率 = `score >= passScore` 的已提交人数 / `submittedCount`（0–1）；未设置及格分为 null。
- 分数段按 `score / maxScore` 的百分比划分：`[0,60)`、`[60,70)`、`[70,80)`、`[80,90)`、`[90,100]`。
- 逐题 `answeredCount` = 至少选了一个选项的已提交作答数；`correctCount` = 该题得满分的已提交作答数；`accuracy = correctCount / submittedCount`。
- 读取统计/作答列表/成绩前，先结算该范围内已过截止时间但仍在进行中的作答（惰性结算）；定时任务兜底。

## 6. 页面与流程

### 6.1 页面地图

| 角色 | 路径 | 页面 |
| --- | --- | --- |
| 公共 | `/login` | 登录 |
| 共享 | `/403`、`/404` | 错误页 |
| 学生 | `/student/exams` | 我的考试（全部已发布考试与本人作答状态） |
| 学生 | `/student/attempts/:attemptId` | 作答页 |
| 学生 | `/student/attempts/:attemptId/result` | 成绩页（含条件可见的解析） |
| 教师 | `/teacher/questions` | 题库列表 |
| 教师 | `/teacher/questions/new`、`/teacher/questions/:id/edit` | 新建/编辑题目 |
| 教师 | `/teacher/exams` | 考试列表 |
| 教师 | `/teacher/exams/new`、`/teacher/exams/:id` | 新建考试；草稿时编辑组卷/发布，已发布时只读 |
| 教师 | `/teacher/exams/:id/stats` | 统计 |
| 管理员 | `/admin/users` | 用户管理 |

- 登录后按角色跳转：教师 → 考试列表，学生 → 我的考试，管理员 → 用户管理。
- 顶部导航：学生“我的考试”；教师“题库 / 考试”；管理员“用户管理”；右侧当前用户与退出。
- 路由守卫：进入受保护页面前请求 `/auth/me`；401 回登录页并保留返回地址；角色不符进 403。所有接口仍由后端强制校验。
- 前端不引 UI 框架；自建少量组件（按钮、表单、弹窗、表格、分页、徽标、提示）和统一的 CSS 变量，桌面优先。

### 6.2 主流程

**A. 管理员建账号**

登录 → 用户管理 → 新建用户（选择教师/学生/管理员）→ 列表筛选/停用/重置密码。管理员不能停用或降级自己，也不能移除最后一个启用的管理员。

**B. 教师：出题 → 组卷 → 发布**

1. 题库列表 → 新建题目（单选/多选/判断；填题干、选项、正确项、解析）→ 保存。
2. 考试列表 → 新建考试 → 填标题、说明、时长、开始/结束时间、及格分（可选）→ 保存草稿。
3. 草稿编辑页 →“添加题目”弹窗（搜索/筛选题库）→ 选入并填分值 → 调整顺序/分值/移除；页面显示题数与总分。加题时提示：题目已复制进试卷，之后改题库不会影响本试卷。
4. “发布”按钮 → 前端先保存有改动的元数据 → 调发布接口 → 服务端校验 → 成功后页面只读并出现“查看统计”。校验失败显示原因（无题、时间已过、及格分超过总分等）。发布后没有编辑入口。

**C. 学生：开始 → 作答 → 提交**

1. 我的考试列表展示标题、时长、起止时间、总分、状态与本人作答状态。开始前弹出确认：“仅一次作答机会；开始后计时不会暂停；最晚交卷时间 = min(现在 + 时长, 结束时间)”。
2. 确认后 `POST /api/exams/{id}/attempts`（新建 201 或取回 200）→ 进入作答页。作答页调 `GET /api/attempts/{id}` 获取题目、已保存答案、截止时间与 serverTime。
3. 作答页默认一页展示全部题目，顶部吸顶：考试标题、倒计时、保存状态（已保存/保存中/保存失败重试）、提交按钮。每题按题型渲染单选/多选；下方或侧边的题号面板显示作答状态并可跳转。
4. 修改答案 → 立即更新本地状态 → 队列化 `PUT` 保存（合并短时间内的连续修改，同一题只保留最新值）。保存锁释放后才发下一次；失败显示可重试状态并自动退避重试。每次保存响应用 serverTime 校正倒计时偏移。
5. 刷新/重登：重新进入作答页，靠服务端已保存答案恢复；未保存的最后一次修改可能丢失（自动保存与提交快照尽量缩小窗口）。
6. 提交：确认框提示未作答题数；提交请求带上当前全部答案快照；成功后跳成绩页。失败显示错误并允许重试（服务端幂等，不会重复判分）。整个过程中后端仍按截止时间裁决。
7. 倒计时归零：禁用输入，自动发起带答案快照的提交；无论成功与否，页面提示“时间到，正在交卷/已超时”；随后进入成绩页。若此时接口因超时已结算，`GET /api/attempts/{id}` 会返回 409，前端转成绩页。
8. 离开或关闭页面不会暂停计时；重新登录后可继续，直到 `deadlineAt`。

**D. 教师：看结果与统计**

考试列表 → 已发布考试“统计” → 概览卡片（作答数、已提交、进行中、平均/最高/最低分、及格率）→ 分数段条形图 → 逐题正确率表 → 作答列表（分页）。数据只统计本人考试；打开页面时服务端先惰性结算过期作答。

**E. 学生：看成绩**

成绩页显示分数/满分、是否及格（若设置）、提交时间与方式（手动/超时）。考试结束前只显示分数与提示“考试结束后可查看答案与解析”；`endAt` 之后刷新显示逐题选择、正确答案、得分与解析。

### 6.3 状态机

```text
考试：DRAFT --publish--> PUBLISHED
PUBLISHED 的有效阶段：SCHEDULED(now < startAt) → ONGOING(startAt <= now < endAt) → ENDED(now >= endAt)
        （阶段由时间推导，不落库；发布后考试不可编辑/删除）

作答：NONE --start(时间窗内)--> IN_PROGRESS
IN_PROGRESS --submit(now < deadline)--> SUBMITTED(MANUAL)
IN_PROGRESS --deadline 到（客户端/定时任务/惰性结算）--> SUBMITTED(TIMEOUT)
SUBMITTED 为终态，不可重启、不可修改
```

### 6.4 异常与边界体验

- 401：清空前端用户状态，回登录页；登录后若是学生则回到原作答页（attempt 仍按原截止时间进行）。
- 403：角色不符/无权限，进 403 页；404：资源不存在或不属于你，进 404 页。
- 保存/提交遇到 `EXAM_TIME_UP` 或 `ATTEMPT_ALREADY_SUBMITTED`：停止保存，转成绩页（必要时先调提交再进成绩页）。
- 网络断开：作答页显示离线/保存失败提示并重试；倒计时继续按本地时间推进（并由下次成功响应校正）；恢复后继续保存；到点仍会尝试自动提交。
- 考试未开始/已结束：学生列表按钮禁用并显示原因；不会创建 attempt。

## 7. 测试策略

### 7.1 分层

| 层 | 工具 | 关注点 |
| --- | --- | --- |
| 后端单元测试 | JUnit 5 | 纯规则：截止时间计算、有效阶段、题型/选项校验、判分集合匹配、统计分桶 |
| 后端集成测试 | Spring Boot Test + MockMvc + 真实嵌入式 PostgreSQL + Flyway | 各 API 的成功/失败路径、权限、约束、事务、锁与幂等；时间边界多数通过预置过期记录验证 |
| 后端并发测试（已实现） | 线程 + CountDownLatch，调 service 层 | 两线程同时提交同一 attempt 只判分一次；并发发布 vs 加题保持线性化；两个管理员并发互降只允许一个成功 |
| 后端并发测试（后续目标） | 同上，可补充可变 Clock 与 HTTP 层并发 | 保存 vs 提交、定时结算 vs 手动提交、更完整的高并发与性能矩阵尚未实现，不能把目标当既有证据 |
| 前端单元/组件 | Vitest + Testing Library + fake timers | 倒计时 hook（时间偏移/归零只提交一次）、自动保存队列（合并/重试/乱序）、路由守卫、表单校验、成绩可见性 |
| E2E | Playwright | 主链路：登录 → 建题/组卷/发布 → 学生作答（含刷新恢复）→ 提交 → 教师看统计 |
| 人工演练 | 演示脚本 | 断网、刷新、倒计时归零、重复提交、三种角色切换 |

### 7.2 必须覆盖的后端场景

- **认证/权限**：登录成功/密码错/停用账号；未登录 401；角色不符 403；CSRF 缺失/错误 403；教师 B 访问教师 A 的题库/考试 → 404；学生 B 访问学生 A 的作答 → 404；管理员不能调教师/学生接口，反之亦然；登录后将无法再访问需登录的接口（登出后）。
- **管理员**：创建重名 409；密码长度校验；不能停用/降级自己；不能移除最后一个管理员；重置密码后旧密码失效、新密码可登录。
- **题库**：三种题型的合法/非法输入；编辑全量替换选项；删除题库题不影响已加入试卷的快照（source 置空）。
- **考试/发布**：无题不能发布；时间已过不能发布；及格分 > 总分不能发布；发布后任何元数据/试卷修改 409；加重复题 409；排序必须是全排列；草稿可删、已发布不可删；修改题库后已发布试卷内容不变；来源题删除后试卷仍完整。
- **开始作答**：未开始/已结束的窗口规则；`deadlineAt` = min；重复开始返回同一 attempt 且不重置计时；并发开始只产生一个 attempt；已提交不能再开始；`myAttempt` 正确反映状态。
- **自动保存**：合法保存、清空、非法题型选择数、选项不属于该题、题不属于该考试；超时保存 → 最终为 TIMEOUT 且不改变已保存答案；提交后保存 409；保存与提交并发后状态与答案一致。
- **提交与判分**：单选/多选/判断的满分与 0 分；多选无部分分；未答 0 分；提交快照在截止前生效且整份原子；重复提交返回同一结果；并发提交只判分一次；定时任务/惰性结算只处理到期 IN_PROGRESS；超时后提交带快照不生效且 `submitReason=TIMEOUT`、`submittedAt=deadlineAt`。
- **成绩**：提交后立即可见分数；`endAt` 前 `review` 不返回、`endAt` 后返回且逐题得分正确；他人成绩 404；进行中 → 409 或（超时后）已结算结果。
- **统计**：只统计已提交；`average/highest/lowest`；及格率（有/无及格分）；分布边界（59.99/60/69.99/90/100）；逐题正确率与未作答；无提交时 null/0；读取前惰性结算。

### 7.3 测试实现约定

- 集成测试默认禁用调度线程（避免时间不确定），到期结算通过 service 的显式方法测试；另有一个小测试验证调度器会调用该逻辑。
- 时间目前使用真实 `Clock.systemUTC()`；超时类测试主要通过夹具预置已过期 attempt 验证结算逻辑，尚未全面使用可变时钟自然推进。若后续引入，需新增独立测试，不把设计目标表述为已实现。
- 每类数据用测试夹具构造，尽量少用魔法值；测试之间清库或用事务隔离，避免顺序依赖。
- 断言以状态码 + `code` + 关键字段为准，不只断言 200。
- 每次提交代码前跑后端全量测试 + 前端测试/构建；M8 已接入 GitHub Actions CI。

## 8. 里程碑（小步交付）

每步都保持“可启动、测试通过、可讲解”。每个里程碑结束我会给出：改了什么、跑了什么测试、发现了什么取舍、下一步要确认什么。

| 里程碑 | 内容 | 完成标准 |
| --- | --- | --- |
| **M0 设计**（已完成） | 本文档、README 骨架、`.gitignore`、仓库初始化 | 三个选择与默认前提已确认（见第 10 节） |
| **M1 骨架与测试基线**（已完成） | 后端工程（Maven Wrapper、Spring Boot、Flyway、健康检查、异常处理骨架、嵌入式 PG 的 local/test 配置）；前端 Vite + React + TS + 路由 + API 客户端骨架；测试基线；README 开发说明 | 后端 5 个测试 + Maven Wrapper `verify` 通过；前端 4 个测试、typecheck、lint、build 通过；`local` profile 启动、健康检查和 Vite 代理已验证 |
| **M2 登录、角色与账号管理**（已完成） | app_user 迁移 + 初始管理员；会话 + CSRF；auth API；管理员用户 API；登录页、用户管理页、路由守卫、导航 | 后端 24 个测试（含真实 CSRF/会话流程、角色、自我保护、最后管理员、初始管理员）通过；前端 22 个测试、typecheck、lint、build 通过；打包后端的真实登录/用户管理/登出冒烟通过 |
| **M3 题库**（已完成） | question/question_option 迁移；题库 API 与校验；题库列表/编辑页 | 后端 5 个题库集成测试（总计 29）通过；前端新增 7 个题库测试（总计 29）通过 typecheck/lint/build |
| **M4 组卷与发布**（已完成） | exam/exam_question/exam_question_option 迁移；考试 CRUD、选题快照、排序、发布校验、只读冻结；考试列表/编辑/发布页 | 后端 8 个考试集成测试（总计 37）通过；前端新增 10 个考试测试（总计 39）通过 typecheck/lint/build |
| **M5 作答会话与自动保存**（已完成） | exam_attempt/attempt_answer_option 迁移；开始、状态读取、保存答案、截止校验；学生考试列表与作答页（倒计时、自动保存、刷新恢复） | 后端 8 个作答集成测试（总计 45）通过；前端新增 9 个作答相关测试（总计 48）通过 typecheck/lint/build |
| **M6 提交、超时与判分**（已完成） | 判分逻辑；提交（含快照、幂等）；行锁并发；定时任务 + 惰性结算；作答页提交/到点自动交卷/错误处理 | 后端 6 个 M6 测试（总计 51）通过；前端新增 3 个提交测试（总计 51）通过 typecheck/lint/build；手动与超时交卷路径可演示 |
| **M7 成绩与统计**（已完成） | 成绩 API（分数先出、解析考试后可见）；教师作答列表与统计 API；成绩页、统计页 | 后端 5 个 M7 测试（总计 56）通过；前端新增/更新 6 个测试（总计 57）通过 typecheck/lint/build；成绩可见性与统计口径测试通过 |
| **M8 交付与部署**（已完成，v0.1.0） | Dockerfile ×2、docker-compose、`.env.example`、部署文档；Playwright E2E；CI；可选演示种子数据；README（含设计取舍、测试、演示账号、已知限制）；演示视频脚本与录制演练 | 后端 56、前端 57、Playwright 主链路 1 通过；本地原生 E2E 通过；GitHub Actions CI 已在 Docker 环境验证 Compose + E2E；本机无 Docker 未本地运行 Compose；未做公网部署；实际视频待录制；已打 tag `v0.1.0` |

M2–M7 都是“数据库迁移 + 后端 + 前端 + 测试”的垂直切片，保证每一步都能演示一点东西，而不是先写完全部后端再写前端。

## 9. 环境变量与配置（已实现）

`.env` 放仓库根目录、加入 `.gitignore`；提供不含真实值的 `.env.example`。`local` profile 启动时从工作目录/上级目录读取 `.env`（Spring config import）；`test` profile 不读取它，避免本机密钥影响测试；生产/Docker 通过环境变量或 `env_file` 注入，不写进代码和镜像。

| 变量 | 用途 | 示例/说明 |
| --- | --- | --- |
| `SPRING_PROFILES_ACTIVE` | 运行配置 | 本地多用 `local`（嵌入式 PG）；生产用 `prod` |
| `DB_URL` / `DB_USERNAME` / `DB_PASSWORD` | 外部 PostgreSQL | Compose 内 `jdbc:postgresql://db:5432/exam`；本地嵌入式模式可省略 |
| `POSTGRES_DB` | Compose PostgreSQL 数据库名 | 默认 `exam` |
| `FRONTEND_PORT` | Compose 暴露的 Nginx 端口 | 默认 `8080` |
| `APP_ADMIN_USERNAME` / `APP_ADMIN_PASSWORD` | 首次启动创建管理员 | 无管理员时必填；已有管理员则忽略；不写默认密码到代码 |
| `APP_SESSION_COOKIE_SECURE` | 生产 Cookie 安全标志 | 本地 HTTP `false`；HTTPS 生产 `true` |
| `APP_AUTOSUBMIT_INTERVAL_MS` | 定时结算间隔 | 默认 `10000` |
| `APP_SEED_DEMO` | 可选演示数据种子 | 默认 `false`，仅开发/演示用；创建演示账号和演示考试 |
| `VITE_API_BASE` | 前端 API 前缀 | 默认 `/api`（同源）；前端不接触任何服务端密钥 |

安全约定：`.env` 永不提交；`.env.example` 只放占位符；日志不打印密码、会话 id、CSRF token；密码用 BCrypt；初始管理员密码应足够强，演示账号密码在 README 中注明仅用于本地演示。

## 10. 已确认的选择（2026-12-15）

1. 后端：**Spring Boot 3.5.16 + Java 21**。
2. 认证：**Spring Security 会话 Cookie + CSRF**。
3. 题型：**单选 + 多选 + 判断**。

1.3 和 3.6 的默认前提同时确认：所有已发布考试对所有启用的学生可见、每场一次作答、教师题库私有、发布后不可改、无班级、无人工阅卷。

## 11. 后续计划（不在本期）

班级/选课/指定考试名单；重考与补考；主观题人工阅卷；填空/编程题；题目图片/富文本与导入导出；成绩导出 CSV；教师查看单个学生答卷；自助改密码与找回密码；提前结束考试与撤销发布；通知；多教师协作/共享题库；防作弊；登录限流与验证码；多实例会话与审计日志。
