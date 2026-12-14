'use client'

import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'

export function CetakButton() {
  return (
    <Button
      variant="primary"
      size="md"
      iconLeft={<Icon name="printer" size={14} />}
      onClick={() => window.print()}
    >
      Cetak
    </Button>
  )
}
