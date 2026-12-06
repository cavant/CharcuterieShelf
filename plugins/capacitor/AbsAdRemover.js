import { registerPlugin, WebPlugin } from '@capacitor/core'

class AbsAdRemoverWeb extends WebPlugin {
  async stripAdSegments() {
    throw new Error('Physical file ad stripping is only available on Android native builds')
  }
}

const AbsAdRemover = registerPlugin('AbsAdRemover', {
  web: () => new AbsAdRemoverWeb()
})

export { AbsAdRemover }
