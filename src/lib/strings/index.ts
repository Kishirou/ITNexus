import { baseEn, baseId } from './base';
import { guidesEn, guidesId } from './guides';
import { incidentsEn, incidentsId } from './incidents';

const id = { ...baseId, incidents: incidentsId, guides: guidesId };
export type Strings = typeof id;
const en: Strings = { ...baseEn, incidents: incidentsEn, guides: guidesEn };
export const strings: Record<'id' | 'en', Strings> = { id, en };
