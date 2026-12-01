import { LAGOS_AREAS } from '@/lib/areas';
import { DEFAULT_PROPERTY_MEDIA_POLICY } from '@/lib/pricing';
import { parseTourVideo } from '@/lib/tourVideo';

/**
 * Spreadsheet (CSV) import for partners who manage many properties.
 *
 * Every row becomes a DRAFT in the partner's workspace. Nothing is published: the partner
 * reviews each draft, adds anything missing and submits it, and HAMLET still approves each
 * property separately. This file only reads and checks the spreadsheet; saving goes through
 * the same /api/partner/properties endpoint as the one-at-a-time form.
 */

export const BULK_IMPORT_MAX_ROWS = 100;

export const PROPERTY_TYPE_OPTIONS = [
  'Apartment',
  'Studio',
  'Penthouse',
  'Duplex',
  'Terrace',
  'Maisonette',
  'Villa',
] as const;

type Field =
  | 'title'
  | 'propertyType'
  | 'area'
  | 'address'
  | 'nightlyRate'
  | 'bedrooms'
  | 'bathrooms'
  | 'capacity'
  | 'cleaningFee'
  | 'deposit'
  | 'bedSetup'
  | 'amenities'
  | 'houseRules'
  | 'photoUrls'
  | 'videoUrl'
  | 'firstAvailableDate'
  | 'calendarContact';

/** Column name (lower-case, letters and digits only) → field. Several spellings are accepted. */
const HEADER_ALIASES: Record<string, Field> = {
  title: 'title',
  name: 'title',
  propertytitle: 'title',
  propertytype: 'propertyType',
  type: 'propertyType',
  area: 'area',
  neighbourhood: 'area',
  neighborhood: 'area',
  location: 'area',
  address: 'address',
  publicaddress: 'address',
  street: 'address',
  nightlyrate: 'nightlyRate',
  price: 'nightlyRate',
  pricepernight: 'nightlyRate',
  rate: 'nightlyRate',
  nightlyprice: 'nightlyRate',
  bedrooms: 'bedrooms',
  beds: 'bedrooms',
  bathrooms: 'bathrooms',
  baths: 'bathrooms',
  guests: 'capacity',
  capacity: 'capacity',
  maxguests: 'capacity',
  cleaningfee: 'cleaningFee',
  deposit: 'deposit',
  cautiondeposit: 'deposit',
  refundabledeposit: 'deposit',
  bedsetup: 'bedSetup',
  amenities: 'amenities',
  houserules: 'houseRules',
  rules: 'houseRules',
  photourls: 'photoUrls',
  photos: 'photoUrls',
  images: 'photoUrls',
  imageurls: 'photoUrls',
  photolinks: 'photoUrls',
  videourl: 'videoUrl',
  video: 'videoUrl',
  tourvideo: 'videoUrl',
  firstavailabledate: 'firstAvailableDate',
  availablefrom: 'firstAvailableDate',
  calendarcontact: 'calendarContact',
  calendarperson: 'calendarContact',
  calendarresponsibleperson: 'calendarContact',
};

export const TEMPLATE_HEADERS = [
  'title',
  'property_type',
  'area',
  'address',
  'nightly_rate',
  'bedrooms',
  'bathrooms',
  'guests',
  'cleaning_fee',
  'deposit',
  'bed_setup',
  'amenities',
  'house_rules',
  'photo_urls',
  'video_url',
  'first_available_date',
  'calendar_contact',
] as const;

const REQUIRED_FIELDS: Field[] = ['title', 'area', 'address', 'nightlyRate'];

export type BulkImportPayload = {
  saveAsDraft: true;
  title: string;
  propertyType: string;
  area: string;
  address: string;
  nightlyRate: number;
  cleaningFee: number;
  deposit: number;
  bedrooms: number;
  bathrooms: number;
  capacity: number;
  bedSetup?: string;
  amenities: string[];
  houseRules: string[];
  imageUrls: string[];
  videoUrl?: string;
  firstAvailableDate?: string;
  calendarResponsiblePerson?: string;
};

export type BulkImportRow = {
  /** Row number as the partner sees it in their spreadsheet (header is row 1). */
  rowNumber: number;
  title: string;
  area: string;
  nightlyRate: number | null;
  photoCount: number;
  errors: string[];
  warnings: string[];
  /** Present only when the row has no errors. */
  payload: BulkImportPayload | null;
};

export type BulkImportParseResult = {
  rows: BulkImportRow[];
  /** Set when the file cannot be used at all (empty, missing columns, too many rows). */
  fatalError: string | null;
  /** Columns in the file that HAMLET does not recognise and will ignore. */
  ignoredColumns: string[];
};

/** Reads CSV text: quoted cells, commas and line breaks inside quotes, CRLF and a leading BOM. */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell);
      cell = '';
      rows.push(row);
      row = [];
    } else {
      cell += char;
    }
  }
  row.push(cell);
  rows.push(row);

  return rows.filter(r => r.some(c => c.trim() !== ''));
}

const normaliseHeader = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');

function parseWholeNumber(raw: string): number | null {
  const cleaned = raw.replace(/[₦,\s]/gi, '').replace(/^ngn/i, '');
  if (cleaned === '') return null;
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return Number.NaN;
  return Math.round(Number(cleaned));
}

function splitList(raw: string, separators: RegExp): string[] {
  return raw
    .split(separators)
    .map(item => item.trim())
    .filter(Boolean);
}

function matchOption<T extends string>(value: string, options: readonly T[]): T | null {
  const wanted = value.trim().toLowerCase();
  return options.find(option => option.toLowerCase() === wanted) ?? null;
}

function suggestArea(value: string): string | null {
  const wanted = value.trim().toLowerCase();
  if (!wanted) return null;
  return (
    LAGOS_AREAS.find(area => area.toLowerCase().includes(wanted) || wanted.includes(area.toLowerCase())) ??
    null
  );
}

const isIsoDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

function validateRow(
  rowNumber: number,
  cells: Partial<Record<Field, string>>,
): BulkImportRow {
  const errors: string[] = [];
  const warnings: string[] = [];
  const get = (field: Field) => (cells[field] ?? '').trim();

  const title = get('title');
  if (title.length < 8) errors.push('Title needs at least 8 characters.');

  const addressInput = get('address');
  if (addressInput.length < 10) errors.push('Address needs at least 10 characters (street and area).');

  const areaInput = get('area');
  const area = matchOption(areaInput, LAGOS_AREAS);
  if (!areaInput) {
    errors.push('Area is missing.');
  } else if (!area) {
    const hint = suggestArea(areaInput);
    errors.push(
      hint
        ? `Area "${areaInput}" is not recognised. Did you mean "${hint}"?`
        : `Area "${areaInput}" is not one of the Lagos areas HAMLET lists. Use one from the guide sheet.`,
    );
  }

  const typeInput = get('propertyType');
  let propertyType = matchOption(typeInput, PROPERTY_TYPE_OPTIONS) as string | null;
  if (!propertyType) {
    propertyType = 'Apartment';
    if (typeInput) warnings.push(`Property type "${typeInput}" is not listed, so it was set to Apartment.`);
  }

  const rate = parseWholeNumber(get('nightlyRate'));
  if (rate === null || Number.isNaN(rate) || rate < 1) {
    errors.push('Nightly rate must be a number in naira, for example 45000.');
  } else if (rate > 100_000_000) {
    errors.push('Nightly rate is too large.');
  }

  const readCount = (field: Field, label: string, fallback: number, min: number, max: number) => {
    const raw = get(field);
    if (raw === '') return fallback;
    const value = parseWholeNumber(raw);
    if (value === null || Number.isNaN(value) || value < min || value > max) {
      errors.push(`${label} must be a whole number from ${min} to ${max}.`);
      return fallback;
    }
    return value;
  };
  const bedrooms = readCount('bedrooms', 'Bedrooms', 1, 0, 50);
  const bathrooms = readCount('bathrooms', 'Bathrooms', 1, 0, 50);
  const capacity = readCount('capacity', 'Guests', 2, 1, 50);
  const cleaningFee = readCount('cleaningFee', 'Cleaning fee', 0, 0, 100_000_000);
  const deposit = readCount('deposit', 'Deposit', 0, 0, 100_000_000);

  // Photos: only secure direct links are kept. Share pages (Drive, Dropbox) are not image files.
  const photoCandidates = splitList(get('photoUrls'), /[|\s]+/);
  const imageUrls: string[] = [];
  let droppedPhotos = 0;
  let sharePageLinks = false;
  for (const candidate of photoCandidates) {
    try {
      const url = new URL(candidate);
      if (url.protocol !== 'https:') {
        droppedPhotos += 1;
        continue;
      }
      if (/(^|\.)drive\.google\.com$|(^|\.)dropbox\.com$|(^|\.)photos\.app\.goo\.gl$/i.test(url.hostname)) {
        sharePageLinks = true;
      }
      imageUrls.push(url.toString());
    } catch {
      droppedPhotos += 1;
    }
  }
  const maxImages = DEFAULT_PROPERTY_MEDIA_POLICY.maxImagesPerListing;
  if (droppedPhotos > 0) warnings.push(`${droppedPhotos} photo link(s) were skipped. Links must start with https://.`);
  if (sharePageLinks) {
    warnings.push('Google Drive / Dropbox links open a page, not a photo, and may not display. Upload the photos in the draft instead.');
  }
  if (imageUrls.length > maxImages) {
    warnings.push(`Only the first ${maxImages} photos are kept.`);
    imageUrls.length = maxImages;
  }
  if (imageUrls.length === 0) warnings.push('No photos yet. Add at least one in the draft before you submit it.');

  const videoInput = get('videoUrl');
  let videoUrl: string | undefined;
  if (videoInput) {
    if (parseTourVideo(videoInput)) videoUrl = videoInput;
    else warnings.push('Video link was skipped. Use a YouTube, Vimeo or Instagram link.');
  }

  const dateInput = get('firstAvailableDate');
  let firstAvailableDate: string | undefined;
  if (dateInput) {
    if (isIsoDate(dateInput)) firstAvailableDate = dateInput;
    else warnings.push('Available-from date was skipped. Write it as YYYY-MM-DD, for example 2026-12-20.');
  }

  const payload: BulkImportPayload | null =
    errors.length === 0 && area && rate !== null && !Number.isNaN(rate)
      ? {
          saveAsDraft: true,
          title,
          propertyType,
          area,
          address: addressInput,
          nightlyRate: rate,
          cleaningFee,
          deposit,
          bedrooms,
          bathrooms,
          capacity,
          bedSetup: get('bedSetup') || undefined,
          amenities: splitList(get('amenities'), /[|;]+/),
          houseRules: splitList(get('houseRules'), /[|]+/),
          imageUrls,
          videoUrl,
          firstAvailableDate,
          calendarResponsiblePerson: get('calendarContact') || undefined,
        }
      : null;

  return {
    rowNumber,
    title,
    area: area ?? areaInput,
    nightlyRate: rate !== null && !Number.isNaN(rate) ? rate : null,
    photoCount: imageUrls.length,
    errors,
    warnings,
    payload,
  };
}

export function parseBulkProperties(csvText: string): BulkImportParseResult {
  const table = parseCsv(csvText);
  if (table.length === 0) {
    return { rows: [], fatalError: 'The file is empty.', ignoredColumns: [] };
  }

  const [headerRow, ...dataRows] = table;
  const columnFields: Array<Field | null> = headerRow.map(h => HEADER_ALIASES[normaliseHeader(h)] ?? null);
  const ignoredColumns = headerRow.filter((h, index) => h.trim() && columnFields[index] === null);

  const missing = REQUIRED_FIELDS.filter(field => !columnFields.includes(field));
  if (missing.length > 0) {
    const names: Record<Field, string> = {
      title: 'title',
      propertyType: 'property_type',
      area: 'area',
      address: 'address',
      nightlyRate: 'nightly_rate',
      bedrooms: 'bedrooms',
      bathrooms: 'bathrooms',
      capacity: 'guests',
      cleaningFee: 'cleaning_fee',
      deposit: 'deposit',
      bedSetup: 'bed_setup',
      amenities: 'amenities',
      houseRules: 'house_rules',
      photoUrls: 'photo_urls',
      videoUrl: 'video_url',
      firstAvailableDate: 'first_available_date',
      calendarContact: 'calendar_contact',
    };
    return {
      rows: [],
      fatalError: `The first row must be column names. Missing: ${missing.map(f => names[f]).join(', ')}. Download the template to start.`,
      ignoredColumns,
    };
  }

  if (dataRows.length === 0) {
    return { rows: [], fatalError: 'The file has column names but no properties.', ignoredColumns };
  }
  if (dataRows.length > BULK_IMPORT_MAX_ROWS) {
    return {
      rows: [],
      fatalError: `A file can hold up to ${BULK_IMPORT_MAX_ROWS} properties. This one has ${dataRows.length}. Split it into smaller files.`,
      ignoredColumns,
    };
  }

  const rows = dataRows.map((cells, index) => {
    const mapped: Partial<Record<Field, string>> = {};
    columnFields.forEach((field, column) => {
      if (field && mapped[field] === undefined) mapped[field] = cells[column] ?? '';
    });
    return validateRow(index + 2, mapped);
  });

  // The same title and address twice in one file is almost always a copy-paste slip.
  const seen = new Map<string, number>();
  for (const row of rows) {
    if (!row.payload) continue;
    const key = `${row.payload.title.toLowerCase()}|${row.payload.address.toLowerCase()}`;
    const first = seen.get(key);
    if (first !== undefined) {
      row.errors.push(`Same title and address as row ${first}.`);
      row.payload = null;
    } else {
      seen.set(key, row.rowNumber);
    }
  }

  return { rows, fatalError: null, ignoredColumns };
}

const csvCell = (value: string) => (/[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

/** A ready-to-fill sheet with two example rows. Opens in Excel, Google Sheets and Numbers. */
export function buildTemplateCsv(): string {
  const examples = [
    [
      'Bright 2-bedroom apartment in Yaba',
      'Apartment',
      'Yaba',
      '12 Herbert Macaulay Way, Yaba, Lagos',
      '45000',
      '2',
      '2',
      '4',
      '10000',
      '50000',
      '1 queen bed and 2 single beds',
      'Fibre Wi-Fi|Air Conditioning|Inverter Backup',
      'No parties|No smoking indoors',
      'https://example.com/photos/yaba-1.jpg|https://example.com/photos/yaba-2.jpg',
      '',
      '2026-12-20',
      'Ada, 08012345678',
    ],
    [
      'Quiet studio near Lekki Phase 1',
      'Studio',
      'Lekki Phase 1',
      '4 Admiralty Way, Lekki Phase 1, Lagos',
      '60000',
      '1',
      '1',
      '2',
      '',
      '',
      '1 king bed',
      'Fibre Wi-Fi|Gated Security',
      '',
      'https://example.com/photos/lekki-1.jpg',
      '',
      '',
      '',
    ],
  ];
  return [TEMPLATE_HEADERS.join(','), ...examples.map(row => row.map(csvCell).join(','))].join('\r\n') + '\r\n';
}
