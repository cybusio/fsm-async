const StateMachine = require('../../lib/StateMachine')

// Records the exact call order of the on<event> / on<state> life-cycle
// functions relative to the external 'state' event. Uses a single, non-chaining
// transition so the ordering can be asserted directly, locking the 2.3.0
// contract: the life-cycle functions run first, the 'state' event is emitted
// only afterwards.
class OrderingClass extends StateMachine {

  constructor () {
    const transitionTable = {
      initial: 'idle',
      transitions: [
        { ev: 'go', from: 'idle', to: 'running' }
      ]
    }
    super(transitionTable)
    this._calls = []
    this._setupDone = false
    this._receivedArgs = {}
  }

  // on<event> for 'go'
  async onGo (arg) {
    this._calls.push('onEvent')
    this._receivedArgs.onEvent = arg
  }

  // on<state> for 'running' - performs asynchronous "setup" before completing,
  // so a caller can verify the hook has fully finished once the state is entered
  async onRunning (arg) {
    await new Promise(resolve => setTimeout(resolve, 20))
    this._setupDone = true
    this._calls.push('onState')
    this._receivedArgs.onState = arg
  }

  get calls () {
    return this._calls
  }

  get setupDone () {
    return this._setupDone
  }

  get receivedArgs () {
    return this._receivedArgs
  }
}

module.exports = OrderingClass
