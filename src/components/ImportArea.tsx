/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState } from 'react';
import { Upload, FileDown, AlertTriangle, CheckCircle, Info } from 'lucide-react';
import { parseMSImporterFile } from '../utils/excelParser';
import { RomaneioRow } from '../types';

interface ImportAreaProps {
  onImportComplete: (rows: RomaneioRow[], filename: string) => void;
  hasExistingData: boolean;
  onClearWorkspace: () => void;
}

export default function ImportArea({ onImportComplete, hasExistingData, onClearWorkspace }: ImportAreaProps) {
  const [isDragActive, setIsDragActive] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setIsDragActive(true);
    } else if (e.type === 'dragleave') {
      setIsDragActive(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
    setErrorMessage(null);

    const files = e.dataTransfer.files;
    if (files && files[0]) {
      await processFile(files[0]);
    }
  };

  const handleFileInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    const files = e.target.files;
    if (files && files[0]) {
      await processFile(files[0]);
    }
  };

  const processFile = async (file: File) => {
    // Check extension
    const name = file.name.toLowerCase();
    if (!name.endsWith('.xls') && !name.endsWith('.xlsx')) {
      setErrorMessage('Formato de arquivo inválido. Por favor, envie um arquivo do Excel (.xls ou .xlsx)');
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const result = parseMSImporterFile(buffer);
      if (result.rows.length === 0) {
        setErrorMessage('Não encontramos nenhum registro válido no arquivo importado.');
        return;
      }
      onImportComplete(result.rows, file.name);
    } catch (err: any) {
      console.error(err);
      setErrorMessage(err.message || 'Erro ao processar o arquivo de dados. Se o arquivo estiver corrompido, por favor revise-o antes de reenviar.');
    }
  };

  const triggerFileSelect = () => {
    fileInputRef.current?.click();
  };

  return (
    <div className="card bg-white rounded-2xl border border-gray-100 p-8 shadow-xs max-w-4xl mx-auto my-6" id="import-container-card">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-semibold text-gray-800 tracking-tight flex items-center gap-2">
            <Upload className="w-5 h-5 text-emerald-600" />
            Importação de Relatórios MS Gestor
          </h2>
          <p className="text-sm text-gray-500 mt-1">
            Selecione ou arraste seu relatório de romaneios exportado do MS Gestor (.xls) para iniciar o tratamento.
          </p>
        </div>
        {hasExistingData && (
          <button
            onClick={onClearWorkspace}
            className="text-xs font-semibold px-4 py-2 border border-rose-200 text-rose-600 rounded-lg bg-rose-50 hover:bg-rose-100 transition-all cursor-pointer"
            id="btn-clear-workspace"
          >
            Limpar Área de Trabalho
          </button>
        )}
      </div>

      <div
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
        onClick={triggerFileSelect}
        className={`relative border-2 border-dashed rounded-xl p-10 text-center transition-all cursor-pointer flex flex-col items-center justify-center ${
          isDragActive
            ? 'border-emerald-500 bg-emerald-50/50 scale-[1.01]'
            : 'border-slate-200 hover:border-emerald-400 hover:bg-slate-50/50'
        }`}
        id="drag-and-drop-zone"
      >
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileInput}
          accept=".xls,.xlsx"
          className="hidden"
          id="file-input-element"
        />

        <div className="p-4 bg-emerald-50 text-emerald-600 rounded-full mb-4">
          <FileDown className="w-8 h-8" />
        </div>

        <h3 className="font-medium text-gray-800 text-lg">
          Clique para selecionar ou arraste o arquivo aqui
        </h3>
        <p className="text-xs text-gray-400 mt-2 max-w-md">
          Apenas arquivos no formato <span className="font-mono text-emerald-700">.xls</span> ou <span className="font-mono text-emerald-700">.xlsx</span> serão aceitos. Linha inicial lida: <span className="font-semibold text-emerald-800">A3</span>. O mapeamento de cabeçalhos e fórmulas é realizado automaticamente.
        </p>
      </div>

      {errorMessage && (
        <div className="mt-4 p-4 bg-rose-50 border border-rose-100 rounded-xl flex gap-3 text-sm text-rose-700 animate-fadeIn" id="error-alert">
          <AlertTriangle className="w-5 h-5 flex-shrink-0 text-rose-500" />
          <div>
            <span className="font-semibold">Falha na importação:</span> {errorMessage}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
        <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 flex gap-3 text-xs text-slate-600">
          <CheckCircle className="w-5 h-5 text-emerald-500 flex-shrink-0" />
          <div>
            <span className="font-semibold text-slate-700 block mb-0.5">Mapeamento Automático Inteligente</span>
            Os campos como Data, NFe, Pesol (Peso Líquido), Placa, Safra, Talhão e Verdes (Contaminantes) são detectados e reestruturados sem necessidade de intervenção.
          </div>
        </div>

        <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 flex gap-3 text-xs text-slate-600">
          <Info className="w-5 h-5 text-indigo-500 flex-shrink-0" />
          <div>
            <span className="font-semibold text-slate-700 block mb-0.5">Alinhamento Histórico Seguro</span>
            Ao carregar um novo arquivo, os romaneios idênticos herdam automaticamente as tratativas efetuadas anteriormente para que você nunca faça o trabalho duas vezes.
          </div>
        </div>
      </div>
    </div>
  );
}
