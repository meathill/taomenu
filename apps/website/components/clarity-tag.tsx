import Script from 'next/script';
import { buildClarityBootstrapScript, getClarityId } from '@/lib/clarity';

export function ClarityTag() {
  const clarityId = getClarityId(process.env.NEXT_PUBLIC_CLARITY_ID);
  if (!clarityId) return null;

  return (
    <Script id="clarity-init" strategy="afterInteractive">
      {buildClarityBootstrapScript(clarityId, 'website')}
    </Script>
  );
}
