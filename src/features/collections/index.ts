// Public API for the collections feature (charts and lists).
// Everything outside src/features/collections should import from here, not internals.

export {
  COLLECTION_KINDS,
  type Collection,
  type CollectionKind,
  type Album,
  type CollectionAlbum,
  type AlbumRow,
  type Progress,
} from "./schema";
export { sortHiddenGems } from "./gems";
export { deriveTitle, titleFromFilename, titleFromUrl } from "./title";
export {
  getDb,
  resolveDbPath,
  closeDb,
  migrate,
  createCollection,
  getCollection,
  updateCollection,
  listCollections,
  countCollections,
  deleteCollection,
  addAlbums,
  listAlbums,
  toggleListened,
  toggleStarred,
  listStarred,
  listRecentlyListened,
  getAlbumInCollection,
  collectionProgress,
  collectionPreview,
  type CreateCollectionOpts,
  type UpdateCollectionOpts,
  type AddAlbumsResult,
  type DbOptions,
  type AlbumInCollection,
  type CollectionPreview,
} from "./db";
