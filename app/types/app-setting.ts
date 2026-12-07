/** Keys an admin can change. Mirrors app-setting.keys.ts on the server. */
export interface AppSettings {
  'bin.label.full': string
  'bin.label.empty': string
  'bin.label.finishGood': string
  /** What each line-status button says; see app-setting.keys.ts. */
  'line.label.runningLh': string
  'line.label.runningRh': string
  'line.label.changeLh': string
  'line.label.changeRh': string
}

export type AppSettingKey = keyof AppSettings
