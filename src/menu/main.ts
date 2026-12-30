import '../shared/icons'
import { versionDate, watchVersion } from '../shared/version'

watchVersion()
document.getElementById('version')!.textContent = `Versión del ${versionDate()}`
