import { registerPlugin, WebPlugin } from '@capacitor/core';

class AbsFileSystemWeb extends WebPlugin {
  constructor() {
    super()
  }

  async selectFolder() { }

  async getDownloadedStorageUsage() {
    return { totalBytes: 0, itemCount: 0, items: [] }
  }

  async pruneOldDownloads() {
    return { deletedCount: 0, bytesFreed: 0 }
  }
}

const AbsFileSystem = registerPlugin('AbsFileSystem', {
  web: () => new AbsFileSystemWeb()
})

export { AbsFileSystem }