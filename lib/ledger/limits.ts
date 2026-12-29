// Shared by the writes, the Server Actions and the screen, so none of them import the database.
export const AMOUNT_MAX = 2_000_000_000 // integer column; far above any balance
export const NAME_MAX = 60
export const CATEGORY_MAX = 20
export const NOTE_MAX = 200
export const URL_MAX = 500
