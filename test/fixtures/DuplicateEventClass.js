const StateMachine = require('../../lib/StateMachine')

// Models a Cybus::Endpoint-like life-cycle where the same event ('disable')
// is valid from two different states with two different targets. This is the
// scenario that exposed the duplicate-event bug (CC-3638).
class DuplicateEventClass extends StateMachine {

  constructor () {
    const transitionTable = {
      initial: 'disabled',
      transitions: [
        { ev: 'enable', from: 'disabled', to: 'enabling' },
        { ev: '_enableDone', from: 'enabling', to: 'enabled' },
        { ev: '_degrade', from: 'enabled', to: 'enabling' },
        { ev: '_enableFailed', from: 'enabling', to: 'disabled' },
        { ev: 'disable', from: 'enabled', to: 'disabling' },
        { ev: 'disable', from: 'enabling', to: 'disabled' },
        { ev: '_disableDone', from: 'disabling', to: 'disabled' }
      ]
    }
    super(transitionTable)
    this._firedHooks = []
  }

  // Records which on<state> hook fired, so tests can assert that the correct
  // transition (and therefore the correct life-cycle callback) was selected.
  async onDisabling () {
    this._firedHooks.push('onDisabling')
  }

  async onDisabled () {
    this._firedHooks.push('onDisabled')
  }

  get firedHooks () {
    return this._firedHooks
  }
}

module.exports = DuplicateEventClass
