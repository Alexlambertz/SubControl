import { useNavigate } from 'react-router-dom'
import Button from '../components/Button'
import { usePageChrome } from '../state/pageChrome'

export default function NotFound() {
  const navigate = useNavigate()
  usePageChrome({ title: 'Not found' })

  return (
    <div className="flex flex-col items-start gap-6 py-12">
      <p className="text-lead font-medium text-ink-soft">We couldn’t find that page.</p>
      <Button onClick={() => navigate('/')}>Go to Home</Button>
    </div>
  )
}
