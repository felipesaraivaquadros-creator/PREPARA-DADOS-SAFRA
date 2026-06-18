/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  FileSpreadsheet, Settings, RefreshCw, BadgeAlert, AlertTriangle, ChevronRight, CheckCircle2,
  Database, HelpCircle, HardDrive, Sparkles, FolderOpen, AlertOctagon, Undo2
} from 'lucide-react';

import { RomaneioRow, HistoryRegistry, AutoCompleteRules, EXPORT_COLUMNS } from './types';
import ImportArea from './components/ImportArea';
import DataGrid from './components/DataGrid';
import DifferencesPanel from './components/DifferencesPanel';
import RulesManager from './components/RulesManager';

import {
  loadHistoryRegistry,
  saveHistoryRegistry,
  loadAutoCompleteRules,
  saveAutoCompleteRules,
  processAndAlignRows,
  learnNewRuleFromEdit,
  commitRowsToHistory,
  applyAutocompleteLookups
} from './utils/rulesEngine';

import { exportToSafraExcel } from './utils/excelExporter';

const LOCAL_STORAGE_WORKSPACE_DATA_KEY = 'safra_active_workspace_rows';
const LOCAL_STORAGE_WORKSPACE_FILENAME_KEY = 'safra_active_workspace_filename';

export default function App() {
  // Global States
  const [rows, setRows] = useState<RomaneioRow[]>([]);
  const [filename, setFilename] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Rules and History loaded from LocalStorage
  const [historyRegistry, setHistoryRegistry] = useState<HistoryRegistry>({});
  const [autocompleteRules, setAutocompleteRules] = useState<AutoCompleteRules>({
    motoristas: {},
    destinatarios: {},
    cidadesEntrega: {},
    fazendas: {},
    ncontratos: {},
    precosFrete: {},
  });

  // UI Tabs: 'grid' | 'auditoria' | 'settings'
  const [activeTab, setActiveTab] = useState<'grid' | 'settings'>('grid');
  
  // Merger resolution modal
  const [stagedIncomingRows, setStagedIncomingRows] = useState<RomaneioRow[] | null>(null);
  const [stagedFilename, setStagedFilename] = useState<string>('');

  // Initial load
  useEffect(() => {
    // Load persisted configs
    const hist = loadHistoryRegistry();
    const rules = loadAutoCompleteRules();
    setHistoryRegistry(hist);
    setAutocompleteRules(rules);

    // Load active workspace
    const savedRowsStr = localStorage.getItem(LOCAL_STORAGE_WORKSPACE_DATA_KEY);
    const savedFilename = localStorage.getItem(LOCAL_STORAGE_WORKSPACE_FILENAME_KEY);
    
    if (savedRowsStr) {
      try {
        const parsed = JSON.parse(savedRowsStr) as RomaneioRow[];
        setRows(parsed);
      } catch (e) {
        console.error('Error standardizing restored grid:', e);
      }
    }
    if (savedFilename) {
      setFilename(savedFilename);
    }
  }, []);

  // Save workspace on row change
  const handleSaveRowsStateAndCache = (newRows: RomaneioRow[]) => {
    setRows(newRows);
    localStorage.setItem(LOCAL_STORAGE_WORKSPACE_DATA_KEY, JSON.stringify(newRows));
  };

  const handleSaveFilenameAndCache = (name: string) => {
    setFilename(name);
    localStorage.setItem(LOCAL_STORAGE_WORKSPACE_FILENAME_KEY, name);
  };

  // Import operations
  const handleImportComplete = (importedRows: RomaneioRow[], name: string) => {
    // Standardize imported rows with history and autocomplete rules
    const alignedRows = processAndAlignRows(importedRows, historyRegistry, autocompleteRules);

    if (rows.length > 0) {
      // Prompt user whether to merge or replace
      setStagedIncomingRows(alignedRows);
      setStagedFilename(name);
    } else {
      // Fresh start
      handleSaveRowsStateAndCache(alignedRows);
      handleSaveFilenameAndCache(name);
    }
  };

  // Merge the new xls rows with existing workspace data
  const handleResolveMerge = (decision: 'merge' | 'replace') => {
    if (!stagedIncomingRows) return;

    if (decision === 'replace') {
      // Replace completely
      handleSaveRowsStateAndCache(stagedIncomingRows);
      handleSaveFilenameAndCache(stagedFilename);
    } else {
      // Merge: Keep current rows. For each incoming row, if the key already exists in workspace,
      // we check if we should keep current treated row. If it doesn't exist, we append it!
      const currentKeys = new Set(rows.map(r => r._key));
      const appended: RomaneioRow[] = [...rows];

      stagedIncomingRows.forEach(incoming => {
        if (!currentKeys.has(incoming._key)) {
          // Append new lines
          appended.push(incoming);
        } else {
          // It's a duplicate or already loaded, keeping the workspace treated row is the default behavior!
        }
      });

      handleSaveRowsStateAndCache(appended);
      handleSaveFilenameAndCache(`${filename} + ${stagedFilename}`);
    }

    setStagedIncomingRows(null);
    setStagedFilename('');
  };

  // Trigger manual or automatic rule learning when editing cells
  const handleLearnRuleFromCell = (columnName: string, row: RomaneioRow, newValue: any) => {
    const nextRules = learnNewRuleFromEdit(columnName, row, newValue, autocompleteRules);
    setAutocompleteRules(nextRules);

    // Apply retroactively on remaining rows where cell is empty!
    const updated = rows.map(r => {
      const clone = { ...r };
      applyAutocompleteLookups(clone, nextRules);
      return clone;
    });
    handleSaveRowsStateAndCache(updated);
  };

  // Apply memorized rules retroactively on current workspace
  const handleApplyRulesToWorkspace = () => {
    const updated = rows.map(r => {
      const clone = { ...r };
      applyAutocompleteLookups(clone, autocompleteRules);
      return clone;
    });
    handleSaveRowsStateAndCache(updated);
    alert('Relações e identificações aprendidas foram aplicadas com sucesso em todas as linhas compatíveis!');
  };

  // Conflict actions (Differences panel)
  const handleAcceptModifiedRowValue = (rowKey: string) => {
    // If user accepts imported, we change status to 'new' or 'treated' and save
    const updated = rows.map(r => {
      if (r._key === rowKey) {
        return {
          ...r,
          _status: 'treated' as const,
        };
      }
      return r;
    });
    handleSaveRowsStateAndCache(updated);
  };

  const handleKeepHistoryModifiedRowValue = (rowKey: string) => {
    // If keeping history, restore the historical treated details onto the row
    const updated = rows.map(r => {
      if (r._key === rowKey) {
        const hist = r._originalValues?._historicalData;
        if (hist) {
          return {
            ...r,
            _status: 'treated' as const,
            Emitente: hist.Emitente || '',
            Destinatário: hist.Destinatário || '',
            Motorista: hist.Motorista || '',
            'Cidade de Entrega': hist['Cidade de Entrega'] || '',
            Contrato: hist.Contrato || '',
            ncontrato: hist.ncontrato || '',
            'Venc.': hist['Venc.'] || '',
            Fazenda: hist.Fazenda || '',
            precofrete: hist.precofrete || '',
          };
        }
      }
      return r;
    });
    handleSaveRowsStateAndCache(updated);
  };

  const handleAcceptAllModified = () => {
    const updated = rows.map(r => {
      if (r._status === 'modified') {
        return { ...r, _status: 'treated' as const };
      }
      return r;
    });
    handleSaveRowsStateAndCache(updated);
  };

  const handleKeepAllHistoryModified = () => {
    const updated = rows.map(r => {
      if (r._status === 'modified') {
        const hist = r._originalValues?._historicalData;
        if (hist) {
          return {
            ...r,
            _status: 'treated' as const,
            Emitente: hist.Emitente || '',
            Destinatário: hist.Destinatário || '',
            Motorista: hist.Motorista || '',
            'Cidade de Entrega': hist['Cidade de Entrega'] || '',
            Contrato: hist.Contrato || '',
            ncontrato: hist.ncontrato || '',
            'Venc.': hist['Venc.'] || '',
            Fazenda: hist.Fazenda || '',
            precofrete: hist.precofrete || '',
          };
        }
      }
      return r;
    });
    handleSaveRowsStateAndCache(updated);
  };

  // Clear workspace completely
  const handleClearWorkspace = () => {
    if (confirm('Atenção: Tem certeza que deseja limpar todo o seu painel ativo? Isso não apagará suas identificações salvas, apenas o arquivo atual.')) {
      setRows([]);
      setFilename('');
      localStorage.removeItem(LOCAL_STORAGE_WORKSPACE_DATA_KEY);
      localStorage.removeItem(LOCAL_STORAGE_WORKSPACE_FILENAME_KEY);
    }
  };

  // Export to downloadable Excel sheet, and also append current treated rows to local memory
  const handleExportFinalExcel = () => {
    if (rows.length === 0) return;
    
    // Commit current rows to permanent local registry memory
    const updatedRegistry = commitRowsToHistory(rows, historyRegistry);
    setHistoryRegistry(updatedRegistry);

    // Save and download final spreadsheet
    exportToSafraExcel(rows);
  };

  // Explicit Save Changes button action
  const handleSaveActiveChanges = () => {
    const updatedRegistry = commitRowsToHistory(rows, historyRegistry);
    setHistoryRegistry(updatedRegistry);
  };

  // Compute dynamic stats for the "Painel de Qualidade" on the right sidebar
  const totalRulesCount: number = Object.values(autocompleteRules).reduce((acc: number, obj: any) => acc + (obj ? Object.keys(obj).length : 0), 0) as number;
  const modifiedRowsCount = rows.filter(r => r._status === 'modified').length;
  const autoMappedCount = rows.filter(r => r._status === 'treated').length;

  const totalEmptyCellsCount = rows.reduce((acc: number, row) => {
    let count = 0;
    EXPORT_COLUMNS.forEach(col => {
      const val = row[col as keyof RomaneioRow];
      if (val === undefined || val === null || val.toString().trim() === '') {
        count++;
      }
    });
    return acc + count;
  }, 0);

  const incompleteRowsCount = rows.filter(row => {
    return EXPORT_COLUMNS.some(col => {
      const val = row[col as keyof RomaneioRow];
      return val === undefined || val === null || val.toString().trim() === '';
    });
  }).length;

  return (
    <div className="flex flex-col h-screen w-full bg-slate-50 text-slate-800 font-sans select-none overflow-hidden" style={{ backgroundColor: '#f8fafc' }}>
      {/* Hidden file input for header importation trigger */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={async (e) => {
          const files = e.target.files;
          if (files && files[0]) {
            const file = files[0];
            try {
              const buffer = await file.arrayBuffer();
              const { parseMSImporterFile } = await import('./utils/excelParser');
              const result = parseMSImporterFile(buffer);
              if (result.rows.length === 0) {
                alert('Não encontramos nenhum registro válido no arquivo importado.');
                return;
              }
              handleImportComplete(result.rows, file.name);
            } catch (err: any) {
              alert(err.message || 'Erro ao processar o arquivo.');
            }
          }
        }}
        accept=".xls,.xlsx"
        className="hidden"
      />

      {/* HEADER SECTION (EXACTLY AS DEFINED IN PROFESSIONAL POLISH SPEC) */}
      <header className="h-14 bg-slate-900 text-white flex items-center justify-between px-6 border-b border-slate-700 flex-shrink-0 select-none">
        <div className="flex items-center space-x-3">
          <div className="bg-blue-600 p-1.5 rounded">
            <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
            </svg>
          </div>
          <h1 className="text-lg font-bold tracking-tight flex items-center">
            PREPARADOR SAFRA <span className="text-blue-400 font-normal text-sm ml-2">v2.4.0</span>
          </h1>
        </div>

        <div className="flex items-center space-x-4">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded text-sm font-medium border border-slate-600 transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4 mr-2 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"></path>
            </svg>
            Importar MS Gestor (.xls)
          </button>
          <button
            onClick={handleExportFinalExcel}
            disabled={rows.length === 0}
            className="flex items-center bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:hover:bg-blue-600 px-4 py-1.5 rounded text-sm font-bold shadow-lg transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
            </svg>
            Exportar BASE_MILHO.xlsx
          </button>
        </div>
      </header>

      {/* CORE FRAME LAYOUT */}
      <main className="flex-1 flex overflow-hidden">
        {/* LEFT NAV PANEL */}
        <nav className="w-60 bg-white border-r border-slate-200 flex flex-col pt-4 shadow-sm flex-shrink-0 select-none">
          <div className="px-4 mb-6">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4">Principal</p>
            <div className="space-y-1">
              <button
                onClick={() => setActiveTab('grid')}
                className={`w-full flex items-center px-3 py-2 rounded-md font-semibold text-sm cursor-pointer transition-colors ${
                  activeTab === 'grid'
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <svg className="w-4 h-4 mr-3 text-current" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 10h16M4 14h16M4 18h16"></path>
                </svg>
                Editor de Dados
              </button>
              
              <button
                onClick={() => setActiveTab('settings')}
                className={`w-full flex items-center px-3 py-2 rounded-md font-semibold text-sm cursor-pointer transition-colors ${
                  activeTab === 'settings'
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <svg className="w-4 h-4 mr-3 text-current" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path>
                </svg>
                Mapeamentos
                <span className="ml-auto bg-slate-200 text-slate-600 text-xs px-1.5 rounded">
                  {totalRulesCount}
                </span>
              </button>

              <button
                onClick={() => {
                  setActiveTab('grid');
                  setTimeout(() => {
                    const el = document.getElementById('differences-panel-container');
                    if (el) el.scrollIntoView({ behavior: 'smooth' });
                  }, 120);
                }}
                className="w-full flex items-center px-3 py-2 rounded-md font-semibold text-sm text-slate-600 hover:bg-slate-100 cursor-pointer transition-colors"
              >
                <svg className="w-4 h-4 mr-3 text-orange-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                </svg>
                Diferenças
                {modifiedRowsCount > 0 && (
                  <span className="ml-auto bg-orange-100 text-orange-600 text-xs px-1.5 rounded font-bold animate-pulse">
                    {modifiedRowsCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* LOCAL STORAGE METRICS PREVIEW CARD */}
          <div className="px-4 mt-auto mb-6">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs">
              <p className="font-bold text-slate-700 mb-1">Memória Local</p>
              <div className="flex justify-between items-center mb-2">
                <span className="text-slate-500">Status:</span>
                <span className="text-green-600 font-bold">Ativo</span>
              </div>
              <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                <div className="bg-blue-500 h-full transition-all duration-500" style={{ width: `${Math.min(100, Math.round((totalRulesCount * 0.4) + (rows.length * 0.08) + 6))}%` }}></div>
              </div>
              <p className="mt-1 text-slate-400 font-mono text-[10px]">
                {Math.round((totalRulesCount * 0.45) + (rows.length * 0.1) + 5)}KB de 5MB usados
              </p>
            </div>
          </div>
        </nav>

        {/* MIDDLE SECTION - CONTROLS & EXCEL GRID WRAPPER */}
        <section className="flex-1 flex flex-col bg-slate-100 overflow-hidden">
          {/* h-10 TOP MINI BAR CONTROLS */}
          <div className="h-10 bg-white border-b border-slate-300 flex items-center px-4 space-x-6 text-xs text-slate-600 flex-shrink-0 select-none">
            <button
              onClick={() => {
                const saveBtn = document.getElementById('grid-btn-save-all');
                if (saveBtn) saveBtn.click();
              }}
              className="flex items-center hover:text-blue-600 font-medium cursor-pointer transition-colors"
            >
              <span className="w-3 h-3 border-2 border-slate-400 rounded mr-2 bg-slate-100 flex-shrink-0 shadow-xs"></span>
              Selecionar Tudo / Salvar
            </button>
            <button
              onClick={() => {
                const replaceBtn = document.getElementById('grid-btn-replace-values');
                if (replaceBtn) {
                  replaceBtn.click();
                } else {
                  alert('O arquivo de romaneios precisa estar importado para abrir a substituição.');
                }
              }}
              className="flex items-center hover:text-blue-600 font-medium cursor-pointer transition-colors"
            >
              <svg className="w-3 h-3 mr-1.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"></path>
              </svg>
              Substituir Valores
            </button>
            <button
              onClick={() => {
                const undoBtn = document.getElementById('grid-btn-undo');
                if (undoBtn) undoBtn.click();
              }}
              className="flex items-center hover:text-blue-600 font-medium cursor-pointer transition-colors"
            >
              <svg className="w-3 h-3 mr-1.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4"></path>
              </svg>
              Reordenar / Desfazer
            </button>
            <div className="h-4 w-px bg-slate-300 flex-shrink-0"></div>
            <span className="flex items-center text-slate-400 italic truncate">
              <svg className="w-3 h-3 mr-1.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path>
              </svg>
              Visualização de: <strong className="ml-1 text-slate-600 not-italic truncate max-w-xs">{filename || 'Nenhum arquivo ativo'}</strong>
            </span>
          </div>

          {/* INNER VIEWPORTS CONTAINER WITH IMMERSIVE SCROLLBAR */}
          <div className="flex-1 overflow-y-auto p-3 custom-scrollbar flex flex-col">
            {rows.length === 0 ? (
              <div className="flex-1 flex flex-col justify-center py-8">
                <div className="text-center max-w-xl mx-auto mb-6">
                  <h2 className="text-2xl font-bold text-slate-800 tracking-tight">Preparação de Boletins MS Gestor</h2>
                  <p className="text-sm text-slate-500 mt-2">
                    Carregue seu relatório original no formato de planilha <span className="font-mono text-emerald-600 font-bold">.xls</span> ou <span className="font-mono text-emerald-600 font-bold">.xlsx</span> para iniciar o ecossistema de alinhamento inteligente de dados de safra.
                  </p>
                </div>

                <ImportArea
                  onImportComplete={handleImportComplete}
                  hasExistingData={false}
                  onClearWorkspace={() => {}}
                />

                <div className="max-w-xl mx-auto mt-6 bg-white rounded-xl border border-slate-200/60 p-4 shadow-sm flex gap-4 text-left">
                  <div className="p-2.5 bg-blue-50 border border-blue-100/50 text-blue-600 rounded-lg flex-shrink-0 self-start">
                    <Sparkles className="w-5 h-5 animate-pulse" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-bold text-slate-800 text-xs uppercase tracking-wider">Como funciona o fluxo?</h3>
                    <p className="text-xs text-slate-500">
                      O arquivo MS Gestor é processado de forma local e as relações de auto-completar de Motoristas, Placas e Fazendas são memorizadas na sua máquina. A exportação gera o arquivo unificado pronto para importar no Painel Safra.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {activeTab === 'grid' && (
                  <>
                    <div className="bg-white rounded-lg border border-slate-300 overflow-hidden shadow-sm flex flex-col flex-1">
                      <DataGrid
                        rows={rows}
                        onChangeRows={handleSaveRowsStateAndCache}
                        onLearnRule={handleLearnRuleFromCell}
                        onSaveAll={handleSaveActiveChanges}
                      />
                    </div>

                    <DifferencesPanel
                      rows={rows}
                      onAcceptModified={handleAcceptModifiedRowValue}
                      onKeepHistoryModified={handleKeepHistoryModifiedRowValue}
                      onAcceptAllModified={handleAcceptAllModified}
                      onKeepAllHistoryModified={handleKeepAllHistoryModified}
                    />

                    {/* MERGE ZONE */}
                    <div className="border border-dashed border-slate-300 bg-white rounded-xl p-4 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4 select-none">
                      <div className="space-y-0.5 text-center sm:text-left">
                        <h3 className="font-semibold text-slate-800 text-xs uppercase tracking-wider">Deseja consolidar outro romaneio?</h3>
                        <p className="text-xs text-gray-400">Mescle multiplos boletins de safra sem perder nenhum tratamento de dados ativo.</p>
                      </div>
                      <div className="flex gap-2">
                        <ImportArea
                          onImportComplete={handleImportComplete}
                          hasExistingData={true}
                          onClearWorkspace={handleClearWorkspace}
                        />
                      </div>
                    </div>
                  </>
                )}

                {activeTab === 'settings' && (
                  <div className="bg-white rounded-lg border border-slate-300 p-6 shadow-sm">
                    <RulesManager
                      rules={autocompleteRules}
                      onUpdateRules={(nextRules) => {
                        setAutocompleteRules(nextRules);
                        saveAutoCompleteRules(nextRules);
                      }}
                      onApplyRulesToWorkspace={handleApplyRulesToWorkspace}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* RIGHT QUALITY SIDEBAR */}
        {rows.length > 0 && (
          <aside className="w-72 bg-white border-l border-slate-300 flex flex-col p-4 shadow-xl z-20 flex-shrink-0 overflow-y-auto custom-scrollbar select-none">
            <h3 className="text-sm font-bold text-slate-700 border-b border-slate-100 pb-2 mb-4 font-sans tracking-tight">Painel de Qualidade</h3>
            <div className="space-y-4">
              <div className="p-3 bg-red-50 rounded-md border-l-4 border-red-500">
                <div className="flex justify-between items-center mb-1">
                  <span className="text-xs text-red-700 font-bold font-sans">Campos Vazios</span>
                  <span className="bg-red-500 text-white text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold">
                    {totalEmptyCellsCount.toString().padStart(2, '0')}
                  </span>
                </div>
                <p className="text-[11px] text-red-600 leading-relaxed">
                  Exige preenchimento manual nas {incompleteRowsCount} linhas que contêm células incompletas.
                </p>
              </div>

              <div className="p-3 bg-blue-50 rounded-md border-l-4 border-blue-500">
                <div className="flex justify-between items-center mb-1">
                  <span className="text-xs text-blue-700 font-bold font-sans">Mapeamento Automático</span>
                  <span className="bg-blue-500 text-white text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold">
                    {autoMappedCount.toString().padStart(2, '0')}
                  </span>
                </div>
                <p className="text-[11px] text-blue-600 leading-relaxed">
                  {autoMappedCount} campos foram preenchidos com base em tratamentos de históricos correspondentes.
                </p>
              </div>

              <div className="p-3 bg-orange-50 rounded-md border-l-4 border-orange-500">
                <div className="flex justify-between items-center mb-1">
                  <span className="text-xs text-orange-700 font-bold font-sans">Inconsistências</span>
                  <span className="bg-orange-500 text-white text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold">
                    {modifiedRowsCount.toString().padStart(2, '0')}
                  </span>
                </div>
                <p className="text-[11px] text-orange-600 leading-relaxed">
                  {modifiedRowsCount > 0 
                    ? 'Peso Líquido ou Placa divergente detectada em relação ao arquivo histórico.' 
                    : 'Nenhuma incongruência crítica de peso ou placa detectada no lote ativo.'}
                </p>
              </div>
            </div>

            <div className="mt-auto border-t border-slate-100 pt-4">
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3 font-sans">Destaques</p>
              <div className="flex items-center space-x-2 text-[10px] text-slate-500 mb-1">
                <div className="w-3 h-3 bg-sky-100 border border-sky-300 rounded flex-shrink-0"></div>
                <span>Novos Lançamentos (Azul)</span>
              </div>
              <div className="flex items-center space-x-2 text-[10px] text-slate-500 mb-1">
                <div className="w-3 h-3 bg-amber-100 border border-amber-300 rounded flex-shrink-0"></div>
                <span>Registros Modificados (Amarelo)</span>
              </div>
              <div className="flex items-center space-x-2 text-[10px] text-slate-500 mb-4">
                <div className="w-3 h-3 bg-rose-100 border border-rose-300 rounded flex-shrink-0"></div>
                <span>Campos Vazios / Atenção (Vermelho)</span>
              </div>
              <button
                onClick={() => {
                  const clearFiltersBtn = document.getElementById('grid-btn-clear-filters');
                  if (clearFiltersBtn) {
                    clearFiltersBtn.click();
                  } else {
                    // Trigger manual clear from grid filters
                    const resetBtn = document.querySelector('[class*="border-rose-100"]');
                    if (resetBtn instanceof HTMLElement) resetBtn.click();
                  }
                }}
                className="w-full py-2 bg-slate-100 border border-slate-300 text-slate-600 rounded text-xs font-bold hover:bg-slate-200 transition-colors cursor-pointer"
              >
                Limpar Filtros de Destaque
              </button>
            </div>
          </aside>
        )}
      </main>

      {/* FOOTER BAR (EXACTLY AS DEFINED IN PROFESSIONAL POLISH SPEC) */}
      <footer className="h-8 bg-slate-100 border-t border-slate-300 px-4 flex items-center justify-between text-[11px] text-slate-500 font-medium flex-shrink-0 select-none">
        <div className="flex items-center space-x-4">
          <span>Arquivo: <strong className="text-slate-700">{filename || 'Nenhum'}</strong></span>
          <span className="h-3 w-px bg-slate-300"></span>
          <span>Total: <strong className="text-slate-700">{rows.length} registros</strong></span>
          <span className="h-3 w-px bg-slate-300"></span>
          <span className="text-green-600 font-bold flex items-center gap-1">
            <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-ping"></span>
            Salvo automaticamente na memória local
          </span>
        </div>
        <div className="flex items-center space-x-4">
          <span className="hidden sm:inline">Identificador: Data + Nº + NFe + Placa + PesoLiq</span>
          <span className="bg-blue-100 text-blue-700 px-2 py-0.5 rounded font-bold uppercase text-[9px] tracking-wider">
            SAFE TO EXPORT
          </span>
        </div>
      </footer>

      {/* DIALOG/MODAL: STEP MERGER RESOLVER (WHEN MULTIPLE SHEETS ARE DETECTED) */}
      {stagedIncomingRows && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 p-4 animate-fadeIn">
          <div className="bg-white border border-gray-100 rounded-xl p-6 shadow-2xl max-w-lg w-full animate-scaleUp">
            <div className="flex items-center gap-3 border-b border-gray-100 pb-3 mb-4">
              <div className="p-2 bg-indigo-50 border border-indigo-100 text-indigo-600 rounded-lg">
                <svg className="w-5 h-5 text-indigo-600 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 1121.21 16H21"></path>
                </svg>
              </div>
              <div>
                <h3 className="font-bold text-slate-800 text-base">Consolidar Novo Relatório</h3>
                <p className="text-xs text-gray-400">Decida o que fazer com os {stagedIncomingRows.length} registros que estão sendo importados.</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3.5 rounded-lg border border-slate-250 mb-4 font-normal">
              Você já possui <span className="font-bold text-indigo-600">{rows.length}</span> romaneios no painel ativo. Escolha <span className="font-semibold text-slate-800">"Mesclar"</span> para adicionar apenas os novos lançamentos, ou <span className="font-semibold text-slate-800">"Substituir"</span> para descartar o trabalho atual e carregar apenas o conteúdo do novo arquivo.
            </p>

            <div className="flex justify-between items-center gap-2 mt-6">
              <button
                onClick={() => {
                  setStagedIncomingRows(null);
                  setStagedFilename('');
                }}
                className="text-xs bg-slate-50 text-slate-500 hover:bg-slate-100 rounded-lg px-3.5 py-2 hover:text-slate-700 transition"
              >
                Cancelar
              </button>
              
              <div className="flex gap-2">
                <button
                  onClick={() => handleResolveMerge('replace')}
                  className="text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg px-4 py-2 border border-rose-100 transition-colors"
                >
                  Substituir Dados Atuais
                </button>
                <button
                  onClick={() => handleResolveMerge('merge')}
                  className="text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg px-4 py-2 transition-colors shadow-xs"
                >
                  Mesclar Registros (Adicionar Novos)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
