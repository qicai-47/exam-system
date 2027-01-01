import { expect, test, type Page } from '@playwright/test'

const DEMO_TEACHER = 'demo.teacher'
const DEMO_STUDENT = 'demo.student'
const DEMO_PASSWORD = 'DemoPass1!'

function localDateTimeInput(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`
}

async function login(page: Page, username: string, password: string) {
  await page.goto('/login')
  await page.getByLabel('用户名').fill(username)
  await page.getByLabel('密码', { exact: true }).fill(password)
  await Promise.all([
    page.waitForURL((url) => !url.pathname.endsWith('/login')),
    page.getByRole('button', { name: '登录' }).click(),
  ])
}

async function logout(page: Page) {
  await page.getByRole('button', { name: '退出登录' }).click()
  await expect(page).toHaveURL(/\/login$/)
}

async function createSingleChoiceQuestion(page: Page, stem: string, optionA: string, optionB: string) {
  await page.goto('/teacher/questions')
  await expect(page.getByRole('heading', { name: '题库' })).toBeVisible()
  await page.getByRole('link', { name: '新建题目' }).click()
  await expect(page.getByRole('heading', { name: '新建题目' })).toBeVisible()
  await page.getByLabel('题干').fill(stem)
  await page.getByLabel('解析（可选）').fill('自动测试解析')
  await page.getByLabel('选项 A 内容').fill(optionA)
  await page.getByLabel('选项 B 内容').fill(optionB)
  await page.getByLabel('标记 A 为正确答案').check()
  await page.getByRole('button', { name: '创建题目' }).click()
  await expect(page.getByRole('heading', { name: '题库' })).toBeVisible()
}

async function addQuestionToExam(page: Page, stem: string) {
  await page.getByRole('button', { name: '从题库添加' }).click()
  const dialog = page.getByRole('dialog', { name: '从题库添加题目' })
  await expect(dialog).toBeVisible()
  await dialog.getByLabel('搜索题库题目').fill(stem)
  await dialog.getByRole('button', { name: '查询题库' }).click()
  await expect(dialog.getByRole('radio')).toHaveCount(1)
  await dialog.getByRole('radio').check()
  await dialog.getByRole('button', { name: '确认添加' }).click()
  await expect(dialog).not.toBeVisible()
}

test('teacher creates and publishes, student answers with reload recovery, teacher reviews stats', async ({
  page,
}) => {
  test.setTimeout(180_000)
  const runId = `${Date.now()}-${Math.floor(Math.random() * 10000)}`
  const examTitle = `E2E 考试 ${runId}`
  const firstStem = `E2E ${runId} 第一题`
  const secondStem = `E2E ${runId} 第二题`

  await login(page, DEMO_TEACHER, DEMO_PASSWORD)
  await expect(page.getByRole('heading', { name: '考试', exact: true })).toBeVisible()

  await createSingleChoiceQuestion(page, firstStem, '正确选项甲', '错误选项乙')
  await createSingleChoiceQuestion(page, secondStem, '正确选项丙', '错误选项丁')

  await page.goto('/teacher/exams')
  await page.getByRole('link', { name: '新建考试' }).click()
  await expect(page.getByRole('heading', { name: '新建考试' })).toBeVisible()
  const now = Date.now()
  await page.getByLabel('考试标题').fill(examTitle)
  await page.getByLabel('考试说明（可选）').fill('M8 E2E 主链路')
  await page.getByLabel('考试时长（分钟）').fill('60')
  await page.getByLabel('及格分（可选）').fill('10')
  await page.getByLabel('开始时间').fill(localDateTimeInput(new Date(now - 10 * 60 * 1000)))
  await page.getByLabel('结束时间').fill(localDateTimeInput(new Date(now + 2 * 60 * 60 * 1000)))
  await page.getByRole('button', { name: '创建考试' }).click()
  await expect(page.getByRole('heading', { name: examTitle })).toBeVisible()

  await addQuestionToExam(page, firstStem)
  await expect(page.getByText(firstStem, { exact: true })).toBeVisible()
  await addQuestionToExam(page, secondStem)
  await expect(page.getByText(secondStem, { exact: true })).toBeVisible()

  await page.getByRole('button', { name: '发布考试' }).click()
  const publishDialog = page.getByRole('dialog', { name: '发布考试' })
  await publishDialog.getByRole('button', { name: '确认发布' }).click()
  await expect(page.getByRole('link', { name: '查看统计' })).toBeVisible()

  await logout(page)
  await login(page, DEMO_STUDENT, DEMO_PASSWORD)
  await expect(page.getByRole('heading', { name: '我的考试' })).toBeVisible()
  const examRow = page.getByRole('row').filter({ hasText: examTitle })
  await expect(examRow).toBeVisible()
  await examRow.getByRole('button', { name: `开始作答：${examTitle}` }).click()
  const startDialog = page.getByRole('dialog', { name: '开始作答' })
  await startDialog.getByRole('button', { name: '确认开始' }).click()
  await expect(page.getByRole('heading', { name: examTitle })).toBeVisible()

  const saveFirst = page.waitForResponse(
    (response) =>
      response.request().method() === 'PUT' &&
      response.url().includes('/answers/') &&
      response.status() === 200,
  )
  await page.getByLabel(/^第 1 题选项 A /).check()
  await saveFirst
  const saveSecond = page.waitForResponse(
    (response) =>
      response.request().method() === 'PUT' &&
      response.url().includes('/answers/') &&
      response.status() === 200,
  )
  await page.getByLabel(/^第 2 题选项 A /).check()
  await saveSecond

  await page.reload()
  await expect(page.getByRole('heading', { name: examTitle })).toBeVisible()
  await expect(page.getByLabel(/^第 1 题选项 A /)).toBeChecked()
  await expect(page.getByLabel(/^第 2 题选项 A /)).toBeChecked()

  await page.getByRole('button', { name: '提交' }).click()
  const submitDialog = page.getByRole('dialog', { name: '提交试卷' })
  await submitDialog.getByRole('button', { name: '确认提交' }).click()
  await expect(page).toHaveURL(/\/student\/attempts\/\d+\/result$/)
  await expect(page.getByRole('heading', { name: examTitle })).toBeVisible()
  const resultSummary = page.getByLabel('成绩概览')
  await expect(resultSummary).toContainText('10 / 10')
  await expect(resultSummary).toContainText('及格')
  await expect(page.getByRole('heading', { name: '考试尚未结束' })).toBeVisible()

  await logout(page)
  await login(page, DEMO_TEACHER, DEMO_PASSWORD)
  await expect(page.getByRole('heading', { name: '考试', exact: true })).toBeVisible()
  const publishedRow = page.getByRole('row').filter({ hasText: examTitle })
  await expect(publishedRow).toBeVisible()
  await publishedRow.getByRole('link', { name: /统计/ }).click()
  await expect(page.getByRole('heading', { name: examTitle })).toBeVisible()
  await expect(page.getByLabel('统计概览')).toContainText('已提交 1 · 进行中 0')
  const attemptTable = page.getByRole('table', { name: '作答列表' })
  await expect(attemptTable).toContainText('演示学生')
  await expect(attemptTable).toContainText('demo.student')
  await expect(attemptTable).toContainText('手动提交')
})
