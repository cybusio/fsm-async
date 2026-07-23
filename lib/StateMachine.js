const EventEmitter = require('events')

/**
 * Provides state machine functionality to your class.
 *
 * @param {Object} params Information about inner logic of the state machine.
 * @param {string} params.initial Initial state of the machine.
 * @param {Array} params.transitions Array representing rows of a transition table.
 * @param {string} params.transitions[n].ev Name of the event.
 * @param {string} params.transitions[n].from Name of the source state.
 * @param {string} params.transitions[n].to Name of the target state.
 */
class StateMachine extends EventEmitter {

  constructor (params) {
    super()
    this._state = params.initial
    this._transitions = params.transitions
    this._init()
  }

  /**
   * A function callback informing about state changes
   *
   * @callback callback This callback is triggered asynchronously on state change
   * @param {string} The current state the machine is in
   */
  onStateChange (callback) {
    this.on('state', callback)
  }

  /**
   * A function callback informing about invalid event triggers
   * @callback callback Called if an invalid event was triggered
   * @param {string} Name of the (invalid) event causing this callback
   * @param {string} Name of the current state the machine is in
   */
  onInvalidTransition (callback) {
    this.on('invalidTransition', callback)
  }

  /**
   * Return the current state of the machine
   *
   * @return {string} The current state of the machine
   */
  getState () {
    return this._state
  }

  /**
   * Allows asynchronous waiting for a state to enter
   *
   * @param {*} state Name of the state to wait for
   * @param {*} timeout Number of milliseconds after to wait (0 = forever)
   *
   * Note: The function will throw an Error if the timeout is reached
   */
  async waitUntilStateEnters (state, timeout = 0) {
    if (state === this._state) return
    const stateUpdate = new Promise((resolve, reject) => {
      this.on('state', (incomingState) => {
        if (incomingState === state) resolve()
      })
    })
    if (timeout > 0) await this._timeout(stateUpdate, timeout)
    else await stateUpdate
  }

  /**
   * Allows asynchronous waiting for a state to leave
   *
   * @param {*} state Name of the state to wait for
   * @param {*} timeout Number of milliseconds after to wait (0 = forever)
   *
   * Note: The function will throw an Error if the timeout is reached
   */
  async waitUntilStateLeaves (state, timeout = 0) {
    if (state !== this._state) return
    const stateUpdate = new Promise((resolve, reject) => {
      this.on('state', (incomingState) => {
        if (incomingState !== state) resolve()
      })
    })
    if (timeout > 0) await this._timeout(stateUpdate, timeout)
    else await stateUpdate
  }

  _timeout (promise, ms) {
    // Create a promise that rejects in <ms> milliseconds
    const timeout = new Promise((resolve, reject) => {
      const id = setTimeout(() => {
        clearTimeout(id)
        reject(new Error('operation timed out'))
      }, ms)
    })
    // Returns a race between our timeout and the passed in promise
    return Promise.race([promise, timeout])
  }

  _init () {
    // Group all transition rows by event name, preserving their order. A single
    // event may legally appear on multiple rows (different 'from'/'to' states),
    // so we cannot bind the event function to one row: the correct row must be
    // resolved from the current state at call time.
    const rowsByEvent = new Map()
    for (const row of this._transitions) {
      const onTo = row.to ? this._renameToCallback(row.to) : null
      // Ensure every target state has an on<state> callback (no-op by default)
      if (onTo && !this[onTo]) this[onTo] = () => {}
      if (!rowsByEvent.has(row.ev)) rowsByEvent.set(row.ev, [])
      rowsByEvent.get(row.ev).push({ from: row.from, to: row.to, onTo })
    }

    // Generate exactly one event function per unique event name
    for (const [ev, rows] of rowsByEvent) {
      const onEv = this._renameToCallback(ev)
      this[ev] = async (...args) => {
        // Resolve the transition for the current state, preferring an exact
        // 'from' match over a '*' wildcard row
        const match = rows.find(row => row.from === this._state) ||
          rows.find(row => row.from === '*')
        if (match) {
          // Update internal state
          this._state = match.to
          // Await the on<event> and on<state> internal overrides
          if (this[onEv]) await this[onEv](...args)
          if (match.onTo && this[match.onTo]) await this[match.onTo](...args)
          // Notify all listeners for a new state (but only *after* the internal functions!)
          this.emit('state', this._state, ...args)
        } else {
          // Notify about invalid transition
          this.emit('invalidTransition', ev, this._state)
        }
      }
    }

    // Notify about reaching the initial state
    this.emit('state', this._state)
  }

  _renameToCallback (funcName) {
    if (funcName.charAt(0) === '_') {
      return '_on' + funcName.charAt(1).toUpperCase() + funcName.slice(2)
    }
    return 'on' + funcName.charAt(0).toUpperCase() + funcName.slice(1)
  }
}

module.exports = StateMachine
