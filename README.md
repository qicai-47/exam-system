# 在线考试系统

[![CI](https://github.com/qicai-47/exam-system/actions/workflows/ci.yml/badge.svg)](https://github.com/qicai-47/exam-system/actions/workflows/ci.yml)

> 基于 Spring Boot 3、React 19 和 PostgreSQL 16 的可部署全栈在线考试系统：管理员管理账号，教师维护题库并组卷发布，学生限时作答，系统自动判分并给出成绩与统计。

## 有什么用

- **管理员**：创建教师 / 学生账号（密码二次确认、可切换显示 / 隐藏）、修改角色、启用或停用账号、重置密码
- **教师题库**：维护单选、多选、判断题（纯文本题干、选项与解析），按归属隔离
- **教师组卷与考试**：从题库选题组卷、调整分值与顺序、发布考试；发布后生成不可变试卷快照，可撤回并重新发布，可查看在册学生数、作答列表和考试统计
- **学生作答**：限时作答、服务端时钟校正倒计时、答案自动保存、刷新恢复已保存答案和本地草稿、幂等提交、到点自动交卷
- **自动判分与成绩复盘**：客观题自动判分；交卷后立即显示分数与及格状态，考试结束后可查看逐题作答、正确答案与解析
- **教师统计**：作答数、平均分 / 最高分 / 最低分、及格率、分数段分布、逐题正确率，作答列表分页与排序
- **工程与交付**：RBAC 资源隔离、CSRF 与安全会话、Flyway 数据库迁移、Docker Compose（Nginx + 后端 + PostgreSQL）、GitHub Actions、Playwright 端到端测试

技术栈：Java 21、Spring Boot 3.5、Spring Security、JPA、Flyway、PostgreSQL 16、React 19、TypeScript、Vite 8。

## 如何使用

### 1. Docker Compose 启动（推荐）

要求 Docker Engine 24+ 和 Docker Compose v2。

```bash
git clone https://github.com/qicai-47/exam-system.git
cd exam-system
cp .env.example .env
```

编辑 `.env`，至少修改数据库密码和初始管理员账号密码：

```dotenv
DB_USERNAME=exam
DB_PASSWORD=请换成一个足够强的数据库密码
APP_ADMIN_USERNAME=admin
APP_ADMIN_PASSWORD=请换成一个足够强的管理员密码
```

然后构建并启动：

```bash
docker compose up --build -d
```

打开 <http://localhost:8080/>，用 `.env` 里的管理员账号登录。健康检查：

```text
GET http://localhost:8080/api/health  →  {"status":"UP","db":"UP"}
```

- 默认只暴露前端 Nginx 的 `8080` 端口，PostgreSQL 和后端只在 Compose 内网；端口被占用可在 `.env` 改 `FRONTEND_PORT`。
- `.env` 已被 `.gitignore` 忽略，请勿提交；Compose 数据保存在命名卷 `exam-system_postgres-data`，`docker compose down -v` 会清空数据。
- 完整的 Docker 安装、构建、查看日志与排错说明见 [docs/deployment.md](docs/deployment.md) 和 [docs/docker-install-guide.md](docs/docker-install-guide.md)。

### 2. 本地开发（无 Docker）

要求 JDK 21+（编译目标为 21）和 Node.js 22.13+。本地开发由**嵌入式 PostgreSQL 16** 提供数据库，不需要预装 PostgreSQL。

```bash
# 1) 根目录 .env 至少设置 APP_ADMIN_USERNAME / APP_ADMIN_PASSWORD
cp .env.example .env

# 2) 后端：首次启动会解压并初始化嵌入式 PostgreSQL 到 backend/.data
cd backend
./mvnw spring-boot:run -Dspring-boot.run.profiles=local      # Windows 用 .\mvnw.cmd

# 3) 另开终端启动前端
cd frontend
npm install
npm run dev
```

打开 <http://localhost:5173/>。Vite 会把 `/api` 代理到 `http://localhost:8080`（可用 `VITE_API_PROXY_TARGET` 覆盖）。更多本地配置与常见问题见 [docs/development.md](docs/development.md)。

### 3. 各角色怎么用

1. **管理员**：首次登录进入「用户管理」，创建教师 / 学生账号、修改角色、启停账号或重置密码。初始管理员只在数据库没有任何管理员时按 `.env` 创建；之后改 `.env` 不会改密码，请在用户管理里重置。
2. **教师**：在「题库」创建题目；在「考试」新建考试草稿，从题库加题、调整分值和顺序后发布。发布后试卷只读，可撤回（学生端不再显示，已有作答保留）或重新发布；「查看统计」可以看到概览、分数段、逐题正确率和作答列表。
3. **学生**：在「我的考试」开始正在进行的考试，限时作答，答案自动保存；提交后立即看到分数，考试结束后刷新即可查看逐题作答、正确答案与解析。

### 4. 本地演示账号（可选）

在 `.env` 设置 `APP_SEED_DEMO=true` 并重启后端，会自动创建（已存在则不重建）：

```text
教师账号：demo.teacher    密码：DemoPass1!
学生账号：demo.student    密码：DemoPass1!
并附带一场已发布、包含三个题型、总分 15、及格分 10 的演示考试
```

演示种子只用于本地演示，**生产环境必须关闭** `APP_SEED_DEMO` 并更换所有密码。

### 5. 测试与检查

```bash
# 后端：编译 + 单元 / 集成测试 + 打包（测试使用独立嵌入式 PostgreSQL 16）
cd backend
./mvnw verify                                          # Windows 用 .\mvnw.cmd verify

# 前端：单元测试、类型检查、lint、构建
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

CI（[.github/workflows/ci.yml](.github/workflows/ci.yml)）在推送到 `main` 和 Pull Request 时依次执行：后端 `mvn verify`、前端检查与构建、以及基于 Docker Compose 的 Playwright 主链路。

## 项目界面截图

以下截图使用演示数据。

### 登录页

![登录页](docs/screenshots/login.png)

### 教师：考试列表与组卷

![教师考试](docs/screenshots/teacher-exam.png)

### 学生：限时作答

![学生作答](docs/screenshots/student-attempt.png)

### 学生：成绩页（考试结束前只显示分数）

![成绩页](docs/screenshots/result.png)

### 教师：考试统计

![教师统计](docs/screenshots/stats.png)

## 注意事项

- **定位与部署**：这是面向个人作品和演示的 MVP，未提供公网在线地址，不建议直接暴露到公网长期运行。当前为**单实例**部署：HTTP 会话保存在应用内存中，重启后端后需要重新登录，不要直接横向扩容到多个无粘性会话实例。
- **账号与安全**：密码使用 BCrypt 存储（8–72 个字符，UTF-8 不超过 72 字节）；会话 Cookie 为 HttpOnly、SameSite=Lax，有效期 8 小时，HTTPS 生产环境请设 `APP_SESSION_COOKIE_SECURE=true`。除 GET / HEAD / OPTIONS 外的写请求都校验 CSRF；登录失败统一返回 401。**已知限制**：管理员停用账号或修改角色后，该用户已有会话不会立即失效或刷新权限，直到登出或会话过期；暂无登录限流、验证码和自助找回密码（由管理员重置）。
- **演示数据**：`APP_SEED_DEMO=true` 创建的演示账号 / 密码与演示考试只供本地演示；生产必须关闭并改密。忘记初始管理员密码时，可删除 `backend/.data` 重新初始化（会清空本地数据），或用已有管理员账号在用户管理里重置。
- **考试规则**：题库仅支持纯文本题干、选项和解析，不支持图片、富文本、公式与批量导入导出；没有班级 / 名单分配，所有已发布考试对所有启用的学生可见。发布后试卷只读，可撤回为“已撤回”（学生端隐藏、已有作答保留）并重新发布，已发布或已撤回的考试不能改题或删除。
- **成绩与结算**：交卷后立即显示分数和及格状态；答案、解析与逐题得分只在考试结束后返回，页面需要手动刷新（不自动轮询）。到期的进行中作答会在读取成绩 / 统计 / 作答列表时惰性结算，后台调度器默认每 10 秒也会扫描一次（`APP_AUTOSUBMIT_INTERVAL_MS` 可调），多实例同时扫描由行锁和状态判断保证只结算一次。
- **草稿与多标签页**：本地草稿保存在 `sessionStorage`，刷新或同标签页跳转可恢复，关闭标签页会丢失；同一份作答在多个标签页同时编辑时可能后写覆盖，不等同于离线可靠队列。学生考试列表不会自动轮询阶段变化，需要手动刷新。
- **时间与平台**：考试时间按浏览器本地时区输入、以 UTC 保存。嵌入式 PostgreSQL 16 已随依赖内置 Windows / Linux 等平台的二进制（见 `backend/pom.xml`）；受限沙箱里可能无法启动（`pg_ctl: could not create restricted token`），请在普通终端运行或改用 Docker。Docker 构建首次需要联网拉取基础镜像，宿主若在 8080 以外的端口访问请改 `FRONTEND_PORT`。

## 更多文档

| 文档 | 内容 |
| --- | --- |
| [docs/design.md](docs/design.md) | 设计文档：会话认证、试卷快照、服务端计时、提交幂等、判分与成绩可见性等关键取舍 |
| [docs/api.md](docs/api.md) | API 接口速览 |
| [docs/deployment.md](docs/deployment.md) | Docker Compose 部署、原生运行、环境变量与 E2E 说明 |
| [docs/docker-install-guide.md](docs/docker-install-guide.md) | Docker 安装与排错指南 |
| [docs/development.md](docs/development.md) | 技术栈、目录结构、本地开发细节、测试与 CI |
| [docs/demo-script.md](docs/demo-script.md) | 演示脚本（按角色走完整流程） |
| [docs/project-history.md](docs/project-history.md) | 项目交付历史与里程碑 |
| `.env.example` / `frontend/.env.example` | 环境变量模板 |

## License

[MIT](LICENSE)
