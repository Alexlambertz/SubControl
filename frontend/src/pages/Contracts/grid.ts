/** Column layout shared by the list head and ContractRow: stacked on phones, table-like from 1024px. */

export const ROW_GRID =
  "grid content-center items-center gap-x-2 px-3 sm:gap-x-3 sm:px-4 lg:gap-x-4 lg:px-5 " +
  "grid-cols-[3.5rem_minmax(0,1fr)_auto_2.75rem] [grid-template-areas:'due_name_amount_menu'_'due_meta_meta_menu'] " +
  "max-[359px]:grid-cols-[2.5rem_minmax(0,1fr)_2.75rem] max-[359px]:[grid-template-areas:'due_name_menu'_'due_amount_menu'_'due_meta_menu'] " +
  "lg:grid-cols-[4rem_minmax(0,1fr)_7.5rem_5.5rem_6.5rem_2.75rem] lg:[grid-template-areas:'due_name_meta_interval_amount_menu'] " +
  'xl:grid-cols-[4rem_minmax(0,1fr)_11rem_6.5rem_7.5rem_2.75rem]'

export const SELECT_GRID =
  "grid content-center items-center gap-x-2 px-3 sm:gap-x-3 sm:px-4 lg:gap-x-4 lg:px-5 " +
  "grid-cols-[1.5rem_3.5rem_minmax(0,1fr)_auto] [grid-template-areas:'check_due_name_amount'_'check_due_meta_meta'] " +
  "max-[359px]:grid-cols-[1.5rem_2.5rem_minmax(0,1fr)] max-[359px]:[grid-template-areas:'check_due_name'_'check_due_amount'_'check_due_meta'] " +
  "lg:grid-cols-[1.5rem_4rem_minmax(0,1fr)_7.5rem_5.5rem_6.5rem] lg:[grid-template-areas:'check_due_name_meta_interval_amount'] " +
  'xl:grid-cols-[1.5rem_4rem_minmax(0,1fr)_11rem_6.5rem_7.5rem]'
