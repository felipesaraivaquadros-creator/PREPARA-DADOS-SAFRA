/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { RomaneioRow, HistoryRegistry, AutoCompleteRules } from '../types';
import { generateRowKey } from './excelParser';

const LOCAL_STORAGE_HISTORY_KEY = 'safra_history_registry';
const LOCAL_STORAGE_RULES_KEY = 'safra_autocomplete_rules';

// Initial structure for general autocomplete memory
const INITIAL_RULES: AutoCompleteRules = {
  motoristas: {},
  destinatarios: {},
  cidadesEntrega: {},
  fazendas: {},
  ncontratos: {},
  precosFrete: {},
};

// Retrieve historical rows registry
export function loadHistoryRegistry(): HistoryRegistry {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_HISTORY_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    console.error('Error loading history registry:', e);
    return {};
  }
}

// Save historical rows registry
export function saveHistoryRegistry(registry: HistoryRegistry): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_HISTORY_KEY, JSON.stringify(registry));
  } catch (e) {
    console.error('Error saving history registry:', e);
  }
}

// Retrieve learned autocomplete dictionaries
export function loadAutoCompleteRules(): AutoCompleteRules {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_RULES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        motoristas: parsed.motoristas || {},
        destinatarios: parsed.destinatarios || {},
        cidadesEntrega: parsed.cidadesEntrega || {},
        fazendas: parsed.fazendas || {},
        ncontratos: parsed.ncontratos || {},
        precosFrete: parsed.precosFrete || {},
      };
    }
  } catch (e) {
    console.error('Error loading autocomplete rules:', e);
  }
  return INITIAL_RULES;
}

// Save autocomplete dictionaries
export function saveAutoCompleteRules(rules: AutoCompleteRules): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_RULES_KEY, JSON.stringify(rules));
  } catch (e) {
    console.error('Error saving autocomplete rules:', e);
  }
}

/**
 * Match incoming imported rows with the local historical records and general rules.
 * Highlights new, modified, already treated, and duplicates.
 */
export function processAndAlignRows(
  incomingRows: RomaneioRow[],
  historyRegistry: HistoryRegistry,
  rules: AutoCompleteRules
): RomaneioRow[] {
  // First, look for internal duplicates inside the incoming file itself
  const seenKeys = new Set<string>();
  const duplicateKeysInFile = new Set<string>();

  incomingRows.forEach(row => {
    if (seenKeys.has(row._key)) {
      duplicateKeysInFile.add(row._key);
    } else {
      seenKeys.add(row._key);
    }
  });

  // Map each row of the file
  return incomingRows.map((row, index) => {
    const aligned = { ...row };

    // 1. Check if we already have an EXACT match in our historical database
    const exactHistoryMatch = historyRegistry[aligned._key];

    // Check if we have a partial match (same Nº and NFe) to detect "Registro Alterado"
    let partialHistoryMatch: any = null;
    let originalHistoryKey: string | null = null;
    
    if (!exactHistoryMatch) {
      // Look for any row in history with the same Nº and NFe
      for (const histKey in historyRegistry) {
        const histItem = historyRegistry[histKey];
        if (histItem.Nº === aligned.Nº && histItem.NFe === aligned.NFe) {
          partialHistoryMatch = histItem;
          originalHistoryKey = histKey;
          break;
        }
      }
    }

    // Set _originalValues container
    aligned._originalValues = {
      Data: aligned.Data,
      'Tipo NF': aligned['Tipo NF'],
      Nº: aligned.Nº,
      NFe: aligned.NFe,
      Placa: aligned.Placa,
      Armazem: aligned.Armazem,
      Safra: aligned.Safra,
      Talhão: aligned.Talhão,
      'Peso Bruto': aligned['Peso Bruto'],
      'Peso Liquido': aligned['Peso Liquido'],
      Umid: aligned.Umid,
      Impu: aligned.Impu,
      Ardi: aligned.Ardi,
      Avari: aligned.Avari,
      Contaminantes: aligned.Contaminantes,
      Quebr: aligned.Quebr,
    };

    if (duplicateKeysInFile.has(aligned._key)) {
      // 2. File interior duplicates
      aligned._status = 'duplicate';
    } else if (exactHistoryMatch) {
      // 3. Already processed previously
      aligned._status = 'treated';
      
      // Copy over saved treated fields so the user doesn't have to fill them again
      aligned.Emitente = exactHistoryMatch.Emitente || '';
      aligned.Destinatário = exactHistoryMatch.Destinatário || '';
      aligned.Motorista = exactHistoryMatch.Motorista || '';
      aligned['Cidade de Entrega'] = exactHistoryMatch['Cidade de Entrega'] || '';
      aligned.Contrato = exactHistoryMatch.Contrato || '';
      aligned.ncontrato = exactHistoryMatch.ncontrato || '';
      aligned['Venc.'] = exactHistoryMatch['Venc.'] || '';
      aligned.Fazenda = exactHistoryMatch.Fazenda || '';
      aligned.precofrete = exactHistoryMatch.precofrete || '';
    } else if (partialHistoryMatch) {
      // 4. Match in Nº and NFe but some metadata changed (Peso Liquido, Placa, etc.) -> "Registro alterado: destacar e pedir ação"
      aligned._status = 'modified';
      
      // We still map previously treated details to aid the user
      aligned.Emitente = partialHistoryMatch.Emitente || '';
      aligned.Destinatário = partialHistoryMatch.Destinatário || '';
      aligned.Motorista = partialHistoryMatch.Motorista || '';
      aligned['Cidade de Entrega'] = partialHistoryMatch['Cidade de Entrega'] || '';
      aligned.Contrato = partialHistoryMatch.Contrato || '';
      aligned.ncontrato = partialHistoryMatch.ncontrato || '';
      aligned['Venc.'] = partialHistoryMatch['Venc.'] || '';
      aligned.Fazenda = partialHistoryMatch.Fazenda || '';
      aligned.precofrete = partialHistoryMatch.precofrete || '';

      // Set some properties indicating what changed from history
      aligned._originalValues = {
        ...aligned._originalValues,
        _isModifiedFromHistory: true,
        _historyKey: originalHistoryKey,
        _historicalData: { ...partialHistoryMatch },
      };
    } else {
      // 5. This is an entirely new record ('new')
      aligned._status = 'new';
    }

    // Apply general autocomplete rules (only for fields the user didn't already have filled by history or manual)
    applyAutocompleteLookups(aligned, rules);

    return aligned;
  });
}

/**
 * Apply general learned memory completions where cells are empty.
 */
export function applyAutocompleteLookups(row: RomaneioRow, rules: AutoCompleteRules): void {
  // Placa -> Motorista
  if (!row.Motorista && row.Placa) {
    const normPlaca = row.Placa.toUpperCase().trim();
    if (rules.motoristas[normPlaca]) {
      row.Motorista = rules.motoristas[normPlaca];
    }
  }

  // Armazem -> Destinatário & Cidade de Entrega
  if (row.Armazem) {
    const normArm = row.Armazem.trim();
    if (!row.Destinatário && rules.destinatarios[normArm]) {
      row.Destinatário = rules.destinatarios[normArm];
    }
    if (!row['Cidade de Entrega'] && rules.cidadesEntrega[normArm]) {
      row['Cidade de Entrega'] = rules.cidadesEntrega[normArm];
    }
  }

  // Talhão + Safra -> Fazenda
  if (!row.Fazenda && row.Talhão && row.Safra) {
    const tsKey = `${row.Talhão.trim()}|${row.Safra.trim()}`;
    if (rules.fazendas[tsKey]) {
      row.Fazenda = rules.fazendas[tsKey];
    }
  }

  // Contrato -> ncontrato & precofrete
  if (row.Contrato) {
    const normContrato = row.Contrato.trim();
    if (!row.ncontrato && rules.ncontratos[normContrato]) {
      row.ncontrato = rules.ncontratos[normContrato];
    }
    if (!row.precofrete && rules.precosFrete[normContrato] !== undefined) {
      row.precofrete = rules.precosFrete[normContrato];
    }
  }
}

/**
 * Learn and write new general autocomplete associations triggered by a manual edit
 */
export function learnNewRuleFromEdit(
  columnName: string,
  row: RomaneioRow,
  newValue: any,
  currentRules: AutoCompleteRules
): AutoCompleteRules {
  const updatedRules = {
    motoristas: { ...currentRules.motoristas },
    destinatarios: { ...currentRules.destinatarios },
    cidadesEntrega: { ...currentRules.cidadesEntrega },
    fazendas: { ...currentRules.fazendas },
    ncontratos: { ...currentRules.ncontratos },
    precosFrete: { ...currentRules.precosFrete },
  };

  let changed = false;

  // 1. Placa -> Motorista
  if (columnName === 'Motorista' && row.Placa) {
    const k = row.Placa.toUpperCase().trim();
    const v = (newValue || '').toString().trim();
    if (k && v && updatedRules.motoristas[k] !== v) {
      updatedRules.motoristas[k] = v;
      changed = true;
    }
  }

  // 2. Armazem -> Destinatário
  if (columnName === 'Destinatário' && row.Armazem) {
    const k = row.Armazem.trim();
    const v = (newValue || '').toString().trim();
    if (k && v && updatedRules.destinatarios[k] !== v) {
      updatedRules.destinatarios[k] = v;
      changed = true;
    }
  }

  // 3. Armazem -> Cidade de Entrega
  if (columnName === 'Cidade de Entrega' && row.Armazem) {
    const k = row.Armazem.trim();
    const v = (newValue || '').toString().trim();
    if (k && v && updatedRules.cidadesEntrega[k] !== v) {
      updatedRules.cidadesEntrega[k] = v;
      changed = true;
    }
  }

  // 4. Talhão + Safra -> Fazenda
  if (columnName === 'Fazenda' && row.Talhão && row.Safra) {
    const k = `${row.Talhão.trim()}|${row.Safra.trim()}`;
    const v = (newValue || '').toString().trim();
    if (row.Talhão && row.Safra && v && updatedRules.fazendas[k] !== v) {
      updatedRules.fazendas[k] = v;
      changed = true;
    }
  }

  // 5. Contrato -> ncontrato
  if (columnName === 'ncontrato' && row.Contrato) {
    const k = row.Contrato.trim();
    const v = (newValue || '').toString().trim();
    if (k && v && updatedRules.ncontratos[k] !== v) {
      updatedRules.ncontratos[k] = v;
      changed = true;
    }
  }

  // 6. Contrato -> precofrete
  if (columnName === 'precofrete' && row.Contrato) {
    const k = row.Contrato.trim();
    const v = (newValue || '').toString().trim();
    if (k && v && updatedRules.precosFrete[k] !== v) {
      updatedRules.precosFrete[k] = v;
      changed = true;
    }
  }

  if (changed) {
    saveAutoCompleteRules(updatedRules);
  }

  return updatedRules;
}

/**
 * Persist processed rows into the history registry so they became "treated" next time.
 */
export function commitRowsToHistory(rows: RomaneioRow[], currentRegistry: HistoryRegistry): HistoryRegistry {
  const updatedRegistry = { ...currentRegistry };
  const nowStr = new Date().toISOString();

  rows.forEach(row => {
    // Only save key components plus all treated values
    updatedRegistry[row._key] = {
      Data: row.Data,
      'Tipo NF': row['Tipo NF'],
      Nº: row.Nº,
      NFe: row.NFe,
      Emitente: row.Emitente || '',
      Destinatário: row.Destinatário || '',
      Placa: row.Placa,
      Motorista: row.Motorista || '',
      'Cidade de Entrega': row['Cidade de Entrega'] || '',
      Armazem: row.Armazem,
      Contrato: row.Contrato || '',
      ncontrato: row.ncontrato || '',
      'Venc.': row['Venc.'] || '',
      Safra: row.Safra,
      Fazenda: row.Fazenda || '',
      Talhão: row.Talhão,
      'Peso Bruto': typeof row['Peso Bruto'] === 'number' ? row['Peso Bruto'] : parseFloat(row['Peso Bruto'].toString()) || 0,
      Umid: typeof row.Umid === 'number' ? row.Umid : parseFloat(row.Umid.toString()) || 0,
      Impu: typeof row.Impu === 'number' ? row.Impu : parseFloat(row.Impu.toString()) || 0,
      Ardi: typeof row.Ardi === 'number' ? row.Ardi : parseFloat(row.Ardi.toString()) || 0,
      Avari: typeof row.Avari === 'number' ? row.Avari : parseFloat(row.Avari.toString()) || 0,
      Contaminantes: typeof row.Contaminantes === 'number' ? row.Contaminantes : parseFloat(row.Contaminantes.toString()) || 0,
      Quebr: typeof row.Quebr === 'number' ? row.Quebr : parseFloat(row.Quebr.toString()) || 0,
      'Peso Liquido': typeof row['Peso Liquido'] === 'number' ? row['Peso Liquido'] : parseFloat(row['Peso Liquido'].toString()) || 0,
      'Sacas Bruto': typeof row['Sacas Bruto'] === 'number' ? row['Sacas Bruto'] : parseFloat(row['Sacas Bruto'].toString()) || 0,
      'Sacas Liquida': typeof row['Sacas Liquida'] === 'number' ? row['Sacas Liquida'] : parseFloat(row['Sacas Liquida'].toString()) || 0,
      precofrete: row.precofrete || '',
      updatedAt: nowStr,
    };
  });

  saveHistoryRegistry(updatedRegistry);
  return updatedRegistry;
}
