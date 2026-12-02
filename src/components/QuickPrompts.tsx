import React, { useState } from 'react';
import { HelpCircle, Users, Briefcase, Heart, FileText, ChevronDown, ListFilter } from 'lucide-react';

interface QuickPromptsProps {
  onSelectPrompt: (prompt: string) => void;
  onOpenHowToUse: () => void;
}

export const QuickPrompts: React.FC<QuickPromptsProps> = ({ onSelectPrompt, onOpenHowToUse }) => {
  const [isOpen, setIsOpen] = useState(false);

  const prompts = [
    {
      icon: <Briefcase className="w-4 h-4 text-amber-600" />,
      tag: 'معاش مبكر',
      title: 'عايز اطلع معاش مبكر وسني 52 ومعايا 22 سنة خدمة ينفع؟',
      prompt: 'عايز اعرف هل ينفع اطلع معاش مبكر انا سني 52 سنة ومعايا مدة خدمة فعلية 22 سنة، ومرتبي في حدود 6000 جنيه؟',
    },
    {
      icon: <Users className="w-4 h-4 text-teal-600" />,
      tag: 'توزيع المعاش',
      title: 'والدي توفى وماما عايشة وانا خريجة مش متجوزة واختي متجوزة',
      prompt: 'والدي الله يرحمه توفى، وماما عايشة، وانا لسه مخلصة كلية ومش متجوزة، وليا اخت تانية متجوزة واخ في ثانوية عامة. المعاش هيتوزع علينا ازاي بالظبط؟',
    },
    {
      icon: <Heart className="w-4 h-4 text-rose-600" />,
      tag: 'منحة الزواج',
      title: 'بنتي بتاخد معاش عن والدها وهتتجوز، إيه حقوقها والأوراق؟',
      prompt: 'بنتي بتاخد معاش عن والدها المتوفى وهتتجوز الشهر الجاي، إيه حقوقها المالية ومنحة الزواج دي بتتحسب ازاي وإيه الأوراق المطلوبة لتقديمها؟',
    },
    {
      icon: <HelpCircle className="w-4 h-4 text-sky-600" />,
      tag: 'التهرب التأميني',
      title: 'صاحب الشغل رافض يأمن عليا وعايز اثبت حقي',
      prompt: 'انا شغال في شركة خاصة بقالي سنتين وصاحب الشغل رافض يأمن عليا ومش كاتب عقد، اعمل ايه قانونياً واشتكيه فين في التأمينات؟',
    },
    {
      icon: <FileText className="w-4 h-4 text-emerald-600" />,
      tag: 'البرنت التأميني',
      title: 'البرنت التأميني ده اجيبه منين ولازم اروح المكتب؟',
      prompt: 'البرنت التأميني ده بيطلع منين بالظبط؟ وهل ينفع اطلعه بالرقم القومي من البيت اونلاين ولا لازم اروح مكتب التأمينات وايه المستندات؟',
    },
  ];

  return (
    <div className="relative flex flex-col items-center w-full">
      {/* Clean Centered Trigger Button matching reference UI */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        className="inline-flex items-center gap-3 px-5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 text-slate-700 dark:text-slate-200 text-sm font-semibold shadow-2xs transition-all cursor-pointer"
      >
        <ListFilter className="w-4 h-4 text-sky-800 dark:text-emerald-400" />
        <span>الأسئلة السريعة</span>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-sky-700 dark:text-emerald-400' : ''
          }`}
        />
      </button>

      {/* Clean Dropdown Grid */}
      {isOpen && (
        <div className="mt-3 w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-3 space-y-2 animate-fadeIn text-right">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {prompts.map((p, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  onSelectPrompt(p.prompt);
                  setIsOpen(false);
                }}
                className="text-right p-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 hover:border-emerald-500/60 hover:bg-emerald-50/40 dark:hover:bg-slate-800 transition-all text-xs group cursor-pointer"
              >
                <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-slate-100 mb-1">
                  {p.icon}
                  <span>{p.tag}</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed">
                  {p.title}
                </p>
              </button>
            ))}
          </div>

          <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 text-center">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onOpenHowToUse();
              }}
              className="text-xs text-sky-800 dark:text-emerald-400 hover:underline font-semibold cursor-pointer"
            >
              دليل الاستخدام وفحص المستندات
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
