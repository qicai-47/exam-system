import { Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/AppLayout'
import { useAuth } from './auth/auth-context'
import { RequireAuth } from './auth/RequireAuth'
import { RequireRole } from './auth/RequireRole'
import { roleHomePath } from './auth/roleHome'
import { AdminUsersPage } from './pages/admin/AdminUsersPage'
import { ForbiddenPage } from './pages/ForbiddenPage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { QuestionBankPage } from './pages/teacher/QuestionBankPage'
import { QuestionEditorPage } from './pages/teacher/QuestionEditorPage'
import { ExamCreatePage } from './pages/teacher/ExamCreatePage'
import { ExamEditorPage } from './pages/teacher/ExamEditorPage'
import { ExamStatsPage } from './pages/teacher/ExamStatsPage'
import { TeacherExamsPage } from './pages/teacher/TeacherExamsPage'
import { AttemptPage } from './pages/student/AttemptPage'
import { AttemptResultPage } from './pages/student/AttemptResultPage'
import { StudentExamsPage } from './pages/student/StudentExamsPage'

function RoleHomeRedirect() {
  const { user } = useAuth()
  return <Navigate to={user ? roleHomePath(user.role) : '/login'} replace />
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/403" element={<ForbiddenPage />} />
      <Route path="/404" element={<NotFoundPage />} />

      <Route element={<RequireAuth />}>
        <Route path="/" element={<RoleHomeRedirect />} />
        <Route element={<AppLayout />}>
          <Route element={<RequireRole roles={['ADMIN']} />}>
            <Route path="/admin/users" element={<AdminUsersPage />} />
          </Route>
          <Route element={<RequireRole roles={['TEACHER']} />}>
            <Route path="/teacher/questions" element={<QuestionBankPage />} />
            <Route path="/teacher/questions/new" element={<QuestionEditorPage />} />
            <Route
              path="/teacher/questions/:questionId/edit"
              element={<QuestionEditorPage />}
            />
            <Route path="/teacher/exams" element={<TeacherExamsPage />} />
            <Route path="/teacher/exams/new" element={<ExamCreatePage />} />
            <Route path="/teacher/exams/:examId" element={<ExamEditorPage />} />
            <Route path="/teacher/exams/:examId/stats" element={<ExamStatsPage />} />
          </Route>
          <Route element={<RequireRole roles={['STUDENT']} />}>
            <Route path="/student/exams" element={<StudentExamsPage />} />
            <Route path="/student/attempts/:attemptId" element={<AttemptPage />} />
            <Route
              path="/student/attempts/:attemptId/result"
              element={<AttemptResultPage />}
            />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
