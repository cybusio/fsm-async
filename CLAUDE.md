# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- Run the full test suite: `npm test` (Mocha, tests in `test/`)
- Run a single test file: `./node_modules/.bin/mocha test/StateMachineTest.js`
- Run tests matching a name: `./node_modules/.bin/mocha test --grep "duplicate"`
- Run the runnable example: `npm run example` (executes `examples/main.js`)

There is no build step or linter configured; `index.js` re-exports `lib/StateMachine.js` directly.

## Architecture

`fsm-async` is a single-class library: `lib/StateMachine.js` defines a `StateMachine` that extends Node's `EventEmitter`. Consumers subclass it and pass a transition table (`{ initial, transitions: [{ ev, from, to }] }`) to `super()`. Everything else is generated dynamically in the `_init()` constructor path.

Key mechanics to understand before editing `StateMachine.js`:

- **Dynamic method injection.** For every unique event name in the table, `_init()` attaches an `async` function of that name to the instance (e.g. `ev: 'connect'` → `instance.connect()`). Calling it drives the transition. These methods do not exist statically — they are created at construction time.

- **Row grouping by event name.** A single event may legally appear on multiple rows with different `from`/`to` states. Rows are grouped by `ev` into a `Map`; at call time the correct row is resolved from the *current* state, preferring an exact `from` match over a `'*'` wildcard row. This "resolve at call time" design is the fix for CC-3638 (the duplicate-event bug) — do not revert to binding one row per event, or earlier duplicate rows are silently dropped.

- **Life-cycle callbacks.** Naming convention in `_renameToCallback()`: state/event `foo` → optional user-defined method `onFoo`; a leading underscore (`_foo`, conventionally internal events) → `_onFoo`. Every target state gets a no-op `on<State>` unless the subclass defines one. On a transition, `on<Event>` runs first, then `on<State>`, both awaited.

- **Ordering contract (2.3.0+).** The order is strict and load-bearing: update `_state` → `await on<Event>` → `await on<State>` → **then** `emit('state', ...)`. The external `state` event fires only *after* the life-cycle functions complete. Chained internal transitions triggered inside `on<State>` therefore resolve before observers see the state. `test/fixtures/OrderingClass.js` locks this contract; the `describe.skip(...)` block in the test file documents the obsolete pre-2.3.0 order and is kept only as historical reference.

- **Async waiting utilities.** `waitUntilStateEnters` / `waitUntilStateLeaves` return promises resolved by the `state` event, with an optional timeout implemented via `_timeout()` (a `Promise.race` that rejects on expiry). `getState()`, `onStateChange()`, and `onInvalidTransition()` round out the public API. Unmatched events emit `invalidTransition` rather than throwing.

## Test layout

Tests live in `test/StateMachineTest.js` and drive fixture subclasses in `test/fixtures/` (`TestClass` — general behavior incl. `'*'` wildcards; `DuplicateEventClass` — the CC-3638 duplicate-event scenario; `OrderingClass` — the 2.3.0 ordering contract). When adding behavior, prefer adding a focused fixture that models the scenario over expanding an existing one.
