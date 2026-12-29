import { useEffect } from 'react';

const SITE = 'BlockLive';

export function useTitle(title: string | null): void {
  useEffect(() => {
    document.title = title ? `${title} | ${SITE}` : `${SITE}: חסימות כבישים בגלל הפגנות`;
  }, [title]);
}
