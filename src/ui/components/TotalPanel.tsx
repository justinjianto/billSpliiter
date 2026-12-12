import { useEffect, useState } from 'react';
import {
  centsToInputString,
  formatCents,
  parseDollarsToCents,
} from '../../domain/money';
import type {
  Cents,
  ChargeUnit,
  SplitResult,
  TaxTipConfig,
  TotalInputMode,
} from '../../domain/types';

interface TotalPanelProps {
  totalMode: TotalInputMode;
  finalTotalCents: Cents | null;
  taxTip: TaxTipConfig;
  split: SplitResult;
  onModeChange: (mode: TotalInputMode) => void;
  onFinalTotalChange: (cents: Cents | null) => void;
  onTaxTipChange: (next: TaxTipConfig) => void;
}

const TIP_PRESETS = [15, 18, 20, 22];

export function TotalPanel({
  totalMode,
  finalTotalCents,
  taxTip,
  split,
  onModeChange,
  onFinalTotalChange,
  onTaxTipChange,
}: TotalPanelProps) {
  const [finalTotalInput, setFinalTotalInput] = useState(() =>
    centsToInputString(finalTotalCents),
  );
  const [taxText, setTaxText] = useState(() =>
    taxTip.taxUnit === 'cents'
      ? centsToInputString(taxTip.taxValue)
      : String(taxTip.taxValue),
  );
  const [tipText, setTipText] = useState(() =>
    taxTip.tipUnit === 'cents'
      ? centsToInputString(taxTip.tipValue)
      : String(taxTip.tipValue),
  );

  // Sync local text inputs when state resets or sample receipt loads
  useEffect(() => {
    const parsedCurrent = parseDollarsToCents(finalTotalInput);
    if (parsedCurrent !== finalTotalCents) {
      setFinalTotalInput(centsToInputString(finalTotalCents));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finalTotalCents]);

  useEffect(() => {
    setTaxText(
      taxTip.taxUnit === 'cents'
        ? centsToInputString(taxTip.taxValue)
        : String(taxTip.taxValue),
    );
  }, [taxTip.taxUnit, taxTip.taxValue]);

  useEffect(() => {
    setTipText(
      taxTip.tipUnit === 'cents'
        ? centsToInputString(taxTip.tipValue)
        : String(taxTip.tipValue),
    );
  }, [taxTip.tipUnit, taxTip.tipValue]);

  const handleFinalTotalInput = (raw: string) => {
    setFinalTotalInput(raw);
    if (raw.trim() === '') {
      onFinalTotalChange(null);
      return;
    }
    const parsed = parseDollarsToCents(raw);
    if (parsed !== null) {
      onFinalTotalChange(parsed);
    }
  };

  const updateChargeValue = (
    field: 'tax' | 'tip',
    raw: string,
    unit: ChargeUnit,
  ) => {
    if (field === 'tax') setTaxText(raw);
    else setTipText(raw);

    if (unit === 'cents') {
      const parsed = parseDollarsToCents(raw) ?? 0;
      onTaxTipChange(
        field === 'tax'
          ? { ...taxTip, taxValue: parsed }
          : { ...taxTip, tipValue: parsed },
      );
    } else {
      const num = Number.parseFloat(raw);
      const safe = Number.isFinite(num) && num >= 0 ? num : 0;
      onTaxTipChange(
        field === 'tax'
          ? { ...taxTip, taxValue: safe }
          : { ...taxTip, tipValue: safe },
      );
    }
  };

  const switchUnit = (field: 'tax' | 'tip', nextUnit: ChargeUnit) => {
    if (field === 'tax' && taxTip.taxUnit !== nextUnit) {
      const nextVal = nextUnit === 'percent' ? 8.875 : split.computedTaxCents;
      onTaxTipChange({ ...taxTip, taxUnit: nextUnit, taxValue: nextVal });
    } else if (field === 'tip' && taxTip.tipUnit !== nextUnit) {
      const nextVal = nextUnit === 'percent' ? 18 : split.computedTipCents;
      onTaxTipChange({ ...taxTip, tipUnit: nextUnit, tipValue: nextVal });
    }
  };

  const handleToggleHelper = () => {
    if (totalMode === 'final_total') {
      onModeChange('tax_and_tip');
    } else {
      // Carry over the computed total when switching back to Final Total mode
      onFinalTotalChange(split.effectiveTotalCents);
      onModeChange('final_total');
    }
  };

  const isHelperMode = totalMode === 'tax_and_tip';

  return (
    <section className="card" aria-labelledby="total-heading">
      <div className="card-header">
        <div>
          <h2 id="total-heading" className="card-title">
            3. Final Receipt Total
          </h2>
          <p className="card-subtitle">
            Each person&apos;s pre-tax share scales proportionally to this total.
          </p>
        </div>

        <label className="toggle-control">
          <input
            type="checkbox"
            checked={isHelperMode}
            onChange={handleToggleHelper}
          />
          <span className="toggle-track" aria-hidden="true">
            <span className="toggle-thumb" />
          </span>
          <span className="toggle-label">Tax &amp; Tip helper</span>
        </label>
      </div>

      {!isHelperMode ? (
        <div className="final-total-body">
          <div className="currency-input-wrap currency-input-lg">
            <span className="currency-prefix" aria-hidden="true">
              $
            </span>
            <input
              type="text"
              inputMode="decimal"
              className="input currency-input"
              placeholder={
                split.itemsSubtotalCents > 0
                  ? centsToInputString(split.itemsSubtotalCents)
                  : '0.00'
              }
              aria-label="Final receipt total amount"
              value={finalTotalInput}
              onChange={(e) => handleFinalTotalInput(e.target.value)}
            />
          </div>

          <div className="total-metrics">
            <div className="metric-box">
              <span className="metric-label">Implied Tax &amp; Tip</span>
              <span className="metric-value mono">
                {formatCents(split.extrasCents, { showSign: true })}
              </span>
            </div>
            <div className="metric-box">
              <span className="metric-label">Multiplier</span>
              <span className="metric-value mono">
                {split.multiplier !== null
                  ? `${split.multiplier.toFixed(3)}×`
                  : '—'}
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div className="helper-grid">
          <div className="helper-field">
            <div className="helper-field-head">
              <label htmlFor="tax-input" className="field-label">
                Tax
              </label>
              <div className="segmented-sm" role="group" aria-label="Tax unit">
                <button
                  type="button"
                  className={taxTip.taxUnit === 'percent' ? 'is-active' : ''}
                  onClick={() => switchUnit('tax', 'percent')}
                >
                  %
                </button>
                <button
                  type="button"
                  className={taxTip.taxUnit === 'cents' ? 'is-active' : ''}
                  onClick={() => switchUnit('tax', 'cents')}
                >
                  $
                </button>
              </div>
            </div>
            <div className="currency-input-wrap">
              <span className="currency-prefix">
                {taxTip.taxUnit === 'cents' ? '$' : '%'}
              </span>
              <input
                id="tax-input"
                type="text"
                inputMode="decimal"
                className="input currency-input"
                value={taxText}
                onChange={(e) =>
                  updateChargeValue('tax', e.target.value, taxTip.taxUnit)
                }
              />
            </div>
            <span className="helper-computed mono">
              = {formatCents(split.computedTaxCents)}
            </span>
          </div>

          <div className="helper-field">
            <div className="helper-field-head">
              <label htmlFor="tip-input" className="field-label">
                Tip <span className="muted">(of subtotal)</span>
              </label>
              <div className="segmented-sm" role="group" aria-label="Tip unit">
                <button
                  type="button"
                  className={taxTip.tipUnit === 'percent' ? 'is-active' : ''}
                  onClick={() => switchUnit('tip', 'percent')}
                >
                  %
                </button>
                <button
                  type="button"
                  className={taxTip.tipUnit === 'cents' ? 'is-active' : ''}
                  onClick={() => switchUnit('tip', 'cents')}
                >
                  $
                </button>
              </div>
            </div>
            <div className="currency-input-wrap">
              <span className="currency-prefix">
                {taxTip.tipUnit === 'cents' ? '$' : '%'}
              </span>
              <input
                id="tip-input"
                type="text"
                inputMode="decimal"
                className="input currency-input"
                value={tipText}
                onChange={(e) =>
                  updateChargeValue('tip', e.target.value, taxTip.tipUnit)
                }
              />
            </div>
            <div className="tip-presets">
              {TIP_PRESETS.map((pct) => (
                <button
                  key={pct}
                  type="button"
                  className={`preset-btn ${
                    taxTip.tipUnit === 'percent' && taxTip.tipValue === pct
                      ? 'is-active'
                      : ''
                  }`}
                  onClick={() =>
                    onTaxTipChange({
                      ...taxTip,
                      tipUnit: 'percent',
                      tipValue: pct,
                    })
                  }
                >
                  {pct}%
                </button>
              ))}
            </div>
            <span className="helper-computed mono">
              = {formatCents(split.computedTipCents)}
            </span>
          </div>

          <div className="helper-total-bar">
            <span>Calculated Final Total</span>
            <strong className="mono">
              {formatCents(split.effectiveTotalCents)}
            </strong>
          </div>
        </div>
      )}
    </section>
  );
}
