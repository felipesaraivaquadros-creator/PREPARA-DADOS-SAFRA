/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { RomaneioRow } from '../types';
import { HelpCircle, RefreshCw, PlusCircle, CheckCircle, Copy, AlertTriangle } from 'lucide-react';

interface DifferencesPanelProps {
  rows: RomaneioRow[];
  onAcceptModified: (rowKey: string) => void;
  onKeepHistoryModified: (rowKey: string) => void;
  onAcceptAllModified: () => void;
  onKeepAllHistoryModified: () => void;
}

export default function DifferencesPanel({
  rows,
  onAcceptModified,
  onKeepHistoryModified,
  onAcceptAllModified,
  onKeepAllHistoryModified,
}: DifferencesPanelProps) {
  // Compute categories
  const newRecords = rows.filter(r => r._status === 'new');
  const modifiedRecords = rows.filter(r => r._status === 'modified');
  const treatedRecords = rows.filter(r => r._status === 'treated');
  const duplicateRecords = rows.filter(r => r._status === 'duplicate');

  const total = rows.length;

  return (
    <div className="card bg-white rounded-2xl border border-gray-100 p-6 shadow-xs my-6" id="differences-panel-container">
      <div className="border-b border-gray-100 pb-4 mb-6">
        <h2 className="text-lg font-semibold text-gray-800 tracking-tight flex items-center gap-2">
          <HelpCircle className="w-5 h-5 text-indigo-500" />
          Painel de Auditoria e Diferenças
        </h2>
        <p className="text-xs text-gray-400 mt-1">
          Análise comparativa entre os romaneios importados e o histórico de tratamentos salvos no aplicativo.
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {/* Treated (Unchanged) */}
        <div className="p-4 bg-emerald-50/50 border border-emerald-100 rounded-xl relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-emerald-700">Já Tratados</span>
            <CheckCircle className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold text-emerald-800 mt-2">{treatedRecords.length}</p>
          <p className="text-[10px] text-emerald-600 mt-1">Dados restaurados do histórico</p>
        </div>

        {/* New Records */}
        <div className="p-4 bg-sky-50/50 border border-sky-100 rounded-xl relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-sky-700">Novos Romaneios</span>
            <PlusCircle className="w-4 h-4 text-sky-500" />
          </div>
          <p className="text-2xl font-bold text-sky-800 mt-2">{newRecords.length}</p>
          <p className="text-[10px] text-sky-600 mt-1">Carregados pela primeira vez</p>
        </div>

        {/* Modified Records */}
        <div className="p-4 bg-amber-50/50 border border-amber-100 rounded-xl relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-amber-700">Registros Modificados</span>
            <RefreshCw className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-amber-800 mt-2">{modifiedRecords.length}</p>
          <p className="text-[10px] text-amber-600 mt-1">Requerem atenção ou ajuste</p>
        </div>

        {/* Duplicate Records */}
        <div className="p-4 bg-rose-50/50 border border-rose-100 rounded-xl relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-rose-700">Duplicados no Arquivo</span>
            <Copy className="w-4 h-4 text-rose-500" />
          </div>
          <p className="text-2xl font-bold text-rose-800 mt-2">{duplicateRecords.length}</p>
          <p className="text-[10px] text-rose-600 mt-1">NFe e Número repetidos no .xls</p>
        </div>
      </div>

      {modifiedRecords.length > 0 ? (
        <div className="border border-amber-200 rounded-xl overflow-hidden mb-6">
          <div className="bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between border-b border-amber-200 gap-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 animate-bounce" />
              <div>
                <h3 className="font-semibold text-sm text-amber-800">Foram encontradas alterações de pesos ou placas</h3>
                <p className="text-xs text-amber-600">Alinhamento de romaneios com mesmo número/NFe na base persistida, mas com novos dados de entrada do MS Gestor.</p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={onKeepAllHistoryModified}
                className="text-xs bg-white border border-amber-300 text-amber-800 px-3 py-1.5 rounded-lg font-medium hover:bg-amber-100 transition-colors cursor-pointer"
              >
                Manter Histórico de todos
              </button>
              <button
                onClick={onAcceptAllModified}
                className="text-xs bg-amber-600 text-white px-3 py-1.5 rounded-lg font-medium hover:bg-amber-700 transition-colors shadow-xs cursor-pointer"
              >
                Aceitar novos valores de todos
              </button>
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-gray-100 bg-white">
            {modifiedRecords.map(row => {
              const orig = row._originalValues;
              const hist = orig?._historicalData;

              // Compute specifically what changed to present it beautifully
              const changes: string[] = [];
              if (hist) {
                if (parseFloat(hist['Peso Liquido']) !== parseFloat(row['Peso Liquido'].toString())) {
                  changes.push(`Peso Líquido: ${hist['Peso Liquido']} → ${row['Peso Liquido']}`);
                }
                if (hist.Placa?.toString().toUpperCase() !== row.Placa?.toString().toUpperCase()) {
                  changes.push(`Placa: ${hist.Placa} → ${row.Placa}`);
                }
                if (hist.Data !== row.Data) {
                  changes.push(`Data: ${hist.Data} → ${row.Data}`);
                }
                if (parseFloat(hist['Peso Bruto']) !== parseFloat(row['Peso Bruto'].toString())) {
                  changes.push(`Peso Bruto: ${hist['Peso Bruto']} → ${row['Peso Bruto']}`);
                }
              }

              return (
                <div key={row._key} className="p-4 hover:bg-slate-50 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-slate-800 text-sm">Nº: {row.Nº}</span>
                      <span className="text-gray-300">|</span>
                      <span className="text-slate-600 text-xs">NFe: {row.NFe}</span>
                      <span className="px-2 py-0.5 text-[10px] rounded-full bg-amber-100 text-amber-800 font-medium">Modificado</span>
                    </div>

                    <div className="mt-2 space-y-1">
                      <p className="text-xs text-gray-500 font-medium flex items-center gap-1">
                        Divergências identificadas:
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {changes.map((change, idx) => (
                          <span key={idx} className="bg-amber-50 border border-amber-100 text-amber-800 text-[11px] px-2 py-0.5 rounded-md font-mono">
                            {change}
                          </span>
                        ))}
                      </div>
                    </div>

                    {hist && (
                      <p className="text-[11px] text-gray-400 mt-1 max-w-xl">
                        Motorista salvo anteriormente: <span className="font-medium text-slate-600">{hist.Motorista || 'Nenhum'}</span> | Fazenda: <span className="font-medium text-slate-600">{hist.Fazenda || 'Nenhuma'}</span>
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 self-start md:self-center">
                    <button
                      onClick={() => onKeepHistoryModified(row._key)}
                      className="text-xs bg-white border border-gray-200 text-gray-700 px-3 py-1.5 rounded-lg hover:bg-gray-50 hover:text-gray-900 transition-all font-medium cursor-pointer"
                    >
                      Manter Histórico
                    </button>
                    <button
                      onClick={() => onAcceptModified(row._key)}
                      className="text-xs bg-amber-50 border border-amber-200 text-amber-800 px-3 py-1.5 rounded-lg hover:bg-amber-100 transition-all font-medium cursor-pointer"
                    >
                      Aceitar Val. Importados
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="p-4 bg-emerald-50/35 border border-emerald-100/50 rounded-xl flex gap-3 text-xs text-emerald-800 items-center">
          <CheckCircle className="w-5 h-5 text-emerald-500 flex-shrink-0" />
          <div>
            <span className="font-semibold block text-emerald-900">Nenhuma divergência pendente!</span>
            Todos os pesos, placas e datas coincidem inteiramente com a sua memória de histórico, ou todos os romaneios importados são novos.
          </div>
        </div>
      )}

      {duplicateRecords.length > 0 && (
        <div className="mt-4 p-4 bg-rose-50 border border-rose-100 rounded-xl flex gap-3 text-xs text-rose-700">
          <AlertTriangle className="w-5 h-5 text-rose-500 flex-shrink-0 animate-pulse" />
          <div className="space-y-1">
            <span className="font-semibold text-rose-800 block">Duplicidades internas encontradas no arquivo importado:</span>
            <p>O arquivo possui {duplicateRecords.length} lançamentos com o mesmo Nº/NFe/Dados no mesmo dia. Eles estão destacados no grid de edição em vermelho. Revise as linhas antes de efetuar a exportação para garantir a consistência.</p>
          </div>
        </div>
      )}
    </div>
  );
}
