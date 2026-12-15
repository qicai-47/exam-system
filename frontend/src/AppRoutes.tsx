import { Route, Routes } from 'react-router-dom'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { PlaceholderPage } from './pages/PlaceholderPage'

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/student/exams"
        element={
          <PlaceholderPage
            title="学生 · 我的考试"
            milestone="M5–M7"
            description="考试列表、作答、自动保存与成绩将在这些里程碑实现。"
          />
        }
      />
      <Route
        path="/teacher/exams"
        element={
          <PlaceholderPage
            title="教师 · 考试与题库"
            milestone="M3–M4"
            description="题库、组卷、发布与统计将在这些里程碑实现。"
          />
        }
      />
      <Route
        path="/admin/users"
        element={
          <PlaceholderPage
            title="管理员 · 用户管理"
            milestone="M2"
            description="账号创建、停用、重置密码将在 M2 实现。"
          />
        }
      />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
