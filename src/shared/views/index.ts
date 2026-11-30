// Public API for the views layer.
// Routes import from here so internal file splits can change without rippling.

export { esc, nl2br, layout, errorPage } from "./layout";
export { importForm } from "./import-form";
export { home, type CollectionCard } from "./home";
export {
  collectionDetail,
  albumItem,
  progressCard,
  filterCountsOob,
  SHOW_FILTERS,
  SORTS,
  type ShowFilter,
  type SortKey,
} from "./collection-detail";
export { collectionEditForm } from "./collection-edit";
export { statsView } from "./stats-view";
export { starredView, collectionOf } from "./starred-view";
export { KINDS, collectionHref } from "./kinds";
