export const PANEL_CLASS = 'rounded-[8px] border border-[#2e2e2e] bg-card'

export const TITLE_CLASS =
  'text-4xl/11 font-bold tracking-[-0.72px] md:text-[32px]/10 md:font-semibold md:tracking-[-0.32px]'

// Formularios (ArtistForm, ProductionForm, SongForm)
export const LABEL_CLASS = 'text-xs font-semibold tracking-[0.6px] text-muted-foreground'
export const INPUT_CLASS = 'h-10 bg-muted'
export const SELECT_CLASS =
  'h-10 w-full rounded-lg border border-input bg-muted px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm'

// Enlace «Volver…» (ArtistEditPage, SongCreatePage, SongEditPage)
export const BACK_LINK_CLASS =
  'inline-flex items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:underline'

// Tablas con filas apiladas por debajo de lg (ArtistListPage, SongList)
export const HEADER_CELL =
  'px-4 py-4 text-xs font-semibold tracking-[0.6px] whitespace-nowrap text-muted-foreground uppercase xl:px-6'
export const CELL = 'min-w-0 align-middle break-words lg:px-4 lg:py-4 xl:px-6'
export const COLUMN_LABEL =
  'max-lg:border-t max-lg:border-border/50 max-lg:pt-4 max-lg:before:block max-lg:before:text-[11px]/4 max-lg:before:font-semibold max-lg:before:tracking-[0.55px] max-lg:before:text-muted-foreground max-lg:before:uppercase max-lg:before:content-[attr(data-label)]'
export const ROW_ACTION =
  'max-lg:h-9 max-lg:w-full max-lg:gap-1 max-lg:rounded-[4px] max-lg:border max-lg:border-border max-lg:bg-muted max-lg:text-[11px] max-lg:font-semibold max-lg:tracking-[0.55px]'
export const PAGE_BUTTON = 'rounded-[2px] bg-transparent'

// Chips pequeños de las versiones (formato, categoría, estado de revisión)
export const CHIP_CLASS =
  'inline-flex items-center gap-1.5 rounded-[4px] px-2 py-0.5 text-[11px] font-semibold'
