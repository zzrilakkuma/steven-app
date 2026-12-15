import Onboarding from './_components/Onboarding'

export const metadata = { title: '開始用' }

export default function WelcomePage() {
  return <Onboarding vapidPublicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ''} />
}
