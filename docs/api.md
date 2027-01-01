# API 接口速览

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
| GET | `/api/teacher/overview` | TEACHER | 教学概览；`studentCount` 为已启用的学生账号数 |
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
| POST | `/api/exams/{id}/publish` | TEACHER 本人 | 校验并发布草稿（DRAFT → PUBLISHED，校验至少 1 题、题目完整、`endAt` 未过、及格分不超过总分；已发布返回 409 `EXAM_ALREADY_PUBLISHED`），或重新发布已撤回考试（WITHDRAWN → PUBLISHED，仅恢复可见性，不重新校验时间窗口，保留首次 `publishedAt`；已结束的考试也可恢复） |
| POST | `/api/exams/{id}/withdraw` | TEACHER 本人 | 撤回已发布考试，状态变为 `WITHDRAWN`；学生端隐藏，已有作答与统计保留 |
| GET | `/api/exams/{id}/attempts` | TEACHER 本人且已发布/已撤回 | 作答列表，分页；按提交时间倒序、进行中在后；读取前惰性结算 |
| GET | `/api/exams/{id}/stats` | TEACHER 本人且已发布/已撤回 | 概览、分数段、逐题正确率与作答列表统计；读取前惰性结算 |
| GET | `/api/student/exams` | STUDENT | 所有已发布考试分页列表，含阶段与本人 `myAttempt` |
| POST | `/api/exams/{examId}/attempts` | STUDENT | 开始或取回本人作答（幂等） |
| GET | `/api/attempts/{attemptId}` | STUDENT 本人 | 作答状态、题目与已保存选择（不含正确项/解析） |
| PUT | `/api/attempts/{attemptId}/answers/{examQuestionId}` | STUDENT 本人 | 替换/清空单题选择；超时返回 409 |
| POST | `/api/attempts/{attemptId}/submit` | STUDENT 本人 | 可选快照提交；幂等返回分数/满分/提交原因；超时按已保存答案以 TIMEOUT 结算 |
| GET | `/api/attempts/{attemptId}/result` | STUDENT 本人 | 成绩与提交信息；`endAt` 后才返回 `review`（逐题选择、正确答案、得分、解析）；未提交 409 |

完整清单与字段约定见 [docs/design.md](docs/design.md) 第 5 节。

