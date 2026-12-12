import { useEffect, useMemo, useState } from 'react';
import { calculateSplit } from '../domain/calculator';
import type { Cents, ReceiptState, TaxTipConfig, TotalInputMode } from '../domain/types';
import { validateReceipt } from '../domain/validator';
import {
  clearReceiptState,
  createEmptyReceiptState,
  createSampleReceiptState,
  loadReceiptState,
  saveReceiptState,
} from '../services/storage';
import { BreakdownPanel } from './components/BreakdownPanel';
import { ItemList } from './components/ItemList';
import { PeopleBar } from './components/PeopleBar';
import { TotalPanel } from './components/TotalPanel';
import { VerificationBanner } from './components/VerificationBanner';

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function App() {
  const [state, setState] = useState<ReceiptState>(() => loadReceiptState());

  useEffect(() => {
    saveReceiptState(state);
  }, [state]);

  // Derived computations only — single source of truth lives in `state`
  const split = useMemo(() => calculateSplit(state), [state]);
  const report = useMemo(() => validateReceipt(state, split), [state, split]);

  const handleAddPerson = (name: string) => {
    setState((prev) => {
      const usedColors = new Set(prev.people.map((p) => p.colorIndex));
      let nextColor = prev.people.length;
      for (let idx = 0; idx < 8; idx++) {
        if (!usedColors.has(idx)) {
          nextColor = idx;
          break;
        }
      }
      return {
        ...prev,
        people: [
          ...prev.people,
          { id: createId('p'), name, colorIndex: nextColor },
        ],
      };
    });
  };

  const handleRenamePerson = (id: string, name: string) => {
    setState((prev) => ({
      ...prev,
      people: prev.people.map((p) => (p.id === id ? { ...p, name } : p)),
    }));
  };

  const handleRemovePerson = (id: string) => {
    setState((prev) => ({
      ...prev,
      people: prev.people.filter((p) => p.id !== id),
      items: prev.items.map((item) => ({
        ...item,
        assigneeIds: item.assigneeIds.filter((assigneeId) => assigneeId !== id),
      })),
    }));
  };

  const handleAddItem = (name: string, priceCents: Cents) => {
    setState((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          id: createId('item'),
          name,
          priceCents,
          assigneeIds: [],
          source: 'manual',
        },
      ],
    }));
  };

  const handleUpdateItem = (
    id: string,
    updates: { name?: string; priceCents?: Cents },
  ) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === id ? { ...item, ...updates } : item,
      ),
    }));
  };

  const handleRemoveItem = (id: string) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.id !== id),
    }));
  };

  const handleToggleAssignee = (itemId: string, personId: string) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((item) => {
        if (item.id !== itemId) return item;
        const exists = item.assigneeIds.includes(personId);
        return {
          ...item,
          assigneeIds: exists
            ? item.assigneeIds.filter((id) => id !== personId)
            : [...item.assigneeIds, personId],
        };
      }),
    }));
  };

  const handleToggleAllAssignees = (itemId: string) => {
    setState((prev) => {
      const allIds = prev.people.map((p) => p.id);
      return {
        ...prev,
        items: prev.items.map((item) => {
          if (item.id !== itemId) return item;
          const allSelected =
            allIds.length > 0 &&
            allIds.every((id) => item.assigneeIds.includes(id));
          return {
            ...item,
            assigneeIds: allSelected ? [] : allIds,
          };
        }),
      };
    });
  };

  const handleModeChange = (totalMode: TotalInputMode) => {
    setState((prev) => ({ ...prev, totalMode }));
  };

  const handleFinalTotalChange = (finalTotalCents: Cents | null) => {
    setState((prev) => ({ ...prev, finalTotalCents }));
  };

  const handleTaxTipChange = (taxTip: TaxTipConfig) => {
    setState((prev) => ({ ...prev, taxTip }));
  };

  const handleLoadSample = () => {
    setState(createSampleReceiptState());
  };

  const handleReset = () => {
    clearReceiptState();
    setState(createEmptyReceiptState());
  };

  const hasData = state.people.length > 0 || state.items.length > 0;

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="top-bar-inner">
          <div className="brand-block">
            <div className="brand-mark" aria-hidden="true">
              ÷
            </div>
            <div>
              <h1 className="brand-title">SplitRight</h1>
              <p className="brand-tagline">
                Proportional receipt splitter · exact cent reconciliation
              </p>
            </div>
          </div>

          <div className="top-actions">
            <input
              type="text"
              className="title-input"
              placeholder="Receipt label (e.g. Friday Dinner)"
              aria-label="Receipt label"
              value={state.title}
              onChange={(e) =>
                setState((prev) => ({ ...prev, title: e.target.value }))
              }
            />
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleLoadSample}
            >
              Load Sample
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={handleReset}
              disabled={!hasData && state.finalTotalCents === null}
            >
              Reset
            </button>
          </div>
        </div>
      </header>

      <main className="workspace-grid">
        <div className="editor-column">
          <PeopleBar
            people={state.people}
            onAddPerson={handleAddPerson}
            onRenamePerson={handleRenamePerson}
            onRemovePerson={handleRemovePerson}
          />

          <ItemList
            items={state.items}
            people={state.people}
            subtotalCents={split.itemsSubtotalCents}
            unassignedItemIds={report.unassignedItemIds}
            lowConfidenceItemIds={report.lowConfidenceItemIds}
            onAddItem={handleAddItem}
            onUpdateItem={handleUpdateItem}
            onRemoveItem={handleRemoveItem}
            onToggleAssignee={handleToggleAssignee}
            onToggleAllAssignees={handleToggleAllAssignees}
          />

          <TotalPanel
            totalMode={state.totalMode}
            finalTotalCents={state.finalTotalCents}
            taxTip={state.taxTip}
            split={split}
            onModeChange={handleModeChange}
            onFinalTotalChange={handleFinalTotalChange}
            onTaxTipChange={handleTaxTipChange}
          />
        </div>

        <div className="summary-column">
          <div className="sticky-summary">
            <VerificationBanner report={report} />
            <BreakdownPanel state={state} split={split} report={report} />
          </div>
        </div>
      </main>
    </div>
  );
}
