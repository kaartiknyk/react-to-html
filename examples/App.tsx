import React from 'react'

export interface AppProps {
  heading?: string
  subtitle?: string
}

export default function App({
  heading = 'Hello from React to HTML',
  subtitle = 'This page was rendered from a TypeScript React component into standalone static HTML.',
}: AppProps) {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-8">
      <section className="max-w-xl w-full rounded-2xl bg-white p-8 shadow-sm border border-slate-200">
        <span className="inline-block rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
          Static HTML Output
        </span>
        <h1 className="mt-4 text-3xl font-bold tracking-tight">{heading}</h1>
        <p className="mt-3 text-slate-600 leading-relaxed">{subtitle}</p>
      </section>
    </main>
  )
}
