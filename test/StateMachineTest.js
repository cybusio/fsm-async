'use strict'
/* global describe, it */

const chai = require('chai')
const assert = chai.assert
const TestClass = require('./fixtures/TestClass')
const DuplicateEventClass = require('./fixtures/DuplicateEventClass')
const OrderingClass = require('./fixtures/OrderingClass')

// NOTE: The suite below is skipped on purpose. It was written for the pre-2.3.0
// ordering, where the 'state' event was emitted *before* the on<event>/on<state>
// life-cycle functions, so intermediate states of a chained transition were
// observable. Since 2.3.0 the life-cycle functions run first and the 'state'
// event is emitted afterwards, which makes several of these assertions obsolete
// (they encode the old behavior). It is kept verbatim as a historical reference
// only; the active, 2.3.0-correct coverage lives in the describe() blocks that
// follow.
describe.skip('A TestClass which extends StateMachine (pre-2.3.0 reference)', () => {
  let testClass
  let invalidTransition = {}
  let seenStates = []
  const seenReasonAndStates = new Map()

  it('should properly instantiate', () => {
    testClass = new TestClass()
    assert.isObject(testClass)
  })

  describe('A TestClass instance', () => {
    it('should allow to register "onStateChange()" callback', () => {
      testClass.on('state', (state, reason) => {
        seenStates.push(state)
        seenReasonAndStates.set(state, reason)
      })
    })
    it('should allow to register "onInvalidTransition()" callback', () => {
      testClass.on('invalidTransition', (event, state) => {
        invalidTransition = { event, state }
      })
    })
    it('should be in the correct initial state', () => {
      assert.equal(testClass.getState(), 'Alfa')
    })
    it('should have all transition-table events as own functions', () => {
      assert.isFunction(testClass.toBravo)
      assert.isFunction(testClass._toBravoDone)
      assert.isFunction(testClass.toAlfa)
      assert.isFunction(testClass._toAlfaDone)
      assert.isFunction(testClass.forceToAlfa)
      assert.isFunction(testClass.forceToCharlie)
      assert.isFunction(testClass.allowedInCharlie)
      assert.isFunction(testClass.alsoAllowedInCharlie)
    })
  })

  describe('Calling the "toBravo()" event', () => {
    it('should transition the state to Bravo', async () => {
      await testClass.toBravo('fakePayload')
      assert.equal(testClass.getState(), 'Bravo')
    })
    it('should have forwarded the payload', () => {
      assert.equal(testClass.bravoParam, 'fakePayload')
      assert.equal(seenReasonAndStates.get('AlmostBravo'), 'fakePayload') // forwarded to the on(state) listener
      assert(seenReasonAndStates.has('Bravo'))
      assert.isUndefined(seenReasonAndStates.get('Bravo')) // but not forwarded to here
    })
    it('should have reported about to state changes through the callback', () => {
      assert.deepEqual(['AlmostBravo', 'Bravo'], seenStates)
      seenStates = []
    })
  })

  describe('Calling the "toBravo()" event again', () => {
    it('should trigger "onInvalidTransition()" but not the "onStateChanged()" callback', async () => {
      await testClass.toBravo('anotherFakePayload')
      assert.deepEqual({ event: 'toBravo', state: 'Bravo' }, invalidTransition)
      assert.deepEqual([], seenStates)
    })
    it('should leave the current state and the payload unchanged', () => {
      assert.equal(testClass.getState(), 'Bravo')
      assert.equal(testClass.bravoParam, 'fakePayload')
    })
  })

  describe('A non-awaited valid "toAlpha()" event', () => {
    it('should trigger the "onStateChange()" callback at first', async () => {
      testClass.toAlfa().catch(err => { throw err })
      assert.deepEqual(['AlmostAlfa'], seenStates)
      assert.equal(testClass.getState(), 'AlmostAlfa')
      seenStates = []
    })
    it('should allow the "toBravo()" event again, once Alpha is reached', async () => {
      await testClass.waitUntilStateEnters('Alfa')
      assert.equal(testClass.getState(), 'Alfa')
      assert.deepEqual(['Alfa'], seenStates)
      await testClass.toBravo('secondFakePayload')
      assert.equal(testClass.getState(), 'Bravo')
      assert.equal(testClass.bravoParam, 'secondFakePayload')
    })
  })

  // TODO improve this
  describe('waitUntilStateEnters', () => {
    it('should throw exception if timeout is reached', async () => {
      testClass.toAlfa().catch(err => { throw err })
      try {
        await testClass.waitUntilStateEnters('Alfa', 490)
        assert.isTrue(false)
      } catch (err) {
        assert.equal(err.message, 'operation timed out')
      }
    })
  })

  describe('A "*" should allow event triggers from any state', () => {
    it('the forceTo events should bring us to the target state no matter what', async () => {
      await testClass.forceToCharlie()
      assert.equal(testClass.getState(), 'Charlie')
      await testClass.forceToAlfa()
      assert.equal(testClass.getState(), 'Alfa')
      await testClass.forceToCharlie()
      assert.equal(testClass.getState(), 'Charlie')
    })
  })

  describe('Multiple events for same from-state', () => {
    it('should allow to transit to same target-state but using different events', async () => {
      await testClass.allowedInCharlie()
      assert.equal(testClass.getState(), 'Charlie')
      await testClass.alsoAllowedInCharlie()
      assert.equal(testClass.getState(), 'Charlie')
    })
  })
})

describe('State transitions', () => {
  it('should start in the initial state', () => {
    const machine = new TestClass()
    assert.equal(machine.getState(), 'Alfa')
  })

  it('should expose every transition-table event as an own function', () => {
    const machine = new TestClass()
    const events = ['toBravo', '_toBravoDone', 'toAlfa', '_toAlfaDone',
      'forceToAlfa', 'forceToCharlie', 'allowedInCharlie', 'alsoAllowedInCharlie']
    events.forEach(ev => assert.isFunction(machine[ev]))
  })

  it('should reach the final state when an awaited event chains further transitions', async () => {
    const machine = new TestClass()

    // onAlmostBravo() internally triggers _toBravoDone(); awaiting toBravo()
    // must resolve only once the whole chain settles in the final state.
    await machine.toBravo()

    assert.equal(machine.getState(), 'Bravo')
  })

  it('should emit invalidTransition and keep the state for a disallowed event', async () => {
    const machine = new TestClass()
    await machine.toBravo()
    let seen
    machine.on('invalidTransition', (event, state) => {
      seen = { event, state }
    })

    await machine.toBravo()

    assert.deepEqual(seen, { event: 'toBravo', state: 'Bravo' })
    assert.equal(machine.getState(), 'Bravo')
  })
})

describe('Wildcard and multiple events per from-state', () => {
  it('should allow a "*" event to trigger from any state', async () => {
    const machine = new TestClass()
    await machine.forceToCharlie()
    assert.equal(machine.getState(), 'Charlie')
    await machine.forceToAlfa()
    assert.equal(machine.getState(), 'Alfa')
  })

  it('should allow different events that share the same from-state', async () => {
    const machine = new TestClass()
    await machine.forceToCharlie()
    await machine.allowedInCharlie()
    assert.equal(machine.getState(), 'Charlie')
    await machine.alsoAllowedInCharlie()
    assert.equal(machine.getState(), 'Charlie')
  })
})

describe('Duplicate event names for different from-states (CC-3638)', () => {
  let machine

  it('should properly instantiate', () => {
    machine = new DuplicateEventClass()
    assert.equal(machine.getState(), 'disabled')
  })

  it('should select the "enabled -> disabling" row when disabling from "enabled"', async () => {
    await machine.enable()
    await machine._enableDone()
    assert.equal(machine.getState(), 'enabled')

    await machine.disable()

    // The bug caused this to jump straight to 'disabled', firing 'onDisabled'
    assert.equal(machine.getState(), 'disabling')
    assert.deepEqual(machine.firedHooks, ['onDisabling'])
  })

  it('should still select the "enabling -> disabled" row when disabling from "enabling"', async () => {
    const other = new DuplicateEventClass()
    await other.enable()
    assert.equal(other.getState(), 'enabling')

    await other.disable()

    assert.equal(other.getState(), 'disabled')
    assert.deepEqual(other.firedHooks, ['onDisabled'])
  })

  it('should report an invalid transition when no row matches the current state', async () => {
    const fresh = new DuplicateEventClass()
    let seen
    fresh.on('invalidTransition', (event, state) => {
      seen = { event, state }
    })
    assert.equal(fresh.getState(), 'disabled')

    // 'disable' has no row with from === 'disabled'
    await fresh.disable()

    assert.equal(fresh.getState(), 'disabled')
    assert.deepEqual(seen, { event: 'disable', state: 'disabled' })
  })
})

describe('2.3.0 life-cycle ordering (on<event>/on<state> before the "state" event)', () => {
  it('should run on<event> then on<state> then notify "state" listeners', async () => {
    const machine = new OrderingClass()
    machine.on('state', () => machine.calls.push('listener'))

    await machine.go()

    assert.equal(machine.getState(), 'running')
    assert.deepEqual(machine.calls, ['onEvent', 'onState', 'listener'])
  })

  it('should forward event arguments to on<event>, on<state> and "state" listeners', async () => {
    const machine = new OrderingClass()
    let listenerArg
    machine.on('state', (state, arg) => { listenerArg = arg })

    await machine.go('payload')

    assert.equal(machine.receivedArgs.onEvent, 'payload')
    assert.equal(machine.receivedArgs.onState, 'payload')
    assert.equal(listenerArg, 'payload')
  })

  it('should resolve waitUntilStateEnters only after the on<state> hook completed', async () => {
    const machine = new OrderingClass()

    // Start waiting while still in 'idle' so the resolution is driven by the
    // 'state' event (emitted after the hooks), not by the early state update.
    const entered = machine.waitUntilStateEnters('running')
    machine.go().catch(err => { throw err })

    await entered

    assert.equal(machine.getState(), 'running')
    assert.isTrue(machine.setupDone)
  })

  it('should not separately emit the intermediate state of a chained transition', async () => {
    const machine = new TestClass()
    const seen = []
    machine.on('state', state => seen.push(state))

    // onAlmostBravo() chains into _toBravoDone() before toBravo() emits its own
    // state, so under the 2.3.0 ordering listeners never observe 'AlmostBravo'.
    await machine.toBravo()

    assert.notInclude(seen, 'AlmostBravo')
    assert.include(seen, 'Bravo')
  })
})

describe('waitUntilState* utilities', () => {
  it('should return immediately from waitUntilStateEnters when already in the state', async () => {
    const machine = new DuplicateEventClass() // starts in 'disabled'
    await machine.waitUntilStateEnters('disabled')
    assert.equal(machine.getState(), 'disabled')
  })

  it('should throw when waitUntilStateEnters times out', async () => {
    const machine = new OrderingClass() // stays in 'idle'; 'running' is never triggered
    try {
      await machine.waitUntilStateEnters('running', 30)
      assert.fail('expected waitUntilStateEnters to time out')
    } catch (err) {
      assert.equal(err.message, 'operation timed out')
    }
  })

  it('should return immediately from waitUntilStateLeaves when already out of the state', async () => {
    const machine = new DuplicateEventClass() // in 'disabled', not in 'enabled'
    await machine.waitUntilStateLeaves('enabled')
    assert.equal(machine.getState(), 'disabled')
  })

  it('should resolve waitUntilStateLeaves once the current state is left', async () => {
    const machine = new DuplicateEventClass() // in 'disabled'

    // Start waiting while still in 'disabled', then transition away from it.
    const left = machine.waitUntilStateLeaves('disabled')
    machine.enable().catch(err => { throw err }) // 'disabled' -> 'enabling'

    await left

    assert.notEqual(machine.getState(), 'disabled')
  })
})
