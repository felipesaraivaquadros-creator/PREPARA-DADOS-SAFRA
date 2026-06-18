/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { RomaneioRow, EXPORT_COLUMNS } from '../types';
import {
  Search, Undo2, Redo2, Plus, ArrowUpDown, EyeOff, Eye, Trash2, Copy, MoveLeft, MoveRight,
  MoreVertical, FileSpreadsheet, Maximize2, Minimize2, Check, RefreshCw, Layers, AlertCircle
} from 'lucide-react';

interface DataGridProps {
  rows: RomaneioRow[];
  onChangeRows: (newRows: RomaneioRow[]) => void;
  onLearnRule: (columnName: string, row: RomaneioRow, newValue: any) => void;
  onSaveAll: () => void;
}

function parseNumericInput(val: string): number {
  if (!val) return 0;
  const clean = val.toString().trim()
    .replace(/\./g, '') // remove thousands dots
    .replace(/,/g, '.') // replace decimals comma with dot
    .replace(/[^\d.-]/g, ''); // leave only digits, minus, and dot
  const num = parseFloat(clean);
  return isNaN(num) ? 0 : num;
}

function formatValueForDisplay(colName: string, value: any): string {
  if (value === undefined || value === null || value === '') return '';
  
  const num = typeof value === 'number' ? value : parseFloat(value.toString().replace(/[^\d.-]/g, ''));
  if (isNaN(num)) return value.toString();

  if (colName === 'Peso Bruto' || colName === 'Peso Liquido') {
    // Standard integer formatting with dot thousands separator in pt-BR (e.g. 60.851)
    return Math.round(num).toLocaleString('pt-BR');
  }

  if (colName === 'Sacas Bruto' || colName === 'Sacas Liquida') {
    // Format float with thousands separator and up to 2 decimal places (e.g. 1.014,18)
    return num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  if (colName === 'precofrete') {
    // Format as currency/decimal
    return num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  // Other numeric columns
  if (['Umid', 'Impu', 'Ardi', 'Avari', 'Contaminantes', 'Quebr'].includes(colName)) {
    return num.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  }

  return value.toString();
}

export default function DataGrid({ rows, onChangeRows, onLearnRule, onSaveAll }: DataGridProps) {
  // Column management
  const [columns, setColumns] = useState<string[]>([...EXPORT_COLUMNS]);
  const [hiddenColumns, setHiddenColumns] = useState<Set<string>>(new Set());
  
  // Selection and edit states
  const [selectedCell, setSelectedCell] = useState<{ rowIndex: number; colName: string } | null>(null);
  const [editingCell, setEditingCell] = useState<{ rowIndex: number; colName: string } | null>(null);
  const [editingValue, setEditingValue] = useState<string>('');
  
  // Copy-paste buffer
  const [clipboard, setClipboard] = useState<string | null>(null);

  // Undo / Redo stacks
  const [undoStack, setUndoStack] = useState<RomaneioRow[][]>([]);
  const [redoStack, setRedoStack] = useState<RomaneioRow[][]>([]);

  // Filtering, Search, Sorting
  const [globalSearch, setGlobalSearch] = useState('');
  const [sortConfig, setSortConfig] = useState<{ colName: string; direction: 'asc' | 'desc' } | null>(null);
  const [columnFilters, setColumnFilters] = useState<{ [colName: string]: string }>({});
  const [openFilterDropdown, setOpenFilterDropdown] = useState<string | null>(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  // Full Screen
  const [isFullScreen, setIsFullScreen] = useState(false);

  // Active column menu dropdown selector
  const [openColumnMenu, setOpenColumnMenu] = useState<string | null>(null);

  // Mass editor Modal or Drawer state
  const [showMassEdit, setShowMassEdit] = useState(false);
  const [massEditColumn, setMassEditColumn] = useState('');
  const [massEditValue, setMassEditValue] = useState('');
  
  // Search & Replace state
  const [showFindReplace, setShowFindReplace] = useState(false);
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [findReplaceInColumn, setFindReplaceInColumn] = useState('ALL');

  // New Column state
  const [showNewColumn, setShowNewColumn] = useState(false);
  const [newColumnName, setNewColumnName] = useState('');
  const [newColumnDefault, setNewColumnDefault] = useState('');

  // Local state changes saved tracker (show "Salvo" briefly)
  const [saveIndicator, setSaveIndicator] = useState(false);

  // Whenever rows are modified from external sources (e.g. initial file upload),
  // Reset selection & stack
  useEffect(() => {
    setSelectedCell(null);
    setEditingCell(null);
  }, [rows.length]);

  // Keep pagination bounded
  useEffect(() => {
    setCurrentPage(1);
  }, [globalSearch, columnFilters, pageSize]);

  // Undo / Redo management
  const pushToUndo = (currentRows: RomaneioRow[]) => {
    // Deep clone to prevent pointer bugs
    const clone = JSON.parse(JSON.stringify(currentRows));
    setUndoStack(prev => [...prev, clone]);
    setRedoStack([]); // Clear redo
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack(prev => prev.slice(0, -1));
    
    // Save current to redo stack
    setRedoStack(prev => [...prev, JSON.parse(JSON.stringify(rows))]);
    onChangeRows(previous);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack(prev => prev.slice(0, -1));
    
    // Save current to undo stack
    setUndoStack(prev => [...prev, JSON.parse(JSON.stringify(rows))]);
    onChangeRows(next);
  };

  // Cell editing handlers
  const startEditing = (rowIndex: number, colName: string, currentValue: any) => {
    setEditingCell({ rowIndex, colName });
    setEditingValue((currentValue ?? '').toString());
  };

  const finishEditing = (rowIndex: number, colName: string) => {
    if (!editingCell) return;
    
    const originalRow = rows[rowIndex];
    const originalVal = originalRow[colName as keyof RomaneioRow];
    
    if (originalVal !== editingValue) {
      pushToUndo(rows);
      
      const updatedRows = [...rows];
      const targetRow = { ...updatedRows[rowIndex] };

      // Keep type consistency
      let typedValue: any = editingValue;
      if (typeof originalVal === 'number' || ['Peso Bruto', 'Peso Liquido', 'Sacas Bruto', 'Sacas Liquida', 'precofrete', 'Umid', 'Impu', 'Ardi', 'Avari', 'Contaminantes', 'Quebr'].includes(colName)) {
        typedValue = parseNumericInput(editingValue);
      }
      
      // Update cell
      (targetRow as any)[colName] = typedValue;
      targetRow._status = 'modified'; // Track user manually edited this
      if (!targetRow._hasManualOverride) {
        targetRow._hasManualOverride = {};
      }
      targetRow._hasManualOverride[colName] = true;

      // Special check: if we edit "Peso Bruto" or "Peso Liquido", we must recalculate SACAS!
      // Sacas Bruto = Peso Bruto / 60
      // Sacas Liquida = Peso Liquido / 60
      if (colName === 'Peso Bruto') {
        const pb = parseFloat(typedValue) || 0;
        targetRow['Sacas Bruto'] = parseFloat((pb / 60).toFixed(2));
      }
      if (colName === 'Peso Liquido') {
        const pl = parseFloat(typedValue) || 0;
        targetRow['Sacas Liquida'] = parseFloat((pl / 60).toFixed(2));
      }

      updatedRows[rowIndex] = targetRow;
      onChangeRows(updatedRows);

      // Trigger automatic learning in rules engine
      onLearnRule(colName, targetRow, typedValue);
    }
    setEditingCell(null);
  };

  // Keyboard navigation / copy & paste simulation
  const handleKeyDown = (e: React.KeyboardEvent, rowIndex: number, colName: string) => {
    if (e.key === 'Escape') {
      setEditingCell(null);
    } else if (e.key === 'Enter') {
      if (editingCell) {
        finishEditing(rowIndex, colName);
      } else {
        startEditing(rowIndex, colName, rows[rowIndex][colName as keyof RomaneioRow]);
      }
      e.preventDefault();
    } else if (e.key === 'c' && (e.ctrlKey || e.metaKey)) {
      // Copy value
      const val = rows[rowIndex][colName as keyof RomaneioRow];
      setClipboard(val !== undefined && val !== null ? val.toString() : '');
      e.preventDefault();
    } else if (e.key === 'v' && (e.ctrlKey || e.metaKey)) {
      // Paste value
      if (clipboard !== null) {
        pushToUndo(rows);
        const updatedRows = [...rows];
        const targetRow = { ...updatedRows[rowIndex] };
        
        let typedValue: any = clipboard;
        const originalVal = targetRow[colName as keyof RomaneioRow];
        if (typeof originalVal === 'number' || ['Peso Bruto', 'Peso Liquido', 'Sacas Bruto', 'Sacas Liquida', 'precofrete', 'Umid', 'Impu', 'Ardi', 'Avari', 'Contaminantes', 'Quebr'].includes(colName)) {
          typedValue = parseNumericInput(clipboard);
        }

        (targetRow as any)[colName] = typedValue;
        targetRow._status = 'modified';
        if (!targetRow._hasManualOverride) targetRow._hasManualOverride = {};
        targetRow._hasManualOverride[colName] = true;

        if (colName === 'Peso Bruto') {
          const pb = parseFloat(typedValue) || 0;
          targetRow['Sacas Bruto'] = parseFloat((pb / 60).toFixed(2));
        }
        if (colName === 'Peso Liquido') {
          const pl = parseFloat(typedValue) || 0;
          targetRow['Sacas Liquida'] = parseFloat((pl / 60).toFixed(2));
        }

        updatedRows[rowIndex] = targetRow;
        onChangeRows(updatedRows);
        onLearnRule(colName, targetRow, typedValue);
      }
      e.preventDefault();
    }
  };

  // Column functions
  const duplicateColumn = (colName: string) => {
    pushToUndo(rows);
    const newColName = `${colName}_copia`;
    
    // Add column metadata
    setColumns(prev => {
      const idx = prev.indexOf(colName);
      const next = [...prev];
      next.splice(idx + 1, 0, newColName);
      return next;
    });

    // Copy rows data properties
    const updatedRows = rows.map(row => {
      const clone = { ...row };
      (clone as any)[newColName] = (clone as any)[colName];
      return clone;
    });
    onChangeRows(updatedRows);
    setOpenColumnMenu(null);
  };

  const deleteColumn = (colName: string) => {
    pushToUndo(rows);
    setColumns(prev => prev.filter(c => c !== colName));
    setOpenColumnMenu(null);
  };

  const moveColumnLeft = (colName: string) => {
    const idx = columns.indexOf(colName);
    if (idx <= 0) return;
    const next = [...columns];
    const temp = next[idx - 1];
    next[idx - 1] = colName;
    next[idx] = temp;
    setColumns(next);
    setOpenColumnMenu(null);
  };

  const moveColumnRight = (colName: string) => {
    const idx = columns.indexOf(colName);
    if (idx === -1 || idx >= columns.length - 1) return;
    const next = [...columns];
    const temp = next[idx + 1];
    next[idx + 1] = colName;
    next[idx] = temp;
    setColumns(next);
    setOpenColumnMenu(null);
  };

  const toggleColumnHide = (colName: string) => {
    setHiddenColumns(prev => {
      const next = new Set(prev);
      if (next.has(colName)) {
        next.delete(colName);
      } else {
        next.add(colName);
      }
      return next;
    });
    setOpenColumnMenu(null);
  };

  // Insert a custom column
  const handleAddNewColumn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColumnName.trim()) return;

    const cleanedName = newColumnName.trim();
    if (columns.includes(cleanedName)) {
      alert('Já existe uma coluna com esse nome.');
      return;
    }

    pushToUndo(rows);
    // Append to visible columns
    setColumns(prev => [...prev, cleanedName]);

    // Update row entries with default value
    const updatedRows = rows.map(row => ({
      ...row,
      [cleanedName]: newColumnDefault || '',
    }));
    onChangeRows(updatedRows);
    
    // Clear and hide modal
    setNewColumnName('');
    setNewColumnDefault('');
    setShowNewColumn(false);
  };

  // Find & Replace in Column or Entire Grid
  const handleFindReplaceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!findText) return;

    pushToUndo(rows);
    const updated = rows.map(row => {
      const clone = { ...row };
      const currentCols = findReplaceInColumn === 'ALL' ? columns : [findReplaceInColumn];

      currentCols.forEach(col => {
        const val = (clone as any)[col];
        if (val !== undefined && val !== null) {
          const valStr = val.toString();
          if (valStr.includes(findText)) {
            // Replace globally or as substring
            const replaced = valStr.replaceAll(findText, replaceText);
            // Re-type
            if (typeof val === 'number') {
              const num = parseFloat(replaced);
              (clone as any)[col] = isNaN(num) ? 0 : num;
            } else {
              (clone as any)[col] = replaced;
            }
            clone._status = 'modified';
          }
        }
      });
      return clone;
    });

    onChangeRows(updated);
    setShowFindReplace(false);
    setFindText('');
    setReplaceText('');
  };

  // Mass Fill value for entire column
  const handleMassEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!massEditColumn) return;

    pushToUndo(rows);
    const updated = rows.map(row => {
      const clone = { ...row };
      let typedValue: any = massEditValue;
      const originalVal = (clone as any)[massEditColumn];
      if (typeof originalVal === 'number' || ['Peso Bruto', 'Peso Liquido', 'Sacas Bruto', 'Sacas Liquida', 'precofrete', 'Umid', 'Impu', 'Ardi', 'Avari', 'Contaminantes', 'Quebr'].includes(massEditColumn)) {
        typedValue = parseNumericInput(massEditValue);
      }

      (clone as any)[massEditColumn] = typedValue;
      clone._status = 'modified';

      // Updates formula recalculations
      if (massEditColumn === 'Peso Bruto') {
        clone['Sacas Bruto'] = parseFloat((typedValue / 60).toFixed(2));
      }
      if (massEditColumn === 'Peso Liquido') {
        clone['Sacas Liquida'] = parseFloat((typedValue / 60).toFixed(2));
      }

      return clone;
    });

    onChangeRows(updated);
    setShowMassEdit(false);
    setMassEditValue('');
  };

  // Drag-to-fill / copy-down selected cell value down through other rows
  const handleCopyValueToAllBelow = (rowIndex: number, colName: string) => {
    pushToUndo(rows);
    const sourceVal = rows[rowIndex][colName as keyof RomaneioRow];
    const updated = rows.map((row, idx) => {
      if (idx > rowIndex) {
        const clone = { ...row };
        (clone as any)[colName] = sourceVal;
        clone._status = 'modified';

        if (colName === 'Peso Bruto') {
          clone['Sacas Bruto'] = parseFloat((parseFloat(sourceVal as string) / 60).toFixed(2));
        }
        if (colName === 'Peso Liquido') {
          clone['Sacas Liquida'] = parseFloat((parseFloat(sourceVal as string) / 60).toFixed(2));
        }
        return clone;
      }
      return row;
    });
    onChangeRows(updated);
  };

  // Sorting
  const handleSort = (colName: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.colName === colName && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ colName, direction });
  };

  // Pre-calculate distinct options for column-specific dropdown filter
  const getDistinctValues = (colName: string) => {
    const vals = new Set<string>();
    rows.forEach(r => {
      const v = r[colName as keyof RomaneioRow];
      if (v !== undefined && v !== null) {
        vals.add(v.toString());
      }
    });
    return Array.from(vals).slice(0, 100); // safety cap
  };

  const handleColumnFilterSelect = (colName: string, value: string) => {
    setColumnFilters(prev => ({
      ...prev,
      [colName]: prev[colName] === value ? '' : value // toggle filter
    }));
    setOpenFilterDropdown(null);
  };

  const clearFilters = () => {
    setColumnFilters({});
    setGlobalSearch('');
  };

  // Filter and Sort Rows
  const filteredAndSortedRows = useMemo(() => {
    let result = [...rows];

    // Global Search
    if (globalSearch) {
      const q = globalSearch.toLowerCase().trim();
      result = result.filter(row => {
        return Object.entries(row).some(([key, val]) => {
          if (key.startsWith('_')) return false; // skip internal meta
          return (val ?? '').toString().toLowerCase().includes(q);
        });
      });
    }

    // Column Filters
    Object.entries(columnFilters).forEach(([colName, filterVal]) => {
      if (!filterVal) return;
      result = result.filter(row => {
        const cell = row[colName as keyof RomaneioRow];
        return (cell ?? '').toString() === filterVal;
      });
    });

    // Sorting
    if (sortConfig) {
      const { colName, direction } = sortConfig;
      result.sort((a, b) => {
        const valA = (a as any)[colName];
        const valB = (b as any)[colName];

        if (typeof valA === 'number' && typeof valB === 'number') {
          return direction === 'asc' ? valA - valB : valB - valA;
        }

        const strA = (valA ?? '').toString().toLowerCase();
        const strB = (valB ?? '').toString().toLowerCase();
        if (strA < strB) return direction === 'asc' ? -1 : 1;
        if (strA > strB) return direction === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return result;
  }, [rows, globalSearch, columnFilters, sortConfig]);

  // Compute stats of empty fields (Requisitos de detecção de vazios)
  const emptyFieldsStats = useMemo(() => {
    let emptyCellsCount = 0;
    let incompleteRowsCount = 0;

    rows.forEach(row => {
      let isRowIncomplete = false;
      columns.forEach(col => {
        if (hiddenColumns.has(col)) return; // skip hidden cols for calculation
        const val = row[col as keyof RomaneioRow];
        if (val === undefined || val === null || val.toString().trim() === '') {
          emptyCellsCount++;
          isRowIncomplete = true;
        }
      });
      if (isRowIncomplete) {
        incompleteRowsCount++;
      }
    });

    return { emptyCellsCount, incompleteRowsCount };
  }, [rows, columns, hiddenColumns]);

  // Paginated partition
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredAndSortedRows.slice(start, start + pageSize);
  }, [filteredAndSortedRows, currentPage, pageSize]);

  const totalPages = Math.max(Math.ceil(filteredAndSortedRows.length / pageSize), 1);

  // Trigger Save Feedback
  const handleParentSaveTrigger = () => {
    onSaveAll();
    setSaveIndicator(true);
    setTimeout(() => setSaveIndicator(false), 2000);
  };

  // Determine frozen coordinate offset class
  const getFrozenStyles = (colName: string, index: number) => {
    const frozenCols = ['Data', 'Tipo NF', 'Nº', 'NFe'];
    const idx = frozenCols.indexOf(colName);
    if (idx === -1) return '';
    
    // First few indices frozen left offset sums:
    // col 1: Data (0px)
    // col 2: Tipo NF (90px)
    // col 3: Nº (180px)
    // col 4: NFe (250px)
    // We can do standard inline-css left styles or static Tailwind coordinate widths
    const widths = [0, 96, 176, 256];
    return `sticky left-[${widths[idx]}px] z-20 bg-slate-50 font-semibold shadow-[1px_0_0_0_#e2e8f0]`;
  };

  return (
    <div
      className={`bg-white border border-gray-100 rounded-2xl flex flex-col transition-all ${
        isFullScreen ? 'fixed inset-0 z-50 p-6' : 'p-6 my-6 shadow-sm'
      }`}
      id="datagrid-container-root"
    >
      {/* 1. TOP UTILITY RIBBON */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-100 pb-4 mb-4">
        {/* Undo/Redo & Global operations */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Undo and Redo */}
          <div className="flex items-center gap-1 bg-slate-50 border border-slate-100 p-1 rounded-lg">
            <button
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200 rounded disabled:opacity-40 disabled:hover:bg-transparent cursor-pointer"
              title="Desfazer (Ctrl+Z)"
              id="grid-btn-undo"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200 rounded disabled:opacity-40 disabled:hover:bg-transparent cursor-pointer"
              title="Refazer"
              id="grid-btn-redo"
            >
              <Redo2 className="w-4 h-4" />
            </button>
          </div>

          <button
            onClick={() => setShowNewColumn(true)}
            className="text-xs font-medium text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-lg px-3 py-1.5 hover:bg-indigo-100 cursor-pointer flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Coluna
          </button>
          
          <button
            onClick={() => setShowFindReplace(true)}
            className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-100 rounded-lg px-3 py-1.5 hover:bg-slate-100 cursor-pointer flex items-center gap-1"
          >
            Substituir Valores
          </button>

          {(Object.keys(columnFilters).length > 0 || globalSearch) && (
            <button
              onClick={clearFilters}
              className="text-xs bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-100 rounded-lg px-3 py-1.5 cursor-pointer"
            >
              Limpar Filtros ({Object.values(columnFilters).filter(Boolean).length || 'Busca'})
            </button>
          )}
        </div>

        {/* Global Instant Search */}
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="flex bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 items-center gap-2 w-full sm:w-64 max-w-sm">
            <Search className="w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Pesquisar..."
              value={globalSearch}
              onChange={e => setGlobalSearch(e.target.value)}
              className="bg-transparent border-none text-xs text-slate-800 w-full focus:outline-none"
            />
          </div>

          <button
            onClick={() => setIsFullScreen(!isFullScreen)}
            className="p-2 border border-gray-200 hover:bg-slate-50 rounded-lg text-slate-600 cursor-pointer"
            title="Mudar visualização de tela cheia"
          >
            {isFullScreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            onClick={handleParentSaveTrigger}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium px-4 py-2 rounded-lg text-xs transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
            id="grid-btn-save-all"
          >
            {saveIndicator ? (
              <>
                <Check className="w-3.5 h-3.5 animate-bounce" /> Salvo localmente
              </>
            ) : (
              <>
                <FileSpreadsheet className="w-3.5 h-3.5" /> Salvar Alterações
              </>
            )}
          </button>
        </div>
      </div>

      {/* 2. WARNING/INFO BAR ON BLANKS DETECTION */}
      <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 mb-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-amber-50 border border-amber-100 text-amber-600 rounded-lg">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
          </div>
          <div>
            <h3 className="font-semibold text-xs text-slate-700 uppercase tracking-wider">Detecção de Campos Vazios</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Campos vazios:{' '}
              <span className={`font-bold ${emptyFieldsStats.emptyCellsCount > 0 ? 'text-amber-600' : 'text-slate-700'}`}>
                {emptyFieldsStats.emptyCellsCount}
              </span>{' '}
              | Linhas incompletas:{' '}
              <span className={`font-bold ${emptyFieldsStats.incompleteRowsCount > 0 ? 'text-amber-600' : 'text-slate-700'}`}>
                {emptyFieldsStats.incompleteRowsCount}
              </span>
            </p>
          </div>
        </div>

        {emptyFieldsStats.emptyCellsCount > 0 && (
          <div className="text-[11px] text-gray-400 bg-amber-50/50 px-3 py-1.5 rounded-lg border border-amber-100 flex items-center gap-1.5">
            <span>As células vazias estão marcadas em vermelho claro. A exportação é totalmente permitida mesmo com células vazias.</span>
          </div>
        )}
      </div>

      {/* 3. TABLE CONTAINER (HIGH-PERFORMANCE HORIZONTAL SCROLL) */}
      <div className="relative flex-1 overflow-auto border border-gray-100 rounded-xl max-h-[500px]">
        <table className="w-full text-left text-xs border-collapse font-sans table-fixed min-w-[1500px]">
          <thead className="sticky top-0 z-30 bg-slate-50 border-b border-gray-200 select-none font-semibold text-slate-600">
            <tr className="h-10">
              {/* Row index counter header */}
              <th className="w-12 text-center border-r border-gray-200 bg-slate-100 text-[10px] font-mono sticky left-[-1px] z-30 shadow-[1px_0_0_0_#cbd5e1]">#</th>
              
              {columns.map((col, cIdx) => {
                if (hiddenColumns.has(col)) return null;
                const isSorted = sortConfig?.colName === col;
                const isFrozen = ['Data', 'Tipo NF', 'Nº', 'NFe'].includes(col);
                
                // Set fixed sizing depending on headers to fit data perfectly
                let widthClass = 'w-36';
                if (['Nº', 'NFe', 'Tp', 'Tipo NF', 'Safra', 'Talhão', 'Umid', 'Impu', 'Ardi', 'Avari', 'Contaminantes', 'Quebr'].includes(col)) {
                  widthClass = 'w-24';
                } else if (['Placa'].includes(col)) {
                  widthClass = 'w-28';
                } else if (['Peso Bruto', 'Peso Liquido', 'Sacas Bruto', 'Sacas Liquida', 'precofrete'].includes(col)) {
                  widthClass = 'w-32';
                } else if (['Emitente', 'Destinatário', 'Motorista', 'Cidade de Entrega', 'Fazenda', 'Armazem'].includes(col)) {
                  widthClass = 'w-48';
                }

                return (
                  <th
                    key={col}
                    className={`px-3 py-2 border-r border-gray-200 group/header select-none relative ${widthClass} ${
                      isFrozen ? 'sticky z-25 bg-slate-100 shadow-[1px_0_0_0_#e2e8f0]' : 'bg-slate-50'
                    }`}
                    style={isFrozen ? { left: cIdx === 0 ? 47 : cIdx === 1 ? 143 : cIdx === 2 ? 239 : 319 } : undefined}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        onClick={() => handleSort(col)}
                        className="truncate cursor-pointer hover:text-indigo-600 flex items-center gap-1 font-medium w-full"
                        title="Clique para ordenar"
                      >
                        {col}
                        {isSorted && (
                          <span className="text-indigo-600 text-[10px]">
                            {sortConfig?.direction === 'asc' ? '▲' : '▼'}
                          </span>
                        )}
                      </span>

                      {/* Filter trigger */}
                      <button
                        onClick={() => setOpenFilterDropdown(openFilterDropdown === col ? null : col)}
                        className="text-slate-400 hover:text-indigo-600 p-0.5 rounded cursor-pointer"
                        title="Filtrar por valores"
                      >
                        <ArrowUpDown className="w-3 h-3" />
                      </button>

                      {/* Dropdown specific configuration */}
                      <button
                        onClick={() => setOpenColumnMenu(openColumnMenu === col ? null : col)}
                        className="text-slate-400 hover:text-indigo-600 p-0.5 rounded opacity-0 group-hover/header:opacity-100 focus:opacity-100 cursor-pointer"
                      >
                        <MoreVertical className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* COL MENU COMPONENT */}
                    {openColumnMenu === col && (
                      <div className="absolute top-8 right-1 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg py-1 z-40 w-44 font-normal text-slate-700 animate-slideDown">
                        <button
                          onClick={() => duplicateColumn(col)}
                          className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-xs flex items-center gap-2 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5 text-slate-400" /> Duplicar Coluna
                        </button>
                        <button
                          onClick={() => {
                            setMassEditColumn(col);
                            setShowMassEdit(true);
                            setOpenColumnMenu(null);
                          }}
                          className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-xs flex items-center gap-2 cursor-pointer"
                        >
                          <Layers className="w-3.5 h-3.5 text-slate-400" /> Preencher Tudo
                        </button>
                        <button
                          onClick={() => moveColumnLeft(col)}
                          className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-xs flex items-center gap-2 cursor-pointer"
                        >
                          <MoveLeft className="w-3.5 h-3.5 text-slate-400" /> Mover para Esquerda
                        </button>
                        <button
                          onClick={() => moveColumnRight(col)}
                          className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-xs flex items-center gap-2 cursor-pointer"
                        >
                          <MoveRight className="w-3.5 h-3.5 text-slate-400" /> Mover para Direita
                        </button>
                        <button
                          onClick={() => toggleColumnHide(col)}
                          className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-xs flex items-center gap-2 cursor-pointer"
                        >
                          <EyeOff className="w-3.5 h-3.5 text-slate-400" /> Ocultar Coluna
                        </button>
                        <hr className="border-gray-100 my-1" />
                        <button
                          onClick={() => deleteColumn(col)}
                          className="w-full text-left px-3 py-1.5 hover:bg-red-50 text-rose-600 text-xs flex items-center gap-2 cursor-pointer font-medium"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Excluir Coluna
                        </button>
                      </div>
                    )}

                    {/* FILTER DISTINCT DROPDOWN */}
                    {openFilterDropdown === col && (
                      <div className="absolute top-8 left-1 mt-1 bg-white border border-gray-200 rounded-lg shadow-lg z-40 w-48 text-normal text-slate-700 animate-slideDown overflow-hidden">
                        <div className="px-2 py-1.5 bg-slate-50 border-b border-gray-100 text-[10px] uppercase font-bold text-slate-500">
                          Filtrar por valor
                        </div>
                        <div className="max-h-40 overflow-y-auto divide-y divide-slate-50">
                          <button
                            onClick={() => handleColumnFilterSelect(col, '')}
                            className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-xs flex items-center justify-between cursor-pointer font-medium"
                          >
                            <span>(Todos)</span>
                            {!columnFilters[col] && <Check className="w-3 h-3 text-indigo-600" />}
                          </button>
                          {getDistinctValues(col).map(val => (
                            <button
                              key={val}
                              onClick={() => handleColumnFilterSelect(col, val)}
                              className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-xs flex items-center justify-between cursor-pointer truncate"
                            >
                              <span className="truncate">{val || '(Célula Vazia)'}</span>
                              {columnFilters[col] === val && <Check className="w-3 h-3 text-indigo-600" />}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-100 bg-white">
            {paginatedRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length + 1} className="text-center p-12 text-gray-400 font-medium">
                  Nenhum registro corresponde aos filtros ou pesquisa selecionada.
                </td>
              </tr>
            ) : (
              paginatedRows.map((row, relativeIdx) => {
                const absoluteIdx = (currentPage - 1) * pageSize + relativeIdx;
                
                // Track colors based on preparation status
                let statusBgClass = '';
                if (row._status === 'new') statusBgClass = 'bg-green-50/60 text-slate-700'; // Brand New
                else if (row._status === 'modified') statusBgClass = 'bg-yellow-50/60 text-slate-700'; // Alterado de histórico
                else if (row._status === 'duplicate') statusBgClass = 'bg-red-50/60 text-slate-700'; // File Internal Duplicates
                else statusBgClass = 'hover:bg-slate-50/50 bg-slate-50/10 text-slate-600 opacity-80'; // Aligned/Normal

                return (
                  <tr key={row._key} className={`hover:bg-slate-50/50 group/row h-9 transition-colors ${statusBgClass}`}>
                    
                    {/* Sticky Row Index Count / Status Symbol Column */}
                    <td className={`text-center border-r border-gray-200 font-mono text-[10px] sticky left-[-1px] z-20 shadow-[1px_0_0_0_#e2e8f0] ${
                      row._status === 'new' 
                        ? 'bg-green-200 font-bold text-green-800' 
                        : row._status === 'modified' 
                        ? 'bg-yellow-250 font-bold text-yellow-850' 
                        : 'bg-slate-200 text-slate-500'
                    }`}>
                      {row._status === 'new' ? '+' : row._status === 'modified' ? 'Δ' : '✔'}
                    </td>

                    {columns.map((col, cIdx) => {
                      if (hiddenColumns.has(col)) return null;
                      const cellVal = row[col as keyof RomaneioRow];
                      const isSelected = selectedCell?.rowIndex === absoluteIdx && selectedCell?.colName === col;
                      const isEditing = editingCell?.rowIndex === absoluteIdx && editingCell?.colName === col;
                      const isFrozen = ['Data', 'Tipo NF', 'Nº', 'NFe'].includes(col);

                      // Check if empty to highlight in soft red (Empty Field alert layout)
                      const isEmpty = cellVal === undefined || cellVal === null || cellVal.toString().trim() === '';
                      const hasOverride = row._hasManualOverride?.[col];

                      return (
                        <td
                          key={col}
                          onClick={() => setSelectedCell({ rowIndex: absoluteIdx, colName: col })}
                          onDoubleClick={() => startEditing(absoluteIdx, col, cellVal)}
                          className={`px-3 py-1 border-r border-gray-100 relative group/cell font-sans focus:outline-none ${
                            isFrozen ? 'sticky z-15 bg-white shadow-[1px_0_0_0_#f1f5f9]' : ''
                          } ${
                            isSelected ? 'ring-2 ring-indigo-500 ring-inset bg-indigo-50/30' : ''
                          } ${
                            isEmpty ? 'bg-rose-50/40 text-rose-700' : 'text-slate-700'
                          } ${
                            hasOverride ? 'font-medium text-indigo-900 bg-indigo-50/10' : ''
                          }`}
                          style={isFrozen ? { left: cIdx === 0 ? 47 : cIdx === 1 ? 143 : cIdx === 2 ? 239 : 319 } : undefined}
                          onKeyDown={(e) => handleKeyDown(e, absoluteIdx, col)}
                          tabIndex={0}
                        >
                          {isEditing ? (
                            <input
                              type="text"
                              value={editingValue}
                              onChange={e => setEditingValue(e.target.value)}
                              onBlur={() => finishEditing(absoluteIdx, col)}
                              className="absolute inset-0 bg-white border border-indigo-500 px-3 z-30 outline-none text-xs w-full h-full font-sans"
                              autoFocus
                            />
                          ) : (
                            <div className="truncate flex items-center justify-between w-full h-full">
                              <span className={`truncate ${isEmpty ? 'text-red-500 bg-red-50 font-bold border border-red-200 px-1 rounded text-[10px]' : ''}`}>
                                {isEmpty ? '---' : formatValueForDisplay(col, cellVal)}
                              </span>
                              
                              {/* Quick Copy-Down helper trigger */}
                              {isSelected && relativeIdx < paginatedRows.length - 1 && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleCopyValueToAllBelow(absoluteIdx, col);
                                  }}
                                  className="opacity-0 group-focus/cell:opacity-100 group-hover/cell:opacity-100 absolute right-1 bg-indigo-600 text-white rounded p-0.5 shadow-xs cursor-pointer hover:bg-indigo-700"
                                  title="Aplicar este valor em todas as linhas abaixo (Arrastar)"
                                >
                                  <Copy className="w-2.5 h-2.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* 4. FOOTER CONTROLS & PAGINATION */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-gray-100 pt-4 mt-4 select-none">
        <div className="flex items-center gap-3">
          <span className="text-xs text-gray-500 font-medium">
            Exibindo <span className="font-bold text-slate-700">{Math.min(filteredAndSortedRows.length, pageSize * currentPage)}</span> de{' '}
            <span className="font-bold text-slate-700">{filteredAndSortedRows.length}</span> romaneios
          </span>

          <div className="flex items-center gap-1.5">
            <span className="text-xs text-slate-400">Linhas por página:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(e.target.value === 'ALL' ? filteredAndSortedRows.length : Number(e.target.value));
                setCurrentPage(1);
              }}
              className="bg-slate-50 border border-gray-200 text-xs rounded-lg px-2 py-1 text-slate-700 focus:outline-none font-medium cursor-pointer"
            >
              <option value="25">25</option>
              <option value="50">50</option>
              <option value="100">100</option>
              <option value="500">500</option>
              <option value="ALL">Ver todos</option>
            </select>
          </div>
        </div>

        {/* Custom Column Hide/Show Quick Trigger Ribbon */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400 font-medium">Colunas oculares:</span>
          <div className="flex flex-wrap gap-1 max-w-sm">
            {EXPORT_COLUMNS.slice(0, 8).map(c => {
              const isHidden = hiddenColumns.has(c);
              return (
                <button
                  key={c}
                  onClick={() => toggleColumnHide(c)}
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded border transition-all cursor-pointer ${
                    isHidden
                      ? 'bg-rose-50 text-rose-500 border-rose-100 line-through'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-100'
                  }`}
                >
                  {c}
                </button>
              );
            })}
          </div>
        </div>

        {/* Pagination buttons navigation */}
        <div className="flex items-center gap-1">
          <button
            onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
            disabled={currentPage === 1}
            className="text-xs font-semibold px-3 py-1.5 border border-slate-200 rounded-lg text-slate-600 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
          >
            Anterior
          </button>
          
          <span className="text-xs font-semibold px-3.5 text-slate-700">
            Pág. <span className="text-indigo-600 font-bold">{currentPage}</span> / {totalPages}
          </span>

          <button
            onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
            disabled={currentPage === totalPages}
            className="text-xs font-semibold px-3 py-1.5 border border-slate-200 rounded-lg text-slate-600 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
          >
            Próximo
          </button>
        </div>
      </div>

      {/* 5. FLOATING MODALS/DRAWERS */}

      {/* MODAL: ADD CUSTOM COLUMN */}
      {showNewColumn && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 p-4 animate-fadeIn">
          <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-xl max-w-sm w-full animate-scaleUp">
            <h3 className="font-bold text-slate-800 text-lg mb-2">Adicionar Nova Coluna</h3>
            <p className="text-xs text-gray-400 mb-4">Insira uma coluna de dados customizada no final do seu grid ativo.</p>
            
            <form onSubmit={handleAddNewColumn} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Nome da Coluna</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Emitente_Especial"
                  value={newColumnName}
                  onChange={e => setNewColumnName(e.target.value)}
                  className="w-full bg-slate-50 border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  autoFocus
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Valor Inicial</label>
                <input
                  type="text"
                  placeholder="Deixar em branco ou valor padrão"
                  value={newColumnDefault}
                  onChange={e => setNewColumnDefault(e.target.value)}
                  className="w-full bg-slate-50 border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewColumn(false)}
                  className="text-xs font-semibold bg-gray-100 text-slate-600 hover:bg-gray-200 rounded-lg px-3.5 py-2 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg px-3.5 py-2 cursor-pointer shadow-xs"
                >
                  Criar Coluna
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: FIND & REPLACE */}
      {showFindReplace && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 p-4 animate-fadeIn">
          <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-xl max-w-md w-full animate-scaleUp">
            <h3 className="font-bold text-slate-800 text-lg mb-2">Localizar e Substituir</h3>
            <p className="text-xs text-gray-400 mb-4">Varra e substitua termos textuais em massa de forma inteligente.</p>

            <form onSubmit={handleFindReplaceSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Localizar Termo</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Cascavel"
                    value={findText}
                    onChange={e => setFindText(e.target.value)}
                    className="w-full bg-slate-50 border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    autoFocus
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Substituir Por</label>
                  <input
                    type="text"
                    placeholder="Ex: Cascavel - PR"
                    value={replaceText}
                    onChange={e => setReplaceText(e.target.value)}
                    className="w-full bg-slate-50 border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Escopo da Substituição</label>
                <select
                  value={findReplaceInColumn}
                  onChange={e => setFindReplaceInColumn(e.target.value)}
                  className="w-full bg-slate-50 border border-gray-200 rounded-lg px-3 py-2 text-xs text-slate-700 focus:outline-none"
                >
                  <option value="ALL">Todo o Painel Ativo (Todas as Colunas)</option>
                  {columns.map(col => (
                    <option key={col} value={col}>
                      Somente na coluna: {col}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowFindReplace(false)}
                  className="text-xs font-semibold bg-gray-100 text-slate-600 hover:bg-gray-200 rounded-lg px-3.5 py-2 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg px-3.5 py-2 cursor-pointer shadow-xs"
                >
                  Substituir Todos
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: MASS FILL COLUMN */}
      {showMassEdit && (
        <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center z-50 p-4 animate-fadeIn">
          <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-xl max-w-sm w-full animate-scaleUp">
            <h3 className="font-bold text-slate-800 text-md mb-1 flex items-center gap-2">
              <Layers className="w-5 h-5 text-indigo-500" /> Preencher Coluna Inteira
            </h3>
            <p className="text-xs text-gray-400 mb-4">
              Isto aplicará o novo valor em massa em <span className="font-bold text-slate-700">{rows.length}</span> linhas para a coluna <span className="font-mono text-indigo-600 font-semibold">{massEditColumn}</span>.
            </p>

            <form onSubmit={handleMassEditSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Valor Atribuído</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Milho Safrinha ou novo valor"
                  value={massEditValue}
                  onChange={e => setMassEditValue(e.target.value)}
                  className="w-full bg-slate-50 border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  autoFocus
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowMassEdit(false)}
                  className="text-xs font-semibold bg-gray-100 text-slate-600 hover:bg-gray-200 rounded-lg px-3.5 py-2 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg px-3.5 py-2 cursor-pointer shadow-xs"
                >
                  Aplicar em Massa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
