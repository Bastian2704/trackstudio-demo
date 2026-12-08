import { cn } from '@/lib/utils'
import { CHIP_CLASS } from '@/routes/artists/artistStyles'

import type { AudioContentType } from './versionSchema'

const FORMAT_LABEL: Record<AudioContentType, string> = {
  'audio/wav': 'WAV',
  'audio/mpeg': 'MP3',
}

export default function FormatBadge({ contentType }: { contentType: AudioContentType }) {
  return (
    <span className={cn(CHIP_CLASS, 'border border-border text-muted-foreground')}>
      {FORMAT_LABEL[contentType]}
    </span>
  )
}
