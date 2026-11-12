/** Maximum serialized document size accepted by the import dialog. */
export const MAX_DOCUMENT_BYTES = 5_000_000;

/** Keep embedded images comfortably below the document limit. */
export const MAX_EMBEDDED_IMAGE_BYTES = 3_500_000;

/** A single image data URL is capped so normalization never truncates it. */
export const MAX_IMAGE_DATA_URL = 1_100_000;
