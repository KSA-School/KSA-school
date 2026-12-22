import {
  Activity,
  BarChart3,
  Cloud,
  ExternalLink,
  HardDrive,
} from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';

const DIRECT_LINKS = [
  {
    title: 'Firestore Usage ও Rules',
    subtitle: 'Read/Write, AI Shared Quota ও Denies/Errors · সপ্তাহে ১ বার',
    href: `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/usage`,
    icon: Activity,
    iconClass: 'from-emerald-600 to-teal-700',
  },
  {
    title: 'Query Insights',
    subtitle: 'কোন তালিকা বেশি Read খরচ করছে · মাসে ১ বার',
    href: `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/query-insights`,
    icon: BarChart3,
    iconClass: 'from-indigo-600 to-indigo-800',
  },
  {
    title: 'Storage ও Bandwidth (Billing)',
    subtitle: 'মোট ১ GB Storage ও মাসিক ১০ GB Bandwidth · ১৫ দিন পরপর',
    href: `https://console.firebase.google.com/project/${firebaseConfig.projectId}/usage`,
    icon: HardDrive,
    iconClass: 'from-slate-800 to-slate-950',
  },
  {
    title: 'Cloudinary Usage',
    subtitle: 'মাসিক ২৫ ক্রেডিটের ব্যবহার · ১৫ দিন পরপর',
    href: 'https://console.cloudinary.com/console/usage',
    icon: Cloud,
    iconClass: 'from-sky-600 to-blue-700',
  },
] as const;

export default function QuotaLimitsView() {
  return (
    <section
      aria-label="সীমা ও ব্যবহার"
      className="w-full max-w-2xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6"
    >
      <div className="text-center space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
          সীমা ও ব্যবহার
        </h1>
        <p className="text-sm text-slate-600">
          সরাসরি Firebase ও Cloudinary ড্যাশবোর্ডে গিয়ে সব লিমিট দেখুন
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3">
        {DIRECT_LINKS.map((item) => {
          const Icon = item.icon;
          return (
            <a
              key={item.href}
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs hover:border-slate-300 hover:bg-slate-50/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
            >
              <span
                className={`w-12 h-12 shrink-0 rounded-2xl bg-gradient-to-br ${item.iconClass} text-white shadow-xs flex items-center justify-center transition-transform duration-150 group-hover:scale-105`}
              >
                <Icon className="w-6 h-6" aria-hidden="true" />
              </span>

              <div className="min-w-0 flex-1">
                <div className="text-base font-semibold text-slate-900 leading-snug">
                  {item.title}
                </div>
                <div className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                  {item.subtitle}
                </div>
              </div>

              <ExternalLink
                className="w-4 h-4 shrink-0 text-slate-400 group-hover:text-slate-700 transition-colors"
                aria-hidden="true"
              />
            </a>
          );
        })}
      </div>
    </section>
  );
}
