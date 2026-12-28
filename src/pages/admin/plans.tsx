import { useEffect } from 'react'
import { useRouter } from 'next/router'

// Plans are managed in the OS panel.
export default function AdminPlans() {
  const router = useRouter()
  useEffect(() => { router.replace('/os?tab=plans') }, [])
  return null
}
