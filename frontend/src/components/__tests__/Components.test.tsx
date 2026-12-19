import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import React from 'react';
import { TicketResult } from '../TicketResult';
import { TrainCombobox } from '../TrainCombobox';
import { AlertStrip } from '../AlertStrip';
import type { ConnectionCheckResponse } from '../../api/client';

afterEach(() => {
  cleanup();
});

function makeResult(verdict: ConnectionCheckResponse['verdict'], marginMin: number, isPatchy = false): ConnectionCheckResponse {
  return {
    verdict,
    marginMin,
    bufferMin: marginMin + 10,
    minutesNeeded: 10,
    scheduledArrivalA: '03:45',
    actualArrivalA: '04:05',
    arrivalDayOffset: 1,
    departureB: '04:30',
    delayA: 20,
    delayB: 0,
    uncertaintyRange: '03:58–04:15',
    confidence: isPatchy ? 'low' : 'medium',
    dataFreshness: isPatchy ? '22 min ago' : '2 min ago',
    source: 'simulated',
    isPatchy,
    trainAName: 'Prayagraj Express',
    trainBName: 'Mathura Patna Express',
    trainAStops: [],
    nextOptions: [],
    bestNextOption: null,
  };
}

describe('TicketResult', () => {
  it('renders all four verdicts in English and Hindi with simulated data badge', () => {
    const cases: Array<[ConnectionCheckResponse['verdict'], number, RegExp]> = [
      ['SAFE', 25, /आराम से मिल जाएगी/],
      ['TIGHT', 8, /समय कम है/],
      ['AT RISK', 2, /कनेक्शन ख़तरे में है/],
      ['MISSED', -11, /छूट सकती है/],
    ];

    for (const [verdict, margin, hiRegex] of cases) {
      const { unmount } = render(
        <TicketResult data={makeResult(verdict, margin)} trainANo="12418" trainBNo="13238" lang="en" />
      );
      expect(screen.getByText(verdict)).toBeTruthy();
      expect(screen.getByText(/Simulated delay data/i)).toBeTruthy();
      unmount();

      const { unmount: unmountHi } = render(
        <TicketResult data={makeResult(verdict, margin)} trainANo="12418" trainBNo="13238" lang="hi" />
      );
      expect(screen.getByText(hiRegex)).toBeTruthy();
      unmountHi();
    }
  });

  it('shows stale data freshness and uncertainty range when data is patchy', () => {
    render(<TicketResult data={makeResult('AT RISK', 3, true)} trainANo="12418" trainBNo="13238" lang="en" />);
    expect(screen.getByText(/22 min ago/i)).toBeTruthy();
    expect(screen.getByText(/03:58–04:15/)).toBeTruthy();
  });
});

describe('TrainCombobox', () => {
  it('renders options and calls onSelect when clicked', () => {
    const onSelect = vi.fn();
    render(
      <TrainCombobox
        id="train-a"
        label="Train A"
        placeholder="Search train"
        selectedTrain={null}
        fixedOptions={[
          { number: '12418', name: 'Prayagraj Express', route: 'NDLS to PRYJ' },
          { number: '12302', name: 'Howrah Rajdhani', route: 'NDLS to HWH' },
        ]}
        onSelect={onSelect}
      />
    );

    const input = screen.getByPlaceholderText('Search train');
    fireEvent.focus(input);
    const opt = screen.getByText(/Prayagraj Express/i);
    fireEvent.mouseDown(opt);
    fireEvent.click(opt);
    expect(onSelect).toHaveBeenCalledWith('12418');
  });
});

describe('AlertStrip', () => {
  it('validates invalid email on submit and shows privacy note', () => {
    render(
      <AlertStrip
        trainA="12418"
        trainB="13238"
        changeStation="CNB"
        destination="LKO"
        minutesNeeded={10}
        onEventRefresh={() => {}}
      />
    );
    expect(screen.getByText(/We store only your masked email/i)).toBeTruthy();

    const emailInput = screen.getByLabelText(/Email address for SNS alert/i);
    fireEvent.change(emailInput, { target: { value: 'bad-email' } });
    fireEvent.submit(emailInput.closest('form')!);
    expect(screen.getByRole('status').textContent).toMatch(/valid email/i);
  });
});
