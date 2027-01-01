import { PersonaleServizioDettaglio, NormativeData } from '../domain';

const dayMs = 86_400_000;

function civilDate(value: string): number {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
    const time = Date.parse(value + 'T00:00:00Z');
    return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? time : NaN;
}

export const calculateServiceRatio = (employee: PersonaleServizioDettaglio, annoRiferimento: number): number => {
    if (employee.fullYearService) return 1;

    if (!employee.assunzioneDate && !employee.cessazioneDate) return 0;

    const yearStart = civilDate(`${annoRiferimento}-01-01`);
    const yearEnd = civilDate(`${annoRiferimento}-12-31`);
    const start = employee.assunzioneDate ? civilDate(employee.assunzioneDate) : yearStart;
    const end = employee.cessazioneDate ? civilDate(employee.cessazioneDate) : yearEnd;
    const effectiveStart = Math.max(start, yearStart);
    const effectiveEnd = Math.min(end, yearEnd);
    if (!(effectiveStart <= effectiveEnd)) return 0;
    return (effectiveEnd - effectiveStart + dayMs) / (yearEnd - yearStart + dayMs);
};

export const calculateAbsorbedProgression = (
    employeeList: PersonaleServizioDettaglio[],
    annoRiferimento: number,
    normativeData: NormativeData
): number => {
    return (employeeList || []).reduce((sum, employee) => {
        if (employee.areaQualifica && employee.livelloPeoStoriche) {
            const areaValues = normativeData.progression_economic_values[employee.areaQualifica];
            const progressionValue = areaValues?.[employee.livelloPeoStoriche];
            if (typeof progressionValue === 'number') {
                const ptPercentage = (employee.partTimePercentage ?? 100) / 100;
                const serviceRatio = calculateServiceRatio(employee, annoRiferimento);
                return sum + (progressionValue * ptPercentage * serviceRatio);
            }
        }
        return sum;
    }, 0);
};

export const calculateAbsorbedIndennitaComparto = (
    employeeList: PersonaleServizioDettaglio[],
    annoRiferimento: number,
    normativeData: NormativeData
): number => {
    return (employeeList || []).reduce((sum, employee) => {
        if (employee.areaQualifica) {
            const indennitaValue = normativeData.indennita_comparto_values[employee.areaQualifica];
            if (typeof indennitaValue === 'number') {
                const ptPercentage = (employee.partTimePercentage ?? 100) / 100;
                const serviceRatio = calculateServiceRatio(employee, annoRiferimento);
                return sum + (indennitaValue * ptPercentage * serviceRatio);
            }
        }
        return sum;
    }, 0);
};

export const calculateTotalDipendentiEquivalenti = (
    employeeList: PersonaleServizioDettaglio[],
    annoRiferimento: number
): number => {
    return (employeeList || []).reduce((sum, employee) => {
        const ptPercentage = (employee.partTimePercentage ?? 100) / 100;
        const serviceRatio = calculateServiceRatio(employee, annoRiferimento);
        const fte = ptPercentage * serviceRatio;
        return sum + fte;
    }, 0);
};
