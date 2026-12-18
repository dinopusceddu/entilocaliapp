// Design tokens sobri e anti-slop per la lavorazione Fondo 2027 (identità FP CGIL).
// Nota: tailwind.config.js ridefinisce rounded-lg (16px) e rounded-xl (24px),
// pertanto usiamo sempre raggi espliciti rounded-[8px] e rounded-[6px].

export const fund2027Surface =
  'scroll-mt-32 rounded-[8px] border border-slate-200 bg-white p-5 text-[13.5px] text-slate-900';

export const fund2027Panel =
  'space-y-3 rounded-[8px] border border-slate-200 bg-[#F8F9FA] p-4 text-[13px] text-slate-900';

export const fund2027Input =
  'mt-1 block w-full rounded-[6px] border border-slate-300 bg-white px-2.5 py-1.5 text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:border-[#C8102E] focus:outline-none disabled:bg-slate-50 disabled:text-slate-500';

export const fund2027PrimaryBtn =
  'inline-flex items-center justify-center gap-1.5 rounded-[6px] bg-[#C8102E] hover:bg-[#9E0B22] px-3.5 py-2 text-[13px] font-semibold text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed';

export const fund2027SecondaryBtn =
  'inline-flex items-center justify-center gap-1.5 rounded-[6px] border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-[13px] font-medium text-slate-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed';

export const fund2027LinkBtn =
  'text-[13px] font-medium text-slate-700 hover:text-[#C8102E] underline underline-offset-2';

export const fund2027TableHead =
  'border-b border-slate-200 bg-[#F8F9FA] text-[12px] font-semibold uppercase tracking-wider text-slate-600';

export const fund2027ErrorBadge =
  'inline-flex items-center gap-1 rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 text-[12px] font-semibold text-[#991B1B]';
