import LoginPage from './LoginPage'

export default function FacultyLoginPage({ intendedRole = 'faculty' }: { intendedRole?: 'faculty' | 'hod' }) {
  return <LoginPage initialRole={intendedRole} />
}
