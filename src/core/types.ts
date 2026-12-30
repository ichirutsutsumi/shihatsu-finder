export type ServiceDay = 'weekday' | 'holiday'

export interface Line {
  name: string
  stations: string[]
}

export interface Stop {
  station: string
  arr?: string
  dep?: string
}

export interface Train {
  id: string
  serviceDays: ServiceDay
  type: string
  destination: string
  origin: string
  stops: Stop[]
}

export interface Timetable {
  timetableVersion: string
  isSample: boolean
  trains: Train[]
}
