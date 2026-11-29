// Public API for the charts feature.
// Everything outside src/features/charts should import from here, not internals.

export type { Chart, Album, AlbumRow, ChartProgress } from "./schema";
export { parseRymCsv, parseCount } from "./parser";
export { sortHiddenGems } from "./gems";
export { deriveChartTitle, titleFromFilename, titleFromUrl } from "./title";
export {
  getDb,
  closeDb,
  createChart,
  getChart,
  updateChart,
  listCharts,
  deleteChart,
  addAlbums,
  listAlbums,
  toggleListened,
  toggleStarred,
  listStarred,
  chartProgress,
  chartPreview,
  type CreateChartOpts,
  type UpdateChartOpts,
  type AddAlbumsResult,
  type DbOptions,
  type StarredAlbum,
  type ChartPreview,
} from "./db";
