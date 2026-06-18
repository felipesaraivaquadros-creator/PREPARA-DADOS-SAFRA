/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as XLSX from 'xlsx';
import { RomaneioRow } from '../types';

// Normalized key helper
export function generateRowKey(
  data: string,
  no: string | number,
  nfe: string | number,
  placa: string,
  pesoLiquido: string | number
): string {
  const normData = (data || '').toString().trim().replace(/[-/]/g, '');
  const normNo = (no || '').toString().trim();
  const normNfe = (nfe || '').toString().trim();
  const normPlaca = (placa || '').toString().trim().toUpperCase().replace(/[-]/g, '');
  const normPeso = parseFloat((pesoLiquido || 0).toString().replace(/[^\d.-]/g, '')) || 0;
  return `${normData}_${normNo}_${normNfe}_${normPlaca}_${normPeso}`;
}

// Convert Excel Serial Date or Date string to local format DD/MM/YYYY
export function formatExcelDate(value: any): string {
  if (!value) return '';
  if (value instanceof Date) {
    return formatDateString(value);
  }
  // If it is an Excel serial number date
  if (typeof value === 'number' && value > 10000 && value < 60000) {
    // 25569 is 1/1/1970
    const dateObj = new Date(Math.round((value - 25569) * 86400 * 1000));
    return formatDateString(dateObj);
  }
  // If we can parse it as date
  const parsed = Date.parse(value.toString().replace(/(\d{2})\/(\d{2})\/(\d{4})/, '$3-$2-$1'));
  if (!isNaN(parsed)) {
    return formatDateString(new Date(parsed));
  }
  return value.toString().trim();
}

function formatDateString(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

// Safely parse numbers to avoid NaN
export function parseExcelNumber(value: any): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number') return value;
  // If string, replace commas (common in PT-BR) and remove currency/symbols
  const clean = value.toString().trim()
    .replace(/\./g, '') // remove thousands dots
    .replace(/,/g, '.') // replace decimals comma with dot
    .replace(/[^\d.-]/g, ''); // leave only digits, minus, and dot
  const num = parseFloat(clean);
  return isNaN(num) ? 0 : num;
}

export function parseMSImporterFile(arrayBuffer: ArrayBuffer): { originalFilename: string; rows: RomaneioRow[] } {
  const data = new Uint8Array(arrayBuffer);
  const workbook = XLSX.read(data, { type: 'array', cellDates: false });
  const firstSheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[firstSheetName];
  
  // Convert sheet to 2D array
  const rawMatrix: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });
  
  if (rawMatrix.length === 0) {
    throw new Error('A planilha está vazia');
  }

  // Find the header row
  // The user specifies A3 as initial line, but let's scan for a matching row dynamically to be hyper-resilient
  // We look for a row containing: 'Data', 'Tp', 'Nº', 'NFe', 'Placa'
  let headerRowIndex = 2; // Default to index 2 (which is 0-indexed 3rd row, A3)
  
  for (let i = 0; i < Math.min(rawMatrix.length, 12); i++) {
    const row = rawMatrix[i];
    if (!row) continue;
    // Count matches of standard headers
    const standardHeaders = ['Tp', 'Nfe', 'Nº', 'Placa', 'Arm', 'Pesol', 'Safra', 'Talhão'];
    const matches = row.filter(cell => {
      const cellText = (cell || '').toString().toLowerCase().trim();
      return standardHeaders.some(h => h.toLowerCase() === cellText);
    });
    if (matches.length >= 3) {
      headerRowIndex = i;
      break;
    }
  }

  const headerRow = rawMatrix[headerRowIndex];
  if (!headerRow) {
    throw new Error('Não foi possível localizar os cabeçalhos dos dados na planilha.');
  }

  // Create mappings of headerName -> index
  const headerIndices: { [key: string]: number } = {};
  headerRow.forEach((cell, index) => {
    if (cell !== undefined && cell !== null) {
      const name = cell.toString().trim();
      headerIndices[name] = index;
    }
  });

  // Start reading data from the row after headerRowIndex
  const resultRows: RomaneioRow[] = [];

  for (let r = headerRowIndex + 1; r < rawMatrix.length; r++) {
    const row = rawMatrix[r];
    // Check if row is empty or has a blank Nº/NFe/Data (avoid trailing blank lines)
    if (!row || row.length === 0) continue;
    
    const getVal = (headerName: string, type: 'string' | 'number' | 'date' = 'string') => {
      const idx = headerIndices[headerName];
      if (idx === undefined) return type === 'number' ? 0 : '';
      const cellVal = row[idx];
      if (type === 'number') {
        return parseExcelNumber(cellVal);
      } else if (type === 'date') {
        return formatExcelDate(cellVal);
      }
      return cellVal !== null && cellVal !== undefined ? cellVal.toString().trim() : '';
    };

    // Skip footer summaries of MS Gestor (usually labeled as "Total" or are completely empty or have no sequence numbers)
    const rawNo = getVal('Nº');
    const rawNFe = getVal('NFe');
    const rawData = getVal('Data');

    // Check if any cell in the spreadsheet row contains a summary/totalizer keyword
    const hasSummaryKeyword = row.some(cell => {
      if (cell === null || cell === undefined || cell === '') return false;
      const str = cell.toString().toLowerCase().trim();
      return str.startsWith('total') || 
             str.includes('total geral') || 
             str.includes('totalizador') || 
             str.includes('totais') ||
             str.includes('resumo') ||
             str.startsWith('quantidade') ||
             str.startsWith('média') ||
             str.startsWith('media') ||
             str.startsWith('soma') ||
             str.startsWith('qtd') ||
             str.startsWith('quant') ||
             str.includes('valor total') ||
             str.includes('registro') ||
             str.includes('relatório');
    });

    if (hasSummaryKeyword) {
      continue; // Skip aggregate summary/totals/totalizer/header-summary lines
    }

    if (!rawNo && !rawNFe && !rawData) {
      continue; // Skip blank lines at end
    }
    if (rawData.toLowerCase().includes('total') || rawNo.toString().toLowerCase().includes('total')) {
      continue; // Skip aggregate summary lines
    }

    // Direct Mapping:
    const rowDataVal = getVal('Data', 'date');
    const rawTp = getVal('Tp');
    const rawNfeVal = getVal('NFe');
    const rawPlaca = getVal('Placa');
    const rawArm = getVal('Arm');
    const rawSafra = getVal('Safra');
    const rawTalhao = getVal('Talhão');
    const rawPesoL = getVal('Pesol', 'number') as number;
    const rawUmid = getVal('Umid', 'number') as number;
    const rawImpu = getVal('Impu', 'number') as number;
    const rawArdi = getVal('Ardi', 'number') as number;
    const rawAvari = getVal('Avari', 'number') as number;
    const rawVerdes = getVal('Verdes', 'number') as number; // "Verdes" maps to "Contaminantes"
    const rawQuebr = getVal('Quebr', 'number') as number;
    const rawEntrada = getVal('Entrada', 'number') as number; // "Entrada" maps to "Peso Bruto"

    // Compute sacs (division by 60)
    const sacasBruto = rawEntrada > 0 ? parseFloat((rawEntrada / 60).toFixed(2)) : 0;
    const sacasLiquida = rawPesoL > 0 ? parseFloat((rawPesoL / 60).toFixed(2)) : 0;

    const rowKey = generateRowKey(rowDataVal, rawNo, rawNfeVal, rawPlaca, rawPesoL);

    const processedRow: RomaneioRow = {
      _key: rowKey,
      _status: 'new', // Default status, we will compare against history outside

      // Output Columns (mapped or calculated)
      Data: rowDataVal,
      'Tipo NF': rawTp,
      Nº: rawNo,
      NFe: rawNfeVal,
      Emitente: '', // default empty
      Destinatário: '', // autofilled via mappings on load
      Placa: rawPlaca,
      Motorista: '', // autofilled via mappings on load
      'Cidade de Entrega': '', // autofilled via mappings on load
      Armazem: rawArm,
      Contrato: '', // default empty
      ncontrato: '', // autofilled via mappings on load
      'Venc.': '', // default empty
      Safra: rawSafra,
      Fazenda: '', // autofilled via mappings on load
      Talhão: rawTalhao,
      'Peso Bruto': rawEntrada,
      Umid: rawUmid,
      Impu: rawImpu,
      Ardi: rawArdi,
      Avari: rawAvari,
      Contaminantes: rawVerdes, // "Verdes" → "Contaminantes"
      Quebr: rawQuebr,
      'Peso Liquido': rawPesoL,
      'Sacas Bruto': sacasBruto,
      'Sacas Liquida': sacasLiquida,
      precofrete: '', // autofilled via mappings on load
    };

    resultRows.push(processedRow);
  }

  // Check if any row has a net weight parsed > 100,000 (e.g. 3,600,000 for 36 tonnes).
  // A standard truck net load is never over 50,000 kg, so anything above 100,000 is 100% scaled with 2 extra zeros (cents format).
  const hasExtraZeros = resultRows.some(row => {
    const pl = typeof row['Peso Liquido'] === 'number' ? row['Peso Liquido'] : parseFloat(row['Peso Liquido'].toString()) || 0;
    return pl > 100000;
  });

  if (hasExtraZeros) {
    resultRows.forEach(row => {
      const pl = typeof row['Peso Liquido'] === 'number' ? row['Peso Liquido'] : parseFloat(row['Peso Liquido'].toString()) || 0;
      const pb = typeof row['Peso Bruto'] === 'number' ? row['Peso Bruto'] : parseFloat(row['Peso Bruto'].toString()) || 0;
      
      row['Peso Liquido'] = Math.round(pl / 100);
      row['Peso Bruto'] = Math.round(pb / 100);
      
      row['Sacas Bruto'] = parseFloat((row['Peso Bruto'] / 60).toFixed(2));
      row['Sacas Liquida'] = parseFloat((row['Peso Liquido'] / 60).toFixed(2));

      // Regenerate correct key matching the standard weight representation
      row._key = generateRowKey(row.Data, row.Nº, row.NFe, row.Placa, row['Peso Liquido']);
    });
  }

  return { originalFilename: firstSheetName, rows: resultRows };
}
