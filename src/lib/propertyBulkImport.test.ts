import { describe, expect, it } from 'vitest';
import {
  BULK_IMPORT_MAX_ROWS,
  buildTemplateCsv,
  parseBulkProperties,
  parseCsv,
} from './propertyBulkImport';

const HEADER = 'title,area,address,nightly_rate,photo_urls';

describe('parseCsv', () => {
  it('handles quotes, commas inside quotes, CRLF and a BOM', () => {
    const rows = parseCsv('﻿a,b\r\n"x, y","say ""hi"""\r\n');
    expect(rows).toEqual([
      ['a', 'b'],
      ['x, y', 'say "hi"'],
    ]);
  });

  it('keeps line breaks inside quoted cells and drops blank lines', () => {
    expect(parseCsv('a,b\n"line1\nline2",x\n\n,\n')).toEqual([
      ['a', 'b'],
      ['line1\nline2', 'x'],
    ]);
  });
});

describe('parseBulkProperties', () => {
  it('accepts the downloadable template as-is', () => {
    const result = parseBulkProperties(buildTemplateCsv());
    expect(result.fatalError).toBeNull();
    expect(result.rows).toHaveLength(2);
    expect(result.rows.every(row => row.payload && row.errors.length === 0)).toBe(true);
    expect(result.rows[0].payload).toMatchObject({
      saveAsDraft: true,
      area: 'Yaba',
      nightlyRate: 45000,
      capacity: 4,
      cleaningFee: 10000,
      amenities: ['Fibre Wi-Fi', 'Air Conditioning', 'Inverter Backup'],
    });
    expect(result.rows[0].payload?.imageUrls).toHaveLength(2);
  });

  it('accepts friendly column names, prices with symbols and any letter case', () => {
    const csv = 'Name,Neighbourhood,Street,Price per night\nCosy flat in Surulere,SURULERE,"5 Bode Thomas St, Surulere",₦ 38,000\n';
    // the unquoted comma in the price splits the cell, so quote it as a partner's sheet would
    const fixed = csv.replace('₦ 38,000', '"₦ 38,000"');
    const row = parseBulkProperties(fixed).rows[0];
    expect(row.errors).toEqual([]);
    expect(row.payload).toMatchObject({ area: 'Surulere', nightlyRate: 38000 });
  });

  it('explains what is wrong with a row instead of failing the whole file', () => {
    const csv = [
      HEADER,
      'Short,Yaba,12 Herbert Macaulay Way,45000,',
      'Good title for flat,Abuja,12 Herbert Macaulay Way,45000,',
      'Good title for flat,Yaba,12 Herbert Macaulay Way,free,',
      'Lovely home in Ikoyi,Ikoyi,3 Bourdillon Road Ikoyi,90000,https://cdn.example.com/a.jpg',
    ].join('\n');
    const { rows, fatalError } = parseBulkProperties(csv);
    expect(fatalError).toBeNull();
    expect(rows[0].errors.join(' ')).toMatch(/Title needs at least 8/);
    expect(rows[1].errors.join(' ')).toMatch(/Area "Abuja" is not one of the Lagos areas/);
    expect(rows[2].errors.join(' ')).toMatch(/Nightly rate must be a number/);
    expect(rows[3].payload).not.toBeNull();
    expect(rows[3].photoCount).toBe(1);
  });

  it('suggests the closest area', () => {
    const { rows } = parseBulkProperties(`${HEADER}\nGood title for flat,Lekki,12 Herbert Macaulay Way,45000,\n`);
    expect(rows[0].errors.join(' ')).toMatch(/Did you mean "Lekki Phase 1"/);
  });

  it('warns about photos that will not work but still creates the draft', () => {
    const csv = `${HEADER}\nGood title for flat,Yaba,12 Herbert Macaulay Way,45000,http://insecure.example.com/a.jpg|https://drive.google.com/file/d/1/view\n`;
    const row = parseBulkProperties(csv).rows[0];
    expect(row.payload).not.toBeNull();
    expect(row.warnings.join(' ')).toMatch(/must start with https/);
    expect(row.warnings.join(' ')).toMatch(/Google Drive/);
  });

  it('flags the same title and address used twice', () => {
    const line = 'Good title for flat,Yaba,12 Herbert Macaulay Way,45000,';
    const { rows } = parseBulkProperties(`${HEADER}\n${line}\n${line}\n`);
    expect(rows[0].payload).not.toBeNull();
    expect(rows[1].errors.join(' ')).toMatch(/Same title and address as row 2/);
  });

  it('rejects a file without the required columns, an empty file and an oversized file', () => {
    expect(parseBulkProperties('title,area\nx,y\n').fatalError).toMatch(/Missing: address, nightly_rate/);
    expect(parseBulkProperties('').fatalError).toMatch(/empty/);
    expect(parseBulkProperties(`${HEADER}\n`).fatalError).toMatch(/no properties/);
    const many = Array.from({ length: BULK_IMPORT_MAX_ROWS + 1 }, (_, i) => `Good title ${i},Yaba,${i} Herbert Macaulay Way,45000,`);
    expect(parseBulkProperties([HEADER, ...many].join('\n')).fatalError).toMatch(/up to 100/);
  });

  it('lists columns it will ignore', () => {
    const result = parseBulkProperties(`${HEADER},owner_phone\nGood title for flat,Yaba,12 Herbert Macaulay Way,45000,,0801\n`);
    expect(result.ignoredColumns).toEqual(['owner_phone']);
  });
});
