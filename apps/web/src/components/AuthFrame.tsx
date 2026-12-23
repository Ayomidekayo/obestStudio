import type { ReactNode } from 'react';
import { BrandMark } from './BrandMark';

interface AuthFrameProps {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthFrame({ eyebrow, title, description, children, footer }: AuthFrameProps) {
  return (
    <main className="min-h-screen bg-[#f7f5ef] px-4 py-6 text-[#254f62] sm:px-8 sm:py-10">
      <div className="mx-auto grid min-h-[calc(100vh-3rem)] max-w-6xl overflow-hidden rounded-[2rem] border border-[#e2e8e1] bg-white shadow-[0_24px_80px_rgba(33,64,76,0.10)] lg:grid-cols-[0.92fr_1.08fr]">
        <aside className="relative hidden min-h-[760px] flex-col justify-between overflow-hidden bg-[#e7eee9] p-10 lg:flex xl:p-14">
          <div className="absolute -right-28 -top-20 h-80 w-80 rounded-full border border-[#c3d2cc]" />
          <div className="absolute -bottom-28 -left-24 h-96 w-96 rounded-full border border-[#c3d2cc]" />
          <div className="relative z-10"><BrandMark /></div>
          <div className="relative z-10 max-w-md">
            <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#9a7c4f]">The people behind every frame</p>
            <h2 className="mt-6 font-serif text-5xl leading-[1.08] tracking-tight text-[#254f62]">Good work begins with a good team.</h2>
            <p className="mt-6 text-base leading-8 text-[#6e8388]">The Obest staff space brings our people, assignments and studio operations together in one considered workspace.</p>
          </div>
          <div className="relative z-10 flex items-center gap-3 text-xs text-[#829195]"><span className="h-px w-8 bg-[#b99a68]" /> Obest Photo Studio · Team workspace</div>
        </aside>

        <section className="flex min-w-0 flex-col justify-center px-5 py-8 sm:px-10 sm:py-12 lg:px-14 xl:px-20">
          <div className="mb-10 flex items-center justify-between gap-4 lg:hidden"><BrandMark compact /><a href="/" className="text-xs font-semibold text-[#5b7480] hover:text-[#a17a43]">Back to website</a></div>
          <div className="mx-auto w-full max-w-lg">
            <a href="/" className="mb-10 hidden text-xs font-semibold text-[#74888e] transition hover:text-[#a17a43] lg:inline-flex">← Back to website</a>
            <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#a17f4e]">{eyebrow}</p>
            <h1 className="mt-3 font-serif text-4xl leading-tight tracking-tight text-[#254f62] sm:text-[2.75rem]">{title}</h1>
            <p className="mt-3 text-sm leading-7 text-[#788a8f]">{description}</p>
            <div className="mt-8">{children}</div>
            {footer && <div className="mt-8 border-t border-[#edf0eb] pt-6">{footer}</div>}
          </div>
        </section>
      </div>
    </main>
  );
}
