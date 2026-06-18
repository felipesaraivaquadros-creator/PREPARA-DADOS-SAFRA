/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AutoCompleteRules } from '../types';
import { Settings, Plus, Search, Trash2, Edit2, Check, X, ShieldAlert } from 'lucide-react';

interface RulesManagerProps {
  rules: AutoCompleteRules;
  onUpdateRules: (newRules: AutoCompleteRules) => void;
  onApplyRulesToWorkspace: () => void;
}

type TabType = 'motoristas' | 'destinatarios' | 'cidades' | 'fazendas' | 'contratos';

export default function RulesManager({ rules, onUpdateRules, onApplyRulesToWorkspace }: RulesManagerProps) {
  const [activeTab, setActiveTab] = useState<TabType>('motoristas');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Adding state
  const [newKey, setNewKey] = useState('');
  const [newVal, setNewVal] = useState('');
  const [newExtra, setNewExtra] = useState(''); // Extra field for compound rules (e.g., Safra for Fazenda)

  // Editing state
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');

  const clearForm = () => {
    setNewKey('');
    setNewVal('');
    setNewExtra('');
  };

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKey.trim() || !newVal.trim()) return;

    const nextRules = { ...rules };

    if (activeTab === 'motoristas') {
      nextRules.motoristas = {
        ...nextRules.motoristas,
        [newKey.trim().toUpperCase()]: newVal.trim(),
      };
    } else if (activeTab === 'destinatarios') {
      nextRules.destinatarios = {
        ...nextRules.destinatarios,
        [newKey.trim()]: newVal.trim(),
      };
    } else if (activeTab === 'cidades') {
      nextRules.cidadesEntrega = {
        ...nextRules.cidadesEntrega,
        [newKey.trim()]: newVal.trim(),
      };
    } else if (activeTab === 'fazendas') {
      if (!newExtra.trim()) return;
      const compoundKey = `${newKey.trim()}|${newExtra.trim()}`;
      nextRules.fazendas = {
        ...nextRules.fazendas,
        [compoundKey]: newVal.trim(),
      };
    } else if (activeTab === 'contratos') {
      // In Contracts tab, we can enter both ncontrato and precofrete
      // We will save to both ncontratos and precosFrete dictionaries!
      nextRules.ncontratos = {
        ...nextRules.ncontratos,
        [newKey.trim()]: newVal.trim(),
      };
      if (newExtra.trim()) {
        nextRules.precosFrete = {
          ...nextRules.precosFrete,
          [newKey.trim()]: newExtra.trim(),
        };
      }
    }

    onUpdateRules(nextRules);
    clearForm();
  };

  const handleDeleteRule = (keyToDelete: string) => {
    const nextRules = { ...rules };

    if (activeTab === 'motoristas') {
      const nextMap = { ...nextRules.motoristas };
      delete nextMap[keyToDelete];
      nextRules.motoristas = nextMap;
    } else if (activeTab === 'destinatarios') {
      const nextMap = { ...nextRules.destinatarios };
      delete nextMap[keyToDelete];
      nextRules.destinatarios = nextMap;
    } else if (activeTab === 'cidades') {
      const nextMap = { ...nextRules.cidadesEntrega };
      delete nextMap[keyToDelete];
      nextRules.cidadesEntrega = nextMap;
    } else if (activeTab === 'fazendas') {
      const nextMap = { ...nextRules.fazendas };
      delete nextMap[keyToDelete];
      nextRules.fazendas = nextMap;
    } else if (activeTab === 'contratos') {
      const nextNContratos = { ...nextRules.ncontratos };
      const nextPrecos = { ...nextRules.precosFrete };
      delete nextNContratos[keyToDelete];
      delete nextPrecos[keyToDelete];
      nextRules.ncontratos = nextNContratos;
      nextRules.precosFrete = nextPrecos;
    }

    onUpdateRules(nextRules);
  };

  const handleStartEdit = (key: string, val: string) => {
    setEditingKey(key);
    setEditingValue(val);
  };

  const handleCancelEdit = () => {
    setEditingKey(null);
    setEditingValue('');
  };

  const handleSaveEdit = (key: string) => {
    if (!editingValue.trim()) return;
    const nextRules = { ...rules };

    if (activeTab === 'motoristas') {
      nextRules.motoristas = { ...nextRules.motoristas, [key]: editingValue.trim() };
    } else if (activeTab === 'destinatarios') {
      nextRules.destinatarios = { ...nextRules.destinatarios, [key]: editingValue.trim() };
    } else if (activeTab === 'cidades') {
      nextRules.cidadesEntrega = { ...nextRules.cidadesEntrega, [key]: editingValue.trim() };
    } else if (activeTab === 'fazendas') {
      nextRules.fazendas = { ...nextRules.fazendas, [key]: editingValue.trim() };
    } else if (activeTab === 'contratos') {
      // Edit ncontrato
      nextRules.ncontratos = { ...nextRules.ncontratos, [key]: editingValue.trim() };
    }

    onUpdateRules(nextRules);
    setEditingKey(null);
    setEditingValue('');
  };

  // Build rows based on active tab
  const getTabRows = () => {
    const list: { key: string; displayKey: string; extraKey?: string; value: string; secondValue?: string }[] = [];

    if (activeTab === 'motoristas') {
      Object.entries(rules.motoristas).forEach(([k, v]) => {
        list.push({ key: k, displayKey: k, value: v });
      });
    } else if (activeTab === 'destinatarios') {
      Object.entries(rules.destinatarios).forEach(([k, v]) => {
        list.push({ key: k, displayKey: k, value: v });
      });
    } else if (activeTab === 'cidades') {
      Object.entries(rules.cidadesEntrega).forEach(([k, v]) => {
        list.push({ key: k, displayKey: k, value: v });
      });
    } else if (activeTab === 'fazendas') {
      Object.entries(rules.fazendas).forEach(([k, v]) => {
        const parts = k.split('|');
        list.push({
          key: k,
          displayKey: parts[0] || k,
          extraKey: parts[1] || '',
          value: v,
        });
      });
    } else if (activeTab === 'contratos') {
      // Contracts may have ncontrato and precofrete
      const unionKeys = new Set([...Object.keys(rules.ncontratos), ...Object.keys(rules.precosFrete)]);
      unionKeys.forEach(k => {
        list.push({
          key: k,
          displayKey: k,
          value: rules.ncontratos[k] || '',
          secondValue: (rules.precosFrete[k] || '').toString(),
        });
      });
    }

    // Filter list
    return list.filter(item => {
      const q = searchQuery.toLowerCase().trim();
      if (!q) return true;
      return (
        item.displayKey.toLowerCase().includes(q) ||
        (item.extraKey || '').toLowerCase().includes(q) ||
        item.value.toLowerCase().includes(q) ||
        (item.secondValue || '').toLowerCase().includes(q)
      );
    });
  };

  const filteredItems = getTabRows();

  return (
    <div className="card bg-white rounded-2xl border border-gray-100 p-6 shadow-xs my-6" id="rules-manager-container">
      <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-gray-100 pb-4 mb-6 gap-4">
        <div>
          <h2 className="text-lg font-semibold text-gray-800 tracking-tight flex items-center gap-2">
            <Settings className="w-5 h-5 text-indigo-500" />
            Configurações de Identificações Salvas
          </h2>
          <p className="text-xs text-gray-400 mt-1">
            Revise, crie ou remova relações automáticas já aprendidas pelo sistema a partir dos seus preenchimentos.
          </p>
        </div>
        <button
          onClick={onApplyRulesToWorkspace}
          className="text-xs font-semibold px-4 py-2 border border-indigo-200 text-indigo-700 rounded-lg bg-indigo-50 hover:bg-indigo-100 transition-all cursor-pointer shadow-xs self-start md:self-center"
        >
          Reaplicar Memorizações no Grid Ativo
        </button>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-gray-100 pb-3 mb-6">
        {[
          { id: 'motoristas', label: 'Placa ➔ Motorista', count: Object.keys(rules.motoristas).length },
          { id: 'destinatarios', label: 'Armazém ➔ Destinatário', count: Object.keys(rules.destinatarios).length },
          { id: 'cidades', label: 'Armazém ➔ Cidade Entrega', count: Object.keys(rules.cidadesEntrega).length },
          { id: 'fazendas', label: 'Talhão + Safra ➔ Fazenda', count: Object.keys(rules.fazendas).length },
          {
            id: 'contratos',
            label: 'Contrato ➔ ncontrato / Frete',
            count: new Set([...Object.keys(rules.ncontratos), ...Object.keys(rules.precosFrete)]).size,
          },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => {
              setActiveTab(tab.id as TabType);
              setSearchQuery('');
              clearForm();
            }}
            className={`text-xs px-3.5 py-2 font-medium rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === tab.id
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-100'
            }`}
          >
            {tab.label}
            <span
              className={`px-1.5 py-0.5 text-[10px] rounded-full font-bold ${
                activeTab === tab.id ? 'bg-indigo-700 text-indigo-100' : 'bg-slate-200 text-slate-500'
              }`}
            >
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* ADD RULE FORM */}
        <div className="bg-slate-50/50 p-5 rounded-xl border border-slate-100 lg:col-span-1 self-start">
          <h3 className="font-semibold text-xs text-slate-700 uppercase tracking-wider mb-4 flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-emerald-600" />
            Adicionar Nova Regra Manual
          </h3>

          <form onSubmit={handleCreateRule} className="space-y-4">
            {activeTab === 'motoristas' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Placa do Veículo</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: ABC1D23 ou ABC-1234"
                    value={newKey}
                    onChange={e => setNewKey(e.target.value)}
                    className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Nome do Motorista</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: João da Silva"
                    value={newVal}
                    onChange={e => setNewVal(e.target.value)}
                    className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </>
            )}

            {activeTab === 'destinatarios' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Armazém Origem</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Silos Central"
                    value={newKey}
                    onChange={e => setNewKey(e.target.value)}
                    className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Destinatário Associado</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Cooperativa Sul Ltda"
                    value={newVal}
                    onChange={e => setNewVal(e.target.value)}
                    className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </>
            )}

            {activeTab === 'cidades' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Armazém Origem</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Silos Central"
                    value={newKey}
                    onChange={e => setNewKey(e.target.value)}
                    className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Cidade de Entrega</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Cascavel - PR"
                    value={newVal}
                    onChange={e => setNewVal(e.target.value)}
                    className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </>
            )}

            {activeTab === 'fazendas' && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Talhão</label>
                    <input
                      type="text"
                      required
                      placeholder="Ex: T04"
                      value={newKey}
                      onChange={e => setNewKey(e.target.value)}
                      className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Safra</label>
                    <input
                      type="text"
                      required
                      placeholder="Ex: 2324"
                      value={newExtra}
                      onChange={e => setNewExtra(e.target.value)}
                      className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Fazenda Correspondente</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Fazenda Bela Vista"
                    value={newVal}
                    onChange={e => setNewVal(e.target.value)}
                    className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </>
            )}

            {activeTab === 'contratos' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Contrato</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: CT-2026-MILHO"
                    value={newKey}
                    onChange={e => setNewKey(e.target.value)}
                    className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">ncontrato (Código)</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: 54930"
                    value={newVal}
                    onChange={e => setNewVal(e.target.value)}
                    className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Preço do Frete (R$)</label>
                  <input
                    type="text"
                    placeholder="Ex: 120.50 (Opcional)"
                    value={newExtra}
                    onChange={e => setNewExtra(e.target.value)}
                    className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-medium py-2 rounded-lg text-xs transition-colors cursor-pointer shadow-xs"
            >
              Inserir Relação Memorizada
            </button>
          </form>
        </div>

        {/* LIST TABLE VIEW */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex bg-slate-50 px-3 py-2.5 rounded-lg items-center gap-2 border border-slate-100">
            <Search className="w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Filtrar regras nesta lista..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="bg-transparent border-none text-slate-700 text-xs w-full focus:outline-none"
            />
            {searchQuery && (
              <X className="w-3.5 h-3.5 text-slate-400 hover:text-slate-600 cursor-pointer" onClick={() => setSearchQuery('')} />
            )}
          </div>

          <div className="border border-slate-100 rounded-xl overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-100 h-9 font-medium">
                <tr>
                  <th className="px-4 py-2 font-medium">Origem / Identificação</th>
                  {activeTab === 'fazendas' && <th className="px-4 py-2 font-medium">Safra</th>}
                  <th className="px-4 py-2 font-medium">Equivalente Atribuído</th>
                  {activeTab === 'contratos' && <th className="px-4 py-2 font-medium">Preço Frete</th>}
                  <th className="px-4 py-2 text-right font-medium pr-5">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 bg-white">
                {filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={activeTab === 'fazendas' || activeTab === 'contratos' ? 4 : 3} className="text-center p-8 text-gray-400">
                      Nenhuma regra cadastrada ou correspondente à busca.
                    </td>
                  </tr>
                ) : (
                  filteredItems.map(item => (
                    <tr key={item.key} className="hover:bg-slate-50/50 group transition-colors h-11">
                      <td className="px-4 py-2 font-mono font-medium text-slate-700">{item.displayKey}</td>
                      {activeTab === 'fazendas' && <td className="px-4 py-2 text-slate-500">{item.extraKey}</td>}
                      
                      <td className="px-4 py-2 text-slate-600 max-w-xs truncate">
                        {editingKey === item.key ? (
                          <input
                            type="text"
                            value={editingValue}
                            onChange={e => setEditingValue(e.target.value)}
                            className="bg-white border border-indigo-400 rounded px-2 py-0.5 w-full text-xs focus:outline-none"
                            autoFocus
                          />
                        ) : (
                          item.value
                        )}
                      </td>

                      {activeTab === 'contratos' && (
                        <td className="px-4 py-2 text-slate-600">{item.secondValue ? `R$ ${item.secondValue}` : '-'}</td>
                      )}

                      <td className="px-4 py-2 text-right pr-5">
                        <div className="flex justify-end gap-1.5 opacity-80 group-hover:opacity-100 transition-opacity">
                          {editingKey === item.key ? (
                            <>
                              <button
                                onClick={() => handleSaveEdit(item.key)}
                                className="p-1 text-emerald-600 bg-emerald-50 rounded hover:bg-emerald-100 cursor-pointer"
                                title="Confirmar"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={handleCancelEdit}
                                className="p-1 text-gray-500 bg-gray-50 rounded hover:bg-gray-100 cursor-pointer"
                                title="Cancelar"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                onClick={() => handleStartEdit(item.key, item.value)}
                                className="p-1 text-indigo-600 bg-indigo-50/50 rounded hover:bg-indigo-100/80 cursor-pointer"
                                title="Editar"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteRule(item.key)}
                                className="p-1 text-rose-600 bg-rose-50/50 rounded hover:bg-rose-100/80 cursor-pointer"
                                title="Excluir"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
