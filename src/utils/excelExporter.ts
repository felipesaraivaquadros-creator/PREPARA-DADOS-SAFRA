/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as XLSX from 'xlsx';
import { RomaneioRow, EXPORT_COLUMNS } from '../types';

export function exportToSafraExcel(rows: RomaneioRow[]): void {
  // 1. Prepare data in order of output headers
  // The columns to be exported must be EXPORT_COLUMNS exactly
  const dataToExport = rows.map(row => {
    const formattedObj: Record<string, any> = {};
    EXPORT_COLUMNS.forEach(col => {
      const val = row[col];
      // Keep number types as numbers, dates/strings as strings
      if (typeof val === 'number') {
        formattedObj[col] = val;
      } else if (val === null || val === undefined) {
        formattedObj[col] = '';
      } else {
        formattedObj[col] = val.toString();
      }
    });
    return formattedObj;
  });

  // Create worksheet from json
  const worksheet = XLSX.utils.json_to_sheet(dataToExport, {
    header: [...EXPORT_COLUMNS],
    skipHeader: false,
  });

  // 2. Autofit columns width
  const colsWidths = EXPORT_COLUMNS.map(col => {
    let maxLen = col.length;
    rows.forEach(row => {
      const val = row[col];
      if (val !== undefined && val !== null) {
        const len = val.toString().length;
        if (len > maxLen) {
          maxLen = len;
        }
      }
    });
    // Add safety padding, minimum size 10, max size 35
    return { wch: Math.min(Math.max(maxLen + 3, 10), 35) };
  });
  worksheet['!cols'] = colsWidths;

  // 3. Enable Auto-filter
  const totalRows = dataToExport.length + 1; // including header
  const totalColsChar = XLSX.utils.encode_col(EXPORT_COLUMNS.length - 1);
  worksheet['!autofilter'] = { ref: `A1:${totalColsChar}${totalRows}` };

  // 4. Freeze first row (row 1)
  worksheet['!views'] = [
    {
      state: 'frozen',
      ySplit: 1,         // split after row 1
      xSplit: 0,
      topLeftCell: 'A2', // top left cell in bottom-right pane
      activePane: 'bottomLeft',
    }
  ];

  // 5. Create workbook and add sheet
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'ROMANEIOS_MILHO');

  // 6. Generate filename: BASE_MILHO_AAAAMMDD_HHMM.xlsx
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const filename = `BASE_MILHO_${year}${month}${day}_${hours}${minutes}.xlsx`;

  // 7. Download workbook in browser
  XLSX.writeFile(workbook, filename);
}
