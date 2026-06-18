/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface RomaneioRow {
  // Unique internal key: Date + Nº + NFe + Placa + Peso Liquido
  _key: string;
  // State metadata
  _status: 'new' | 'modified' | 'treated' | 'duplicate';
  _originalValues?: Record<string, any>; // Values in the file before user edits
  _isEditing?: boolean;

  // Output Columns
  Data: string;
  'Tipo NF': string;
  Nº: string;
  NFe: string;
  Emitente: string;
  Destinatário: string;
  Placa: string;
  Motorista: string;
  'Cidade de Entrega': string;
  Armazem: string;
  Contrato: string;
  ncontrato: string;
  'Venc.': string;
  Safra: string;
  Fazenda: string;
  Talhão: string;
  'Peso Bruto': number | string;
  Umid: number | string;
  Impu: number | string;
  Ardi: number | string;
  Avari: number | string;
  Contaminantes: number | string; // maps from 'Verdes'
  Quebr: number | string;
  'Peso Liquido': number | string;
  'Sacas Bruto': number | string;
  'Sacas Liquida': number | string;
  precofrete: number | string;

  // Extra metadata
  _hasManualOverride?: Record<string, boolean>; // Tracks columns manually edited
}

// Columns that are officially exported in A1 order (exact order requested)
export const EXPORT_COLUMNS = [
  'Data',
  'Tipo NF',
  'Nº',
  'NFe',
  'Emitente',
  'Destinatário',
  'Placa',
  'Motorista',
  'Cidade de Entrega',
  'Armazem',
  'Contrato',
  'ncontrato',
  'Venc.',
  'Safra',
  'Fazenda',
  'Talhão',
  'Peso Bruto',
  'Umid',
  'Impu',
  'Ardi',
  'Avari',
  'Contaminantes',
  'Quebr',
  'Peso Liquido',
  'Sacas Bruto',
  'Sacas Liquida',
  'precofrete'
] as const;

export type ExportColumnName = typeof EXPORT_COLUMNS[number];

// Saved historical identifications (LocalStorage database)
export interface HistoryRegistry {
  // Key: Data + Nº + NFe + Placa + Peso Liquido
  [key: string]: {
    // Exact values of this historical row (used to keep manual edits)
    Data: string;
    'Tipo NF': string;
    Nº: string;
    NFe: string;
    Emitente: string;
    Destinatário: string;
    Placa: string;
    Motorista: string;
    'Cidade de Entrega': string;
    Armazem: string;
    Contrato: string;
    ncontrato: string;
    'Venc.': string;
    Safra: string;
    Fazenda: string;
    Talhão: string;
    'Peso Bruto': number;
    Umid: number;
    Impu: number;
    Ardi: number;
    Avari: number;
    Contaminantes: number;
    Quebr: number;
    'Peso Liquido': number;
    'Sacas Bruto': number;
    'Sacas Liquida': number;
    precofrete: number | string;
    
    // Audit metadata
    updatedAt: string;
  };
}

// Memory tables for completions (Placa -> Motorista etc.)
export interface AutoCompleteRules {
  motoristas: { [placa: string]: string };           // Placa -> Motorista
  destinatarios: { [armazem: string]: string };       // Armazem -> Destinatário
  cidadesEntrega: { [armazem: string]: string };      // Armazem -> Cidade de Entrega
  fazendas: { [talhaoSafra: string]: string };        // "Talhão|Safra" -> Fazenda
  ncontratos: { [contrato: string]: string };         // Contrato -> ncontrato
  precosFrete: { [contrato: string]: string | number }; // Contrato -> precofrete
}

// Workspace History State for Undo/Redo
export interface UndoRedoState {
  rows: RomaneioRow[];
}
