// Every length is kept in centimetres (body measurements in inches) and shown in the chosen unit.
// Only the amount of new cloth to buy is always in metres.
import { t } from './i18n'
import { settings } from './settings'

export const INCH = 2.54
const inches = () => settings().unit === 'in'
/** Centimetres as a number in the chosen unit. */
export const inUnit = (cm: number, places = 1) => (inches() ? cm / INCH : cm).toFixed(places)
/** What someone typed, in the chosen unit, as centimetres. */
export const toCm = (n: number) => (inches() ? n * INCH : n)
export const unitWord = () => t(inches() ? 'unit.in' : 'unit.cm')
/** "31.5 inch" */
export const long = (cm: number, places = 1) => `${inUnit(cm, places)} ${unitWord()}`
/** "31 × 26 inch" */
export const size2 = (w: number, h: number, places = 0) => `${inUnit(w, places)} × ${inUnit(h, places)} ${unitWord()}`
/** An amount of cloth, from square centimetres. */
export const areaOfCloth = (cm2: number) =>
  inches() ? t('unit.sqft', { n: (cm2 / 929.03).toFixed(1) }) : t('unit.sqm', { n: (cm2 / 1e4).toFixed(2) })
/** The square and line that check a print came out full size: 2 and 4 inch, or 5 and 10 cm. */
export const checkSize = () =>
  inches() ? { square: 2 * INCH, line: 4 * INCH, marks: 4 } : { square: 5, line: 10, marks: 10 }
/** Shop widths are sold in inches, so 44 inch cloth is 112 cm. */
export const rollWidth = (inch: number) => `${inches() ? inch : Math.round(inch * INCH)} ${unitWord()}`
