import type { Realm } from '../map'
import { SCENERY } from './scenery'

/**
 * The land alone, in sheets laid one below the other: cats, names and signs lie
 * over it, each by itself. One Svg would hold it only if it were painted coarsely.
 */
export const landOf = ({ name, width, height }: Realm): { top: number; height: number; source: string }[] =>
  SCENERY[name].map(sheet => ({
    top: sheet.top,
    height: sheet.height,
    source: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${sheet.top} ${width} ${sheet.height}"><clipPath id="r"><rect width="${width}" height="${height}" rx="12"/></clipPath><image href="${sheet.picture}" y="${sheet.top}" width="${width}" height="${sheet.height}" clip-path="url(#r)"/></svg>`,
  }))
