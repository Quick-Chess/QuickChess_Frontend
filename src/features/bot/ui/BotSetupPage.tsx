/**
 * /play/computer: the bot setup (#59). Everything shown comes from the catalogue (`GET /bots`):
 * the levels, the custom ranges, the time control. The logic is in model/useBotSetup.ts.
 *
 *   opponent      the character picker (#127): a radio group of characters, "About" for a bio;
 *                 an older server without characters: the plain level cards
 *   colour        White / Random / Black
 *   time control  10 minutes per player (every bot game for now)
 *   Advanced      a disclosure: an exact Elo and a think time instead of a level
 *   Start         → POST /games/bot → /game/<id>
 */
import { useState } from 'react';
import { Link } from 'react-router';
import {
  BOT_TIME_CONTROL,
  type BotCatalog,
  type BotLevel,
  type ColorChoice,
  type Visibility,
  VisibilityChoice,
} from '../../../entities/game/index.ts';
import { Alert, Button, Card, PageHeader, cx } from '../../../shared/ui/index.ts';
import { useBotCatalog } from '../api/botQueries.ts';
import { ELO_STEP, THINK_STEP_MS, defaultCustom, type BotSettings } from '../model/settings.ts';
import { useBotSetup } from '../model/useBotSetup.ts';
import { RefusalNotice } from './RefusalNotice.tsx';
import { StockfishCredit } from './StockfishCredit.tsx';
import { CharacterPicker } from './CharacterPicker.tsx';

export function BotSetupPage() {
  const catalog = useBotCatalog();
  return (
    <section className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title="Play vs computer"
        description={`${minutes(BOT_TIME_CONTROL.initialMs)} minutes per player. You can take back moves.`}
      />
      {catalog.isPending ? (
        <p className="text-ink-subtle" aria-busy="true">
          Loading the levels…
        </p>
      ) : !catalog.data?.enabled ? (
        <Alert tone="warning">
          Games against the computer aren&apos;t available right now.{' '}
          <Link to="/lobby" className="text-accent-strong underline">
            Back to the lobby
          </Link>
        </Alert>
      ) : (
        <BotSetupForm catalog={catalog.data} />
      )}
      <StockfishCredit engineName={catalog.data?.engine?.name} />
    </section>
  );
}

function BotSetupForm({ catalog }: { catalog: BotCatalog }) {
  const setup = useBotSetup(catalog);
  const { settings, setSettings, fieldErrors, refusal } = setup;
  const custom = settings.strength.kind === 'custom';
  const update = (change: Partial<BotSettings>) => setSettings({ ...settings, ...change });
  // Spectators On/Off (backend #201): On unless switched off (#204), never remembered.
  const [visibility, setVisibility] = useState<Visibility>('public');

  return (
    <Card
      as="form"
      onSubmit={(event) => {
        event.preventDefault();
        setup.start(visibility);
      }}
    >
      {catalog.characters.length > 0 ? (
        <CharacterPicker
          characters={catalog.characters}
          level={settings.strength.kind === 'level' ? settings.strength.level : null}
          onChooseLevel={(level) => update({ strength: { kind: 'level', level } })}
          onChooseCustom={
            catalog.custom ? () => update({ strength: defaultCustom(catalog.custom!) }) : undefined
          }
        />
      ) : (
        <fieldset disabled={custom} className="space-y-2">
          <legend className="mb-2 font-semibold">Level</legend>
          {custom && (
            <p className="text-sm text-ink-subtle">Using the exact strength from Advanced.</p>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            {catalog.levels.map((level) => (
              <LevelCard
                key={level.level}
                level={level}
                checked={
                  settings.strength.kind === 'level' && settings.strength.level === level.level
                }
                onChoose={() => update({ strength: { kind: 'level', level: level.level } })}
              />
            ))}
          </div>
          <FieldError message={fieldErrors.level} />
        </fieldset>
      )}
      {catalog.characters.length > 0 && (
        <FieldError message={fieldErrors.level ?? fieldErrors.characterId} />
      )}

      <ColorChoiceGroup
        value={settings.color}
        onChange={(color) => update({ color })}
        error={fieldErrors.color}
      />

      <VisibilityChoice value={visibility} onChange={setVisibility} />

      <p className="text-sm">
        <span className="font-semibold">Time control:</span> {minutes(BOT_TIME_CONTROL.initialMs)}{' '}
        minutes per player
      </p>

      {catalog.custom && (
        <Advanced
          custom={catalog.custom}
          settings={settings}
          onChange={(strength) => update({ strength })}
          fieldErrors={fieldErrors}
          lastLevel={setup.lastLevel}
        />
      )}

      <RefusalNotice refusal={refusal} busySecondsLeft={setup.busySecondsLeft} />

      <Button
        type="submit"
        variant="primary"
        fullWidth
        busy={setup.starting}
        disabled={setup.mustWait}
      >
        {setup.starting ? 'Starting…' : refusal?.kind === 'busy' ? 'Retry' : 'Start game'}
      </Button>
    </Card>
  );
}

function LevelCard(props: { level: BotLevel; checked: boolean; onChoose(): void }) {
  const { level, checked, onChoose } = props;
  return (
    <label
      className={cx(
        'flex cursor-pointer gap-3 rounded-control border px-3 py-2',
        'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent',
        checked ? 'border-accent bg-accent/10' : 'border-line hover:border-ink-subtle',
      )}
    >
      <input
        type="radio"
        name="level"
        value={level.level}
        checked={checked}
        onChange={onChoose}
        className="mt-1 accent-accent"
      />
      <span>
        <span className="block font-medium">
          {level.name}{' '}
          <span className="text-sm font-normal text-ink-subtle">
            {level.approxElo === null ? 'full strength' : `≈${level.approxElo}`}
          </span>
        </span>
        <span className="block text-sm text-ink-muted">{level.description}</span>
      </span>
    </label>
  );
}

const COLORS: { value: ColorChoice; label: string; piece: string }[] = [
  { value: 'white', label: 'White', piece: '♔' },
  { value: 'random', label: 'Random', piece: '?' },
  { value: 'black', label: 'Black', piece: '♚' },
];

function ColorChoiceGroup(props: {
  value: ColorChoice;
  onChange(color: ColorChoice): void;
  error?: string;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 font-semibold">Play as</legend>
      <div className="grid grid-cols-3 gap-2">
        {COLORS.map((option) => (
          <label
            key={option.value}
            className={cx(
              'flex cursor-pointer flex-col items-center gap-1 rounded-control border py-2',
              'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent',
              props.value === option.value ? 'border-accent bg-accent/10' : 'border-line',
            )}
          >
            <input
              type="radio"
              name="color"
              value={option.value}
              checked={props.value === option.value}
              onChange={() => props.onChange(option.value)}
              className="sr-only"
            />
            <span aria-hidden="true" className="text-2xl leading-none">
              {option.piece}
            </span>
            <span className="text-sm">{option.label}</span>
          </label>
        ))}
      </div>
      <FieldError message={props.error} />
    </fieldset>
  );
}

function Advanced(props: {
  custom: NonNullable<BotCatalog['custom']>;
  settings: BotSettings;
  onChange(strength: BotSettings['strength']): void;
  fieldErrors: Record<string, string>;
  /** The level to go back to when Advanced is turned off. */
  lastLevel: number;
}) {
  const { custom, settings, onChange, fieldErrors } = props;
  const strength = settings.strength.kind === 'custom' ? settings.strength : undefined;
  const shown = strength ?? defaultCustom(custom);
  const on = strength !== undefined;
  return (
    <details open={on} className="rounded-control border border-line px-3 py-2">
      <summary className="cursor-pointer font-semibold">Advanced</summary>
      <div className="mt-3 space-y-4">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={on}
            onChange={(event) =>
              onChange(
                event.target.checked
                  ? defaultCustom(custom)
                  : { kind: 'level', level: props.lastLevel },
              )
            }
            className="accent-accent"
          />
          Use an exact strength instead of a level
        </label>
        <Slider
          label="Elo"
          min={custom.eloMin}
          max={custom.eloMax}
          step={ELO_STEP}
          value={shown.kind === 'custom' ? shown.elo : custom.eloMin}
          disabled={!on}
          text={(value) => String(value)}
          onChange={(elo) => strength && onChange({ ...strength, elo })}
          error={fieldErrors.elo}
        />
        <Slider
          label="Think time per move"
          min={custom.thinkMsMin}
          max={custom.thinkMsMax}
          step={THINK_STEP_MS}
          value={shown.kind === 'custom' ? shown.thinkMs : custom.thinkMsDefault}
          disabled={!on}
          text={(value) => `${(value / 1000).toFixed(1)} s`}
          onChange={(thinkMs) => strength && onChange({ ...strength, thinkMs })}
          error={fieldErrors.thinkMs}
        />
      </div>
    </details>
  );
}

function Slider(props: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  disabled: boolean;
  text(value: number): string;
  onChange(value: number): void;
  error?: string;
}) {
  const id = `bot-${props.label.toLowerCase().replace(/\W+/g, '-')}`;
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-sm">
        <label htmlFor={id}>{props.label}</label>
        <output htmlFor={id} className="font-mono">
          {props.text(props.value)}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        disabled={props.disabled}
        aria-valuetext={props.text(props.value)}
        onChange={(event) => props.onChange(Number(event.target.value))}
        className="w-full accent-accent disabled:opacity-50"
      />
      <div className="flex justify-between text-xs text-ink-subtle" aria-hidden="true">
        <span>{props.text(props.min)}</span>
        <span>{props.text(props.max)}</span>
      </div>
      <FieldError message={props.error} />
    </div>
  );
}

function FieldError({ message }: { message?: string }) {
  return message ? (
    <p role="alert" className="text-sm text-red-300">
      {message}
    </p>
  ) : null;
}

const minutes = (ms: number) => Math.round(ms / 60_000);
