import { Navigate } from "react-router"

export default function LegacyPolicyRedirectPage() {
  return <Navigate to="/admin/policy" replace />
}
