import { useState, type FormEvent } from 'react';
import {
  centsToInputString,
  formatCents,
  parseDollarsToCents,
} from '../../domain/money';
import type { Cents, LineItem, Person } from '../../domain/types';
import { getPersonColor } from '../colors';

interface ItemListProps {
  items: LineItem[];
  people: Person[];
  subtotalCents: Cents;
  unassignedItemIds: string[];
  lowConfidenceItemIds: string[];
  onAddItem: (name: string, priceCents: Cents) => void;
  onUpdateItem: (id: string, updates: { name?: string; priceCents?: Cents }) => void;
  onRemoveItem: (id: string) => void;
  onToggleAssignee: (itemId: string, personId: string) => void;
  onToggleAllAssignees: (itemId: string) => void;
}

export function ItemList({
  items,
  people,
  subtotalCents,
  unassignedItemIds,
  lowConfidenceItemIds,
  onAddItem,
  onUpdateItem,
  onRemoveItem,
  onToggleAssignee,
  onToggleAllAssignees,
}: ItemListProps) {
  const [itemName, setItemName] = useState('');
  const [priceText, setPriceText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [editingPriceText, setEditingPriceText] = useState('');

  const unassignedSet = new Set(unassignedItemIds);
  const lowConfSet = new Set(lowConfidenceItemIds);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsedCents = parseDollarsToCents(priceText);
    if (parsedCents === null) {
      setError('Enter a valid non-negative price (e.g. 14.50).');
      return;
    }

    const label = itemName.trim() || `Item ${items.length + 1}`;
    onAddItem(label, parsedCents);
    setItemName('');
    setPriceText('');
    setError(null);
  };

  const commitPriceEdit = (item: LineItem) => {
    const parsed = parseDollarsToCents(editingPriceText);
    setEditingPriceId(null);
    if (parsed !== null && parsed !== item.priceCents) {
      onUpdateItem(item.id, { priceCents: parsed });
    }
  };

  return (
    <section className="card" aria-labelledby="items-heading">
      <div className="card-header">
        <div>
          <h2 id="items-heading" className="card-title">
            2. Receipt Items
          </h2>
          <p className="card-subtitle">
            Enter pre-tax item prices and tap who shared each item.
          </p>
        </div>
        <span className="count-pill">{items.length}</span>
      </div>

      <form className="item-add-form" onSubmit={handleSubmit}>
        <input
          type="text"
          className="input item-name-input"
          placeholder="Item name (optional)"
          aria-label="Item name"
          value={itemName}
          onChange={(e) => setItemName(e.target.value)}
        />
        <div className="currency-input-wrap">
          <span className="currency-prefix" aria-hidden="true">
            $
          </span>
          <input
            type="text"
            inputMode="decimal"
            className="input currency-input"
            placeholder="0.00"
            aria-label="Item price"
            value={priceText}
            onChange={(e) => {
              setPriceText(e.target.value);
              if (error) setError(null);
            }}
          />
        </div>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={priceText.trim() === ''}
        >
          + Add
        </button>
      </form>

      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}

      {items.length === 0 ? (
        <p className="empty-hint">
          No items yet. Add each line item from the receipt above.
        </p>
      ) : (
        <div className="items-stack" role="list" aria-label="Receipt items">
          {items.map((item) => {
            const isUnassigned = unassignedSet.has(item.id) && people.length > 0;
            const isLowConf = lowConfSet.has(item.id);
            const allAssigned =
              people.length > 0 &&
              people.every((p) => item.assigneeIds.includes(p.id));
            const assignedCount = item.assigneeIds.length;

            return (
              <div
                key={item.id}
                role="listitem"
                className={`item-row ${isUnassigned ? 'item-row-unassigned' : ''}`}
              >
                <div className="item-top-line">
                  <div className="item-name-col">
                    <input
                      type="text"
                      className="item-inline-name"
                      value={item.name}
                      aria-label={`Edit name for ${item.name}`}
                      onChange={(e) =>
                        onUpdateItem(item.id, { name: e.target.value })
                      }
                    />
                    {item.source === 'ai_ocr' && (
                      <span
                        className={`meta-badge ${isLowConf ? 'meta-badge-warn' : ''}`}
                        title={item.rawText ? `Raw: ${item.rawText}` : undefined}
                      >
                        {isLowConf ? 'Review AI' : 'AI'}
                      </span>
                    )}
                    {isUnassigned && (
                      <span className="meta-badge meta-badge-warn">
                        Unassigned
                      </span>
                    )}
                  </div>

                  <div className="item-price-actions">
                    {editingPriceId === item.id ? (
                      <div className="currency-input-wrap currency-input-sm">
                        <span className="currency-prefix">$</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          className="input currency-input"
                          value={editingPriceText}
                          autoFocus
                          aria-label={`Edit price for ${item.name}`}
                          onChange={(e) => setEditingPriceText(e.target.value)}
                          onBlur={() => commitPriceEdit(item)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitPriceEdit(item);
                            if (e.key === 'Escape') setEditingPriceId(null);
                          }}
                        />
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="item-price-btn mono"
                        onClick={() => {
                          setEditingPriceId(item.id);
                          setEditingPriceText(centsToInputString(item.priceCents));
                        }}
                        title="Click to edit price"
                      >
                        {formatCents(item.priceCents)}
                      </button>
                    )}

                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => onRemoveItem(item.id)}
                      aria-label={`Delete ${item.name}`}
                      title="Delete item"
                    >
                      ×
                    </button>
                  </div>
                </div>

                {people.length > 0 && (
                  <div className="assignee-row">
                    <button
                      type="button"
                      className={`assign-pill assign-pill-all ${allAssigned ? 'is-active' : ''}`}
                      onClick={() => onToggleAllAssignees(item.id)}
                      aria-pressed={allAssigned}
                    >
                      All
                    </button>

                    {people.map((person) => {
                      const active = item.assigneeIds.includes(person.id);
                      const color = getPersonColor(person.colorIndex);

                      return (
                        <button
                          key={person.id}
                          type="button"
                          className="assign-pill"
                          aria-pressed={active}
                          onClick={() => onToggleAssignee(item.id, person.id)}
                          style={
                            active
                              ? {
                                  backgroundColor: color.activeBg,
                                  borderColor: color.activeBg,
                                  color: color.activeText,
                                }
                              : {
                                  backgroundColor: '#ffffff',
                                  borderColor: '#cbd5e1',
                                  color: '#475569',
                                }
                          }
                        >
                          <span
                            className="pill-dot"
                            style={{
                              backgroundColor: active ? '#ffffff' : color.dot,
                            }}
                            aria-hidden="true"
                          />
                          {person.name}
                        </button>
                      );
                    })}

                    {assignedCount > 1 && (
                      <span className="split-hint mono">
                        ÷{assignedCount}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="subtotal-footer">
        <span className="subtotal-label">Items Subtotal (pre-tax)</span>
        <span className="subtotal-value mono">{formatCents(subtotalCents)}</span>
      </div>
    </section>
  );
}
